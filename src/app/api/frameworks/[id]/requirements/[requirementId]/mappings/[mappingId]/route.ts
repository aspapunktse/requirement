import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorizeFrameworkCuration } from "@/lib/framework-curation";
import { logMappingChange } from "@/lib/frameworks";
import { logChangeEvent } from "@/lib/change-events";
import { effectiveRelationship, MAPPING_RELATIONSHIPS, RELATIONSHIP_TOKEN } from "@/lib/mapping-relationship";
import { finishRecompute, prepareRecompute, scopeForMappedControls } from "@/lib/applicability-recompute";
import { frameworkLabel } from "@/lib/framework-label";
import { clearGapAcceptance } from "@/lib/framework-coverage";
import { dropOrphanedFirstRoundMarkings } from "@/lib/first-round";

type MappingContext = RouteContext<"/api/frameworks/[id]/requirements/[requirementId]/mappings/[mappingId]">;

const updateMappingSchema = z
  .object({
    coverage: z.enum(["FULL", "PARTIAL"]).optional(),
    rationale: z.string().trim().min(1).nullable().optional(),
    // The OSCAL relationship to use instead of the default of the Coverage (#472); null goes back to the default.
    relationshipOverride: z.enum(MAPPING_RELATIONSHIPS).nullable().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Provide at least one field to update",
  });

/** The mapping, but only if it belongs to the Requirement and Framework in the URL. */
function findMapping(id: string, requirementId: string, mappingId: string) {
  return prisma.controlMapping.findFirst({
    where: { id: mappingId, requirementId, requirement: { frameworkId: id } },
    include: {
      control: { select: { id: true, code: true, title: true } },
      requirement: {
        select: { code: true, framework: { select: { id: true, name: true, version: true, isBase: true, status: true } } },
      },
    },
  });
}

/**
 * Changes a mapping's Coverage, rationale and/or OSCAL relationship override. A Coverage change and a change of the
 * effective relationship (an override set, changed or cleared; or the default moving with the Coverage) are each logged
 * (CONTROL_MAPPING_CHANGED, old -> new); a rationale-only edit is an ordinary catalog edit and stays unlogged. Either way
 * the mapping says something different from what the Framework Owner signed off, so it is unreviewed again (#472, see
 * `mapping-review.ts`: nothing is written for that, the stored fingerprint just no longer matches).
 */
export async function PATCH(request: NextRequest, ctx: MappingContext) {
  const { id, requirementId, mappingId } = await ctx.params;
  const auth = await authorizeFrameworkCuration(request, id);
  if ("response" in auth) return auth.response;

  const parsed = updateMappingSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const existing = await findMapping(id, requirementId, mappingId);
  if (!existing) {
    return NextResponse.json({ error: "Control Mapping not found" }, { status: 404 });
  }

  try {
    const mapping = await prisma.$transaction(async (tx) => {
      const updated = await tx.controlMapping.update({
        where: { id: mappingId },
        data: parsed.data,
        select: { id: true, coverage: true, rationale: true, relationshipOverride: true, control: { select: { id: true, code: true, title: true } } },
      });
      const before = effectiveRelationship(existing);
      const after = effectiveRelationship(updated);
      // A move of the default with the Coverage is already in the Coverage event below.
      if (updated.relationshipOverride !== existing.relationshipOverride && after !== before) {
        await logChangeEvent(
          null,
          "CONTROL_MAPPING_CHANGED",
          `Control Mapping relationship changed: Requirement ${frameworkLabel(existing.requirement.framework)} ${existing.requirement.code} ` +
            `↔ Control ${existing.control.code} (${RELATIONSHIP_TOKEN[before]} → ${RELATIONSHIP_TOKEN[after]})`,
          auth.user.id,
          tx,
        );
      }
      if (updated.coverage !== existing.coverage) {
        await logMappingChange(
          {
            change: "changed",
            framework: existing.requirement.framework,
            requirementCode: existing.requirement.code,
            controlCode: existing.control.code,
            from: existing.coverage,
            to: updated.coverage,
          },
          auth.user.id,
          tx,
        );
      }
      // Upgrading to Full makes the Requirement covered, so a gap acceptance no longer applies (#74).
      if (updated.coverage === "FULL") await clearGapAcceptance(tx, requirementId);
      return updated;
    });
    return NextResponse.json({ mapping });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Control Mapping not found" }, { status: 404 });
    }
    throw error;
  }
}

/**
 * Removes a Control from a Requirement. Logs a CONTROL_MAPPING_CHANGED event (old Coverage -> none).
 * On a Published Framework the removal takes effect immediately (F-CL.7, #87): every System with
 * the Framework in scope is recomputed, so an untouched Assessment for a Control that no longer
 * applies is removed and a touched one is kept as stale. A Coverage-only PATCH above is not a
 * trigger: the applicability gate is "mapped at any Coverage".
 */
export async function DELETE(request: NextRequest, ctx: MappingContext) {
  const { id, requirementId, mappingId } = await ctx.params;
  const auth = await authorizeFrameworkCuration(request, id);
  if ("response" in auth) return auth.response;


  const existing = await findMapping(id, requirementId, mappingId);
  if (!existing) {
    return NextResponse.json({ error: "Control Mapping not found" }, { status: 404 });
  }

  // Snapshot before the write, so the recompute can tell what just stopped applying.
  const pending = await prepareRecompute(scopeForMappedControls(existing.requirement.framework, [existing.control.id]), {
    snapshot: true,
  });

  try {
    await prisma.$transaction(async (tx) => {
      await tx.controlMapping.delete({ where: { id: mappingId } });
      // The Control's last mapping to this Framework going also drops its first-round marking (#319).
      await dropOrphanedFirstRoundMarkings(tx, existing.requirement.framework.id, [existing.control.id]);
      await logMappingChange(
        {
          change: "removed",
          framework: existing.requirement.framework,
          requirementCode: existing.requirement.code,
          controlCode: existing.control.code,
          from: existing.coverage,
          to: null,
        },
        auth.user.id,
        tx,
      );
    });
    await finishRecompute(
      pending,
      `Control Mapping removed: ${frameworkLabel(existing.requirement.framework)} ${existing.requirement.code} ↔ ${existing.control.code}`,
    );
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Control Mapping not found" }, { status: 404 });
    }
    throw error;
  }
}
