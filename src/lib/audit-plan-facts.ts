import type { AuditPlanEntryKind, Prisma } from "@prisma/client";
import { highestCriticality, systemCriticality, type ScoreFacts } from "@/lib/audit-plan-rules";

type Tx = Prisma.TransactionClient;

export type Subject = { kind: AuditPlanEntryKind; id: string };
export type SubjectFacts = { name: string; facts: ScoreFacts };

export const subjectKey = (subject: Subject) => `${subject.kind}:${subject.id}`;

const day = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The facts an entry's score is made of (#638), read for the given subjects. Flat queries only, every one on `tx` (no nested required
 * relation, so a concurrent delete can't make the read throw); the caller opens `tx` as a RepeatableRead snapshot when it reads for a page.
 *
 * - **Name.** The System's or Boundary's name; an Organization Control's code and title.
 * - **Criticality.** A System: its higher Impact Level on Integrity and Availability, mapped to 1 to 5 (3 when it has neither). A
 *   Compliance Boundary: its highest member's (3 with no Systems). An Organization Control has no Impact Level of its own and applies to
 *   the whole Organization, so it takes the highest criticality of any System (3 with no Systems): the conservative reading.
 * - **Open Nonconformities.** Check-ups evaluated as Nonconformity whose Corrective Action is not Verified, or that have no Corrective
 *   Action. A System counts those on it; a Boundary the sum over its member Systems; an Organization Control the Organization-level
 *   Check-ups (no System) of that Control.
 * - **Last audited.** The day the most recent closed Internal Audit closed. A System: one that audited it. A Boundary: one that audited
 *   any member System. An Organization Control: one that included the Control and the Organization.
 */
export async function loadSubjectFacts(tx: Tx, subjects: Subject[]): Promise<Map<string, SubjectFacts>> {
  const ids = (kind: AuditPlanEntryKind) => [...new Set(subjects.filter((s) => s.kind === kind).map((s) => s.id))];
  const systemIds = ids("SYSTEM");
  const boundaryIds = ids("BOUNDARY");
  const controlIds = ids("CONTROL");

  const members = boundaryIds.length === 0 ? [] : await tx.complianceBoundarySystem.findMany({ where: { boundaryId: { in: boundaryIds } }, select: { boundaryId: true, systemId: true } });
  const memberIdsOf = (boundaryId: string) => members.filter((m) => m.boundaryId === boundaryId).map((m) => m.systemId);
  const relevantSystemIds = [...new Set([...systemIds, ...members.map((m) => m.systemId)])];

  const [systems, allSystemLevels, boundaries, controls] = await Promise.all([
    relevantSystemIds.length === 0
      ? []
      : tx.system.findMany({ where: { id: { in: relevantSystemIds } }, select: { id: true, name: true, integrityImpactLevel: true, availabilityImpactLevel: true } }),
    controlIds.length === 0 ? [] : tx.system.findMany({ select: { integrityImpactLevel: true, availabilityImpactLevel: true } }),
    boundaryIds.length === 0 ? [] : tx.complianceBoundary.findMany({ where: { id: { in: boundaryIds } }, select: { id: true, name: true } }),
    controlIds.length === 0 ? [] : tx.control.findMany({ where: { id: { in: controlIds } }, select: { id: true, code: true, title: true } }),
  ]);

  const nonconformityWhere: Prisma.CheckUpWhereInput = {
    evaluation: { is: { outcome: "NONCONFORMITY" } },
    OR: [{ correctiveAction: { is: null } }, { correctiveAction: { is: { status: { not: "VERIFIED" } } } }],
  };
  const orTargets: Prisma.CheckUpWhereInput[] = [];
  if (relevantSystemIds.length > 0) orTargets.push({ systemId: { in: relevantSystemIds } });
  if (controlIds.length > 0) orTargets.push({ systemId: null, controlId: { in: controlIds } });
  const [checkUps, systemAudits, controlAudits] = await Promise.all([
    orTargets.length === 0 ? [] : tx.checkUp.findMany({ where: { AND: [nonconformityWhere, { OR: orTargets }] }, select: { systemId: true, controlId: true } }),
    relevantSystemIds.length === 0
      ? []
      : tx.internalAudit.findMany({
          where: { status: "CLOSED", closedAt: { not: null }, systems: { some: { systemId: { in: relevantSystemIds } } } },
          select: { closedAt: true, systems: { where: { systemId: { in: relevantSystemIds } }, select: { systemId: true } } },
        }),
    controlIds.length === 0
      ? []
      : tx.internalAudit.findMany({
          where: { status: "CLOSED", closedAt: { not: null }, includeOrganization: true, controls: { some: { controlId: { in: controlIds } } } },
          select: { closedAt: true, controls: { where: { controlId: { in: controlIds } }, select: { controlId: true } } },
        }),
  ]);

  const systemById = new Map(systems.map((system) => [system.id, system]));
  const ncBySystem = new Map<string, number>();
  const ncByControl = new Map<string, number>();
  for (const checkUp of checkUps) {
    if (checkUp.systemId !== null) ncBySystem.set(checkUp.systemId, (ncBySystem.get(checkUp.systemId) ?? 0) + 1);
    else ncByControl.set(checkUp.controlId, (ncByControl.get(checkUp.controlId) ?? 0) + 1);
  }
  const lastBySystem = new Map<string, string>();
  for (const audit of systemAudits) {
    for (const { systemId } of audit.systems) {
      const closed = day(audit.closedAt!);
      if (!lastBySystem.has(systemId) || closed > lastBySystem.get(systemId)!) lastBySystem.set(systemId, closed);
    }
  }
  const lastByControl = new Map<string, string>();
  for (const audit of controlAudits) {
    for (const { controlId } of audit.controls) {
      const closed = day(audit.closedAt!);
      if (!lastByControl.has(controlId) || closed > lastByControl.get(controlId)!) lastByControl.set(controlId, closed);
    }
  }
  const latest = (days: (string | undefined)[]) => days.filter((d): d is string => d !== undefined).sort().pop() ?? null;

  const out = new Map<string, SubjectFacts>();
  for (const id of systemIds) {
    const system = systemById.get(id);
    if (!system) continue;
    out.set(subjectKey({ kind: "SYSTEM", id }), {
      name: system.name,
      facts: { criticality: systemCriticality(system), openNonconformities: ncBySystem.get(id) ?? 0, lastAuditedOn: lastBySystem.get(id) ?? null },
    });
  }
  for (const boundary of boundaries) {
    const memberIds = memberIdsOf(boundary.id);
    out.set(subjectKey({ kind: "BOUNDARY", id: boundary.id }), {
      name: boundary.name,
      facts: {
        criticality: highestCriticality(memberIds.flatMap((id) => (systemById.has(id) ? [systemCriticality(systemById.get(id)!)] : []))),
        openNonconformities: memberIds.reduce((sum, id) => sum + (ncBySystem.get(id) ?? 0), 0),
        lastAuditedOn: latest(memberIds.map((id) => lastBySystem.get(id))),
      },
    });
  }
  const organizationCriticality = highestCriticality(allSystemLevels.map(systemCriticality));
  for (const control of controls) {
    out.set(subjectKey({ kind: "CONTROL", id: control.id }), {
      name: `${control.code} ${control.title}`,
      facts: { criticality: organizationCriticality, openNonconformities: ncByControl.get(control.id) ?? 0, lastAuditedOn: lastByControl.get(control.id) ?? null },
    });
  }
  return out;
}
