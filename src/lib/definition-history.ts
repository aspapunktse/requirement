import type { DefinitionChangeKind, Prisma } from "@prisma/client";
import { logChangeEvent } from "@/lib/change-events";
import { lockSystem } from "@/lib/system-lock";
import { startOrWidenChangeReviewForDefinition } from "@/lib/change-review";
import { systemsWithFrameworkInScope } from "@/lib/effective-framework-scope";
import { frameworkLabel } from "@/lib/framework-label";
import { DEFINITION_FIELD_LABEL, type FieldValue } from "@/lib/definition-fields";

/**
 * Definition history (#46, CONTEXT.md "Definition Revision"). An edit to the text of a Control or of a Requirement of a Published
 * Framework is kept as a revision: who made it, when, the kind the editor chose (substantive or cosmetic) and the earlier text.
 * A substantive edit also asks the affected Systems to re-check: a Change Event on each, and on one with an ATO or Onboarded a
 * Change Review. No Assessment status moves. Everything here runs on the caller's transaction client.
 */

type Tx = Prisma.TransactionClient;

const describeFields = (changed: readonly string[]) => changed.map((field) => DEFINITION_FIELD_LABEL[field] ?? field).join(", ");

/** Systems in id order, locked one after another so two overlapping definition changes never wait on each other in a cycle. */
async function lockInOrder(tx: Tx, systemIds: string[]) {
  const sorted = [...systemIds].sort();
  for (const systemId of sorted) await lockSystem(tx, systemId);
  return sorted;
}

type Change = { changed: readonly string[]; previous: Record<string, FieldValue>; kind: DefinitionChangeKind };

/**
 * A Control's definition text changed (the row is already updated). Writes the revision; for a substantive change also asks every
 * System that has an Assessment on the Control: a Change Event on each, and a Change Review on one with an ATO or Onboarded.
 * Returns the ids of the Systems where a Change Review started or widened.
 */
export async function recordControlDefinitionChange(tx: Tx, control: { id: string; code: string }, change: Change, actorId: string) {
  await tx.controlRevision.create({ data: { controlId: control.id, kind: change.kind, previous: change.previous, changedById: actorId } });
  if (change.kind !== "SUBSTANTIVE") return [];

  const assessments = await tx.controlAssessment.findMany({ where: { controlId: control.id }, select: { systemId: true } });
  const systemIds = await lockInOrder(tx, [...new Set(assessments.map((row) => row.systemId))]);
  const detail = `Control ${control.code} definition changed (${describeFields(change.changed)}); re-check this System's Assessment`;
  const reviews: string[] = [];
  for (const systemId of systemIds) {
    await logChangeEvent(systemId, "CONTROL_DEFINITION_CHANGED", detail, actorId, tx);
    if (await startOrWidenChangeReviewForDefinition(tx, systemId, [control.id], actorId)) reviews.push(systemId);
  }
  return reviews;
}

/**
 * A Requirement's title or text changed on a Published Framework (the row is already updated). Writes the revision; for a
 * substantive change also asks every System that has the Framework in its effective scope (the base Framework is in every
 * System's) and Assessments on the Controls mapped to the Requirement: a Change Event on each, and on one with an ATO or
 * Onboarded a Change Review over those Controls. Systems without such an Assessment are not touched.
 */
export async function recordRequirementDefinitionChange(
  tx: Tx,
  requirement: { id: string; code: string; framework: { id: string; name: string; version: string; isBase: boolean } },
  change: Change,
  actorId: string,
) {
  await tx.requirementRevision.create({ data: { requirementId: requirement.id, kind: change.kind, previous: change.previous, changedById: actorId } });
  if (change.kind !== "SUBSTANTIVE") return [];

  const mappings = await tx.controlMapping.findMany({ where: { requirementId: requirement.id }, select: { controlId: true } });
  const mappedControlIds = mappings.map((mapping) => mapping.controlId);
  if (mappedControlIds.length === 0) return [];
  const rows = await tx.controlAssessment.findMany({
    where: {
      controlId: { in: mappedControlIds },
      system: requirement.framework.isBase ? {} : systemsWithFrameworkInScope({ id: requirement.framework.id }),
    },
    select: { systemId: true, controlId: true },
  });
  const controlsBySystem = new Map<string, string[]>();
  for (const { systemId, controlId } of rows) controlsBySystem.set(systemId, [...(controlsBySystem.get(systemId) ?? []), controlId]);
  const systemIds = await lockInOrder(tx, [...controlsBySystem.keys()]);
  const detail = `Requirement ${requirement.code} of ${frameworkLabel(requirement.framework)} changed (${describeFields(change.changed)}); re-check this System's Assessments of the Controls mapped to it`;
  const reviews: string[] = [];
  for (const systemId of systemIds) {
    await logChangeEvent(systemId, "REQUIREMENT_DEFINITION_CHANGED", detail, actorId, tx);
    if (await startOrWidenChangeReviewForDefinition(tx, systemId, controlsBySystem.get(systemId) ?? [], actorId)) reviews.push(systemId);
  }
  return reviews;
}
