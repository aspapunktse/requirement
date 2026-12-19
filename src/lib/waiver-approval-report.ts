import type { Prisma, UserRole } from "@prisma/client";
import { EFFECTIVE_SCOPE_SELECT, effectiveScopeIds } from "@/lib/effective-framework-scope";
import { getApplicableControls } from "@/lib/control-assessments";
import { getSystemClassification, visibleSystemsWhere } from "@/lib/system-visibility";
import { waiverState, type WaiverState } from "@/lib/waiver-approval-rules";
import { countWaiverApprovals, latestPerControl, NO_WAIVER_COUNTS, waiverControlKey, type WaiverCounts, type WaiverLaneItem } from "@/lib/waiver-approval-lanes";

/**
 * The Waiver Approval reads behind the reports (#606, slice 4 of #550): the state per Control in a Compliance Boundary's Statement of
 * Applicability, and the counts of pending, current and expired Waiver Approvals on a Framework's page. Both are read on the caller's
 * transaction (every query on `tx`, so they agree with the rest of the page's snapshot), only for the System ids the caller passes,
 * which are Systems the acting user may read: nothing here widens visibility. The figures are shown beside the status and the compliance
 * figure and never feed either: a Waiver Approval isn't an input to the Requirement result, the Compliance Percentage or any gate.
 */

type Db = Prisma.TransactionClient;

/** The state of one Control on one System as a report shows it: the record that stands for it, or `NONE` for a Waived Assessment with no approval standing. */
export type WaiverControlState = {
  systemId: string;
  controlId: string;
  state: WaiverState | "NONE";
  /** `YYYY-MM-DD`, the last valid day; null unless the record is an approval. */
  expiresOn: string | null;
  approvalId: string | null;
};

/** Every Waiver Approval of the given Systems and Controls, as lane items (the state derived for `now`). */
export async function readWaiverLaneItems(db: Db, systemIds: string[], controlIds: string[], now: Date): Promise<WaiverLaneItem[]> {
  if (systemIds.length === 0 || controlIds.length === 0) return [];
  const rows = await db.waiverApproval.findMany({
    where: { systemId: { in: systemIds }, controlId: { in: controlIds } },
    select: { id: true, systemId: true, controlId: true, status: true, expiresOn: true, requestedAt: true, decidedAt: true, renewsId: true },
  });
  return rows.map((row) => ({
    id: row.id,
    systemId: row.systemId,
    controlId: row.controlId,
    state: waiverState(row, now),
    expiresOn: row.expiresOn?.toISOString().slice(0, 10) ?? null,
    requestedAt: row.requestedAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    renewsId: row.renewsId,
  }));
}

/**
 * Which of the given Waived Assessments are on a Control that still applies to its System now (a stale Assessment left behind by a
 * scope change has no approval to ask for and isn't reported). Keys are `systemId:controlId`.
 */
export async function applicableAssessmentKeys(db: Db, assessments: { systemId: string; controlId: string }[]): Promise<Set<string>> {
  const keys = new Set<string>();
  for (const systemId of new Set(assessments.map((assessment) => assessment.systemId))) {
    const classification = await getSystemClassification(db, systemId);
    if (!classification) continue;
    const controlIds = assessments.filter((assessment) => assessment.systemId === systemId).map((assessment) => assessment.controlId);
    for (const control of await getApplicableControls(classification, { controlIds }, db)) keys.add(`${systemId}:${control.id}`);
  }
  return keys;
}

/**
 * What a report shows of the Waiver Approvals of `systemIds` on `controlIds`: the state of each (System, Control) pair that has a
 * record or a Waived Assessment, and the counts of pending, current and expired. The state is the record that stands for the Control
 * (its current approval, else the request waiting, else the newest record), or `NONE` when the Assessment is Waived and no pending
 * request or approval (current or expired) accompanies it. A pair that is neither Waived nor has a record is left out. Only the Systems
 * passed in are read, so a caller that passes the Systems the reader may open reports nothing of the others, in a list or a count.
 */
export async function readWaiverReport(db: Db, systemIds: string[], controlIds: string[], now: Date): Promise<{ states: WaiverControlState[]; counts: WaiverCounts }> {
  if (systemIds.length === 0 || controlIds.length === 0) return { states: [], counts: { ...NO_WAIVER_COUNTS } };
  const items = await readWaiverLaneItems(db, systemIds, controlIds, now);
  const waived = await db.controlAssessment.findMany({ where: { status: "WAIVED", systemId: { in: systemIds }, controlId: { in: controlIds } }, select: { systemId: true, controlId: true } });
  const holding = new Set(items.filter((item) => item.state === "PENDING" || item.state === "APPROVED" || item.state === "EXPIRED").map(waiverControlKey));
  const bare = waived.filter((assessment) => !holding.has(waiverControlKey(assessment)));
  const applicable = await applicableAssessmentKeys(db, bare);
  const states = new Map<string, WaiverControlState>();
  for (const [key, item] of latestPerControl(items)) states.set(key, { systemId: item.systemId, controlId: item.controlId, state: item.state, expiresOn: item.expiresOn, approvalId: item.id });
  for (const assessment of bare) {
    const key = waiverControlKey(assessment);
    if (applicable.has(key)) states.set(key, { systemId: assessment.systemId, controlId: assessment.controlId, state: "NONE", expiresOn: null, approvalId: null });
  }
  return { states: [...states.values()], counts: countWaiverApprovals(items) };
}

/**
 * The counts for a Framework's page: Waiver Approvals on the Controls mapped to it (`controlIds`), on Systems the user may read that
 * have the Framework in effective scope (every readable System for the base Framework). A Control mapped to two Frameworks counts under both.
 */
export async function readFrameworkWaiverCounts(
  db: Db,
  user: { id: string; role: UserRole },
  framework: { id: string; isBase: boolean },
  controlIds: string[],
  now: Date,
): Promise<WaiverCounts> {
  const visible = await visibleSystemsWhere(user, db);
  const systems = await db.system.findMany({ where: visible, select: { id: true, ...EFFECTIVE_SCOPE_SELECT } });
  const inScope = systems.filter((system) => framework.isBase || effectiveScopeIds(system).includes(framework.id)).map((system) => system.id);
  if (inScope.length === 0 || controlIds.length === 0) return { ...NO_WAIVER_COUNTS };
  return countWaiverApprovals(await readWaiverLaneItems(db, inScope, controlIds, now));
}
