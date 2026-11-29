import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authorizeFrameworkCuration } from "@/lib/framework-curation";
import { logMappingChange, requirementInclude } from "@/lib/frameworks";
import { finishRecompute, prepareRecompute, scopeForMappedControls } from "@/lib/applicability-recompute";
import { diffDefinition, REQUIREMENT_DEFINITION_FIELDS } from "@/lib/definition-fields";
import { recordRequirementDefinitionChange } from "@/lib/definition-history";
import { frameworkLabel } from "@/lib/framework-label";
import { dropOrphanedFirstRoundMarkings } from "@/lib/first-round";

const updateRequirementSchema = z
  .object({
    code: z.string().trim().min(1).optional(),
    section: z.string().trim().min(1).optional(),
    title: z.string().trim().min(1).optional(),
    text: z.string().trim().min(1).optional(),
    // How the editor classes a change to the title or text on a Published Framework (#46); ignored otherwise and when nothing changed.
    changeKind: z.enum(["SUBSTANTIVE", "COSMETIC"]).optional(),
  })
  .refine((data) => Object.entries(data).some(([key, value]) => key !== "changeKind" && value !== undefined), {
    message: "Provide at least one field to update",
  });

/**
 * Edits a Requirement. On a Published Framework a change to the title or text is kept as a Definition Revision (earlier text, who,
 * when, kind) and, unless the editor marks it cosmetic (`changeKind`), asks the Systems that have the Framework in scope and
 * Assessments on the Controls mapped to it to re-check: a Change Event on each, a Change Review on one with an ATO or Onboarded
 * (#46). No Assessment status changes. A Draft Framework's Requirements are edited freely: no history, nobody asked.
 */
export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/frameworks/[id]/requirements/[requirementId]">,
) {
  const { id, requirementId } = await ctx.params;
  const auth = await authorizeFrameworkCuration(request, id);
  if ("response" in auth) return auth.response;

  const parsed = updateRequirementSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  // Scoped to the Framework in the URL, so a Requirement id from another Framework is a 404.
  const existing = await prisma.requirement.findFirst({ where: { id: requirementId, frameworkId: id } });
  if (!existing) {
    return NextResponse.json({ error: "Requirement not found" }, { status: 404 });
  }

  const { changeKind, ...fields } = parsed.data;
  try {
    const requirement = await prisma.$transaction(
      async (tx) => {
        // Locked first, so two overlapping edits each record the text the other left. NO KEY UPDATE, as system-lock.ts: a concurrent insert
        // of a Change Review row referencing a Control needs only a key share and must not deadlock with this lock.
        await tx.$queryRaw`SELECT "id" FROM "Requirement" WHERE "id" = ${requirementId} FOR NO KEY UPDATE`;
        const current = await tx.requirement.findFirst({
          where: { id: requirementId, frameworkId: id },
          select: { id: true, code: true, title: true, text: true, framework: { select: { id: true, name: true, version: true, isBase: true, status: true } } },
        });
        if (!current) throw new Prisma.PrismaClientKnownRequestError("Requirement not found", { code: "P2025", clientVersion: Prisma.prismaVersion.client });
        const { changed, previous } = diffDefinition(REQUIREMENT_DEFINITION_FIELDS, { title: current.title, text: current.text }, fields);
        await tx.requirement.update({ where: { id: requirementId }, data: fields, select: { id: true } });
        if (changed.length > 0 && current.framework.status === "PUBLISHED") {
          await recordRequirementDefinitionChange(
            tx,
            { id: current.id, code: fields.code ?? current.code, framework: current.framework },
            { changed, previous, kind: changeKind ?? "SUBSTANTIVE" },
            auth.user.id,
          );
        }
        return tx.requirement.findUniqueOrThrow({ where: { id: requirementId }, include: requirementInclude });
      },
      { timeout: 30_000 },
    );
    return NextResponse.json({ requirement });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "This Framework already has a Requirement with that code" },
          { status: 409 },
        );
      }
      if (error.code === "P2025") {
        return NextResponse.json({ error: "Requirement not found" }, { status: 404 });
      }
    }
    throw error;
  }
}

/**
 * Deletes a Requirement, Draft or Published Framework alike (the base
 * Framework's Requirements are editable). Its Control Mappings go with it
 * (cascade), so one CONTROL_MAPPING_CHANGED "removed" event is logged per
 * mapping it had, in the same transaction as the delete, naming the cascade
 * as the reason. On a Published Framework that is a mapping removal, so it takes
 * effect immediately like any other (F-CL.7, #87): every System with the Framework in
 * scope is recomputed for the Controls the Requirement was mapped to.
 */
export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/frameworks/[id]/requirements/[requirementId]">,
) {
  const { id, requirementId } = await ctx.params;
  const auth = await authorizeFrameworkCuration(request, id);
  if ("response" in auth) return auth.response;


  const existing = await prisma.requirement.findFirst({
    where: { id: requirementId, frameworkId: id },
    include: {
      framework: { select: { id: true, name: true, version: true, isBase: true, status: true } },
      mappings: { select: { coverage: true, control: { select: { id: true, code: true } } } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Requirement not found" }, { status: 404 });
  }

  // Snapshot before the write, so the recompute can tell what just stopped applying.
  const pending = await prepareRecompute(
    scopeForMappedControls(
      existing.framework,
      existing.mappings.map((m) => m.control.id),
    ),
    { snapshot: true },
  );

  try {
    await prisma.$transaction(async (tx) => {
      await tx.requirement.delete({ where: { id: requirementId } });
      // Controls whose last mapping to this Framework went with the Requirement lose their first-round marking (#319).
      await dropOrphanedFirstRoundMarkings(
        tx,
        existing.framework.id,
        existing.mappings.map((mapping) => mapping.control.id),
      );
      for (const mapping of existing.mappings) {
        await logMappingChange(
          {
            change: "removed",
            framework: existing.framework,
            requirementCode: existing.code,
            controlCode: mapping.control.code,
            from: mapping.coverage,
            to: null,
            note: "Requirement deleted",
          },
          auth.user.id,
          tx,
        );
      }
    });
    await finishRecompute(pending, `Requirement deleted: ${frameworkLabel(existing.framework)} ${existing.code}`);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Requirement not found" }, { status: 404 });
    }
    throw error;
  }
}
