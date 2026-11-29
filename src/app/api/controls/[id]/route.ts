import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ImpactLevel, Prisma } from "@prisma/client";
import { DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { authenticate, authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE } from "@/lib/catalog";
import { canBeControlOwner, CONTROL_OWNER_REFUSAL } from "@/lib/system-permissions";
import { redactDraftOrigin } from "@/lib/frameworks";
import { loadControlFor } from "@/lib/control-library";
import { isScopedOrganizationalControl, ORGANIZATIONAL_SCOPING_ERROR } from "@/lib/control-schema";
import { sensitivityLevelSchema } from "@/lib/sensitivity-level";
import { MAX_EVIDENCE_VALIDITY_MONTHS } from "@/lib/evidence";
import { CONTROL_DEFINITION_FIELDS, diffDefinition } from "@/lib/definition-fields";
import { recordControlDefinitionChange } from "@/lib/definition-history";
import { finishRecompute, prepareRecompute, scopeForControl } from "@/lib/applicability-recompute";

const impactLevelSchema = z.nativeEnum(ImpactLevel).nullable();

export async function GET(request: NextRequest, ctx: RouteContext<"/api/controls/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const control = await loadControlFor(auth.user, id);
  if (!control) {
    return NextResponse.json({ error: "Control not found" }, { status: 404 });
  }
  return NextResponse.json({ control: redactDraftOrigin(auth.user, control) });
}

const updateControlSchema = z
  .object({
    title: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    category: z.string().min(1).optional(),
    mandatory: z.boolean().optional(),
    question: z.string().nullable().optional(),
    intent: z.string().nullable().optional(),
    examples: z.array(z.string()).optional(),
    deploymentFacetIds: z.array(z.string()).optional(),
    minSensitivityLevel: sensitivityLevelSchema.optional(),
    minIntegrityImpactLevel: impactLevelSchema.optional(),
    minAvailabilityImpactLevel: impactLevelSchema.optional(),
    // The Control Owner: a User id, or null to clear it. Any User qualifies, whatever their role.
    ownerId: z.string().min(1).nullable().optional(),
    // Months evidence on the Control stays valid after it is collected; null = it doesn't expire (#455).
    evidenceValidityMonths: z.number().int().min(1).max(MAX_EVIDENCE_VALIDITY_MONTHS).nullable().optional(),
    // How the editor classes a change to the definition text (#46): substantive (the default) asks the affected Systems to re-check,
    // cosmetic is only kept in the history. Ignored when the save changes no definition text.
    changeKind: z.enum(["SUBSTANTIVE", "COSMETIC"]).optional(),
  })
  .refine((data) => Object.entries(data).some(([key, value]) => key !== "changeKind" && value !== undefined), {
    message: "Provide at least one field to update",
  });

const sameIds = (a: string[], b: string[]) => new Set(a).size === new Set(b).size && a.every((id) => b.includes(id));

/**
 * Edits a Control. `applicability` and the mapping to Requirements aren't editable here, so the
 * fields that decide which Systems the Control applies to are its Deployment Facets and the three
 * Impact Level thresholds. When one of those actually changes (not merely
 * present in the body) every System that has in scope a Published Framework the Control is mapped
 * to is recomputed for this Control (F-AP.3, #87): Not Started Assessments appear where it now
 * applies, untouched ones go where it no longer does, touched ones are kept as stale.
 * `mandatory`, the evidence validity period (#455; it moves when existing evidence reads as stale, never any stored row), the Control Owner and text edits don't change applicability, so they
 * recompute nothing. A change to the definition text (title, description, Self-Assessment Question, Intent, Examples) is kept as a
 * Definition Revision with the earlier text and who made it (#46); unless the editor marks it cosmetic (`changeKind`) it also asks the
 * Systems with an Assessment on the Control to re-check: a Change Event on each, a Change Review on one with an ATO or Onboarded. The
 * revision, the events, the reviews and the edit commit together; no Assessment status changes. Assigning or clearing the Control Owner (F-CL.3, #119) is catalog curation, so
 * it writes no Change Event (F-CE.1); an unknown User id is a 400 and changes nothing.
 */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/controls/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE);
  if ("response" in auth) return auth.response;

  const { id } = await ctx.params;
  const parsed = updateControlSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const control = await prisma.control.findUnique({
    where: { id },
    include: { deploymentFacets: { select: { id: true } } },
  });
  if (!control) {
    return NextResponse.json({ error: "Control not found" }, { status: 404 });
  }

  const {
    title,
    description,
    category,
    mandatory,
    question,
    intent,
    examples,
    deploymentFacetIds,
    minSensitivityLevel,
    minIntegrityImpactLevel,
    minAvailabilityImpactLevel,
    ownerId,
    evidenceValidityMonths,
    changeKind,
  } = parsed.data;
  if (ownerId) {
    const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { id: true, role: true, deactivatedAt: true } });
    if (!owner) {
      return NextResponse.json({ error: "Control Owner not found: no User has that id" }, { status: 400 });
    }
    // Keeping the current owner is not an assignment (#365).
    if (owner.deactivatedAt && owner.id !== control.ownerId) {
      return NextResponse.json({ error: DEACTIVATED_ASSIGNEE_ERROR }, { status: 400 });
    }
    if (!canBeControlOwner(owner)) {
      return NextResponse.json({ error: CONTROL_OWNER_REFUSAL }, { status: 400 });
    }
  }
  if (
    isScopedOrganizationalControl(control.applicability, {
      deploymentFacetCount: deploymentFacetIds?.length,
      minSensitivityLevel,
      minIntegrityImpactLevel,
      minAvailabilityImpactLevel,
    })
  ) {
    return NextResponse.json({ error: ORGANIZATIONAL_SCOPING_ERROR }, { status: 400 });
  }

  const scopingChanged =
    (deploymentFacetIds !== undefined &&
      !sameIds(deploymentFacetIds, control.deploymentFacets.map((f) => f.id))) ||
    (minSensitivityLevel !== undefined && minSensitivityLevel !== control.minSensitivityLevel) ||
    (minIntegrityImpactLevel !== undefined && minIntegrityImpactLevel !== control.minIntegrityImpactLevel) ||
    (minAvailabilityImpactLevel !== undefined && minAvailabilityImpactLevel !== control.minAvailabilityImpactLevel);
  // Snapshot before the write, so the recompute can tell what just stopped applying.
  const pending = scopingChanged ? await prepareRecompute(await scopeForControl(id), { snapshot: true }) : null;

  try {
    // The edit, its Definition Revision and what a substantive change starts commit together (#46). The Control row is locked first (FOR NO KEY UPDATE, so a
    // Change Review row referencing it can still be inserted), so two overlapping edits each record the text the other left. The write returns no nested include: the include is read afterwards in one snapshot (#279).
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Control" WHERE "id" = ${id} FOR NO KEY UPDATE`;
        const current = await tx.control.findUnique({
          where: { id },
          select: { code: true, title: true, description: true, question: true, intent: true, examples: true },
        });
        if (!current) throw new Prisma.PrismaClientKnownRequestError("Control not found", { code: "P2025", clientVersion: Prisma.prismaVersion.client });
        const { changed, previous } = diffDefinition(CONTROL_DEFINITION_FIELDS, current, { title, description, question, intent, examples });
        await tx.control.update({
          where: { id },
          data: {
            ...(title !== undefined && { title }),
            ...(description !== undefined && { description }),
            ...(category !== undefined && { category }),
            ...(mandatory !== undefined && { mandatory }),
            ...(question !== undefined && { question }),
            ...(intent !== undefined && { intent }),
            ...(examples !== undefined && { examples }),
            ...(deploymentFacetIds !== undefined && {
              deploymentFacets: { set: deploymentFacetIds.map((facetId) => ({ id: facetId })) },
            }),
            ...(minSensitivityLevel !== undefined && { minSensitivityLevel }),
            ...(minIntegrityImpactLevel !== undefined && { minIntegrityImpactLevel }),
            ...(minAvailabilityImpactLevel !== undefined && { minAvailabilityImpactLevel }),
            ...(ownerId !== undefined && { ownerId }),
            ...(evidenceValidityMonths !== undefined && { evidenceValidityMonths }),
          },
          select: { id: true },
        });
        if (changed.length > 0) {
          await recordControlDefinitionChange(tx, { id, code: current.code }, { changed, previous, kind: changeKind ?? "SUBSTANTIVE" }, auth.user.id);
        }
      },
      { timeout: 30_000 },
    );
    await finishRecompute(pending, `Control ${control.code} scoping edited`);
    const updated = await loadControlFor(auth.user, id);
    if (!updated) {
      return NextResponse.json({ error: "Control not found" }, { status: 404 });
    }
    return NextResponse.json({ control: updated });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json(
        { error: "One or more Deployment Facet ids do not exist" },
        { status: 400 },
      );
    }
    // The User was deleted between the check above and the write.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json({ error: "Control Owner not found: no User has that id" }, { status: 400 });
    }
    throw error;
  }
}
