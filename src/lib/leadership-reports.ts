import { Prisma, type LeadershipMeasureKey, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { ACTIVE_USER } from "@/lib/active-user";
import { logChangeEvent } from "@/lib/change-events";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { computeLeadershipMeasures, type ReportScope } from "@/lib/leadership-report-measures";
import {
  canManageLeadershipReport,
  defaultReportingDate,
  MEASURE_ORDER,
  monthKey,
  monthStart,
  reportingDateProblem,
  type ComputedMeasure,
  type FrozenMeasure,
  type ReportScopeRef,
  withoutContributions,
} from "@/lib/leadership-report-rules";

/**
 * The Leadership Report service (#642, slice 1 of #556): creating a draft, the live draft read, the reporting date, commentary and
 * the freeze. The routes, My tasks and approval (#643) call it; nothing else writes these tables.
 *
 * Writes (create, reporting date, commentary, freeze) each record a Change Event in the same transaction. Every write that changes
 * an existing report first claims its row with `updateMany ... where frozenAt is null`: that takes the row lock, so a freeze and a
 * commentary edit run one after the other, and a write that finds the report frozen changes nothing. A draft's live read is one
 * RepeatableRead transaction with `tx` passed through every query.
 */

type Tx = Prisma.TransactionClient;
type User = { id: string; role: UserRole };

export type ScopeInfo = { kind: "BUSINESS_UNIT" | "BOUNDARY"; id: string; name: string };

export type ReportSummary = {
  id: string;
  scope: ScopeInfo;
  month: string; // YYYY-MM
  reportingDate: string; // YYYY-MM-DD
  /** When the report was approved; approval is the freeze, so a report is approved exactly when this is set. */
  frozenAt: string | null;
  createdAt: string;
  /** How the reading user reaches it: as one who manages the scope, or as a reader it was shared with (#643). */
  access: "manage" | "shared";
};

export type ReportShare = { userId: string; name: string; email: string; sharedAt: string; sharedByName: string | null };

export type ReportDetail = ReportSummary & {
  frozenScopeName: string | null;
  /** Who approved it (null while a draft, or when the approver's account is gone). */
  approvedByName: string | null;
  /** Who it is shared with. Only a user who manages the scope sees this; a reader gets an empty list. */
  shares: ReportShare[];
  /** Live values for a draft; the stored values for a frozen report. Commentary comes with each measure. */
  measures: (ComputedMeasure & { commentary: string | null })[];
};

const SUMMARY_SELECT = {
  id: true,
  month: true,
  reportingDate: true,
  frozenAt: true,
  frozenScopeName: true,
  createdAt: true,
  businessUnit: { select: { id: true, name: true } },
  boundary: { select: { id: true, name: true } },
} satisfies Prisma.LeadershipReportSelect;

type SummaryRow = Prisma.LeadershipReportGetPayload<{ select: typeof SUMMARY_SELECT }>;

/** The report's scope. An approved report keeps the name the scope had when it was approved, so a rename afterwards doesn't change the report. */
function scopeOf(row: Pick<SummaryRow, "businessUnit" | "boundary" | "frozenScopeName">): ScopeInfo {
  return row.businessUnit
    ? { kind: "BUSINESS_UNIT", id: row.businessUnit.id, name: row.frozenScopeName ?? row.businessUnit.name }
    : { kind: "BOUNDARY", id: row.boundary!.id, name: row.frozenScopeName ?? row.boundary!.name };
}

function summarize(row: SummaryRow, access: ReportSummary["access"] = "manage"): ReportSummary {
  return {
    id: row.id,
    scope: scopeOf(row),
    month: monthKey(row.month),
    reportingDate: row.reportingDate.toISOString().slice(0, 10),
    frozenAt: row.frozenAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    access,
  };
}

const monthName = (month: Date) => month.toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const scopeText = (scope: ScopeInfo) => `${scope.kind === "BUSINESS_UNIT" ? "Business Unit" : "Compliance Boundary"} "${scope.name}"`;

/** The scope a request names, with what the permission check needs; null when it does not exist. */
export async function readScope(db: Tx | typeof prisma, ref: { businessUnitId?: string; boundaryId?: string }) {
  if (ref.businessUnitId !== undefined) {
    const unit = await db.businessUnit.findUnique({ where: { id: ref.businessUnitId }, select: { id: true, name: true } });
    return unit && { info: { kind: "BUSINESS_UNIT", id: unit.id, name: unit.name } as ScopeInfo, boundaryOwnerId: null as string | null, retired: false };
  }
  const boundary = await db.complianceBoundary.findUnique({ where: { id: ref.boundaryId! }, select: { id: true, name: true, boundaryOwnerId: true, retiredAt: true } });
  return boundary && { info: { kind: "BOUNDARY", id: boundary.id, name: boundary.name } as ScopeInfo, boundaryOwnerId: boundary.boundaryOwnerId, retired: boundary.retiredAt !== null };
}

/** May `user` write (and read the draft of) a report for this scope? Reads the Business Risk Owner's portfolio on `db`. */
export async function mayManage(db: Tx | typeof prisma, user: User, scope: ReportScopeRef & { boundaryOwnerId?: string | null }): Promise<boolean> {
  const owned = user.role === "BUSINESS_RISK_OWNER" ? (await getAssignedScope(user.id, db)).businessUnitIds : [];
  return canManageLeadershipReport(user, scope, owned);
}

// --- Create -------------------------------------------------------------------------------------------------------------------------

export type CreateResult =
  | { kind: "ok"; report: ReportSummary }
  | { kind: "scope-not-found" }
  | { kind: "forbidden" }
  | { kind: "retired" }
  | { kind: "bad-date"; message: string }
  | { kind: "duplicate" };

/** Creates the draft for a scope and month, with its five measure rows, and records the Change Event. One per scope and month: the unique index decides a race. */
export async function createLeadershipReport(
  user: User,
  input: { businessUnitId?: string; boundaryId?: string; month: string; reportingDate?: string },
  now = new Date(),
): Promise<CreateResult> {
  const scope = await readScope(prisma, input);
  if (!scope) return { kind: "scope-not-found" };
  const ref: ReportScopeRef = { businessUnitId: input.businessUnitId ?? null, boundaryId: input.boundaryId ?? null };
  if (!(await mayManage(prisma, user, { ...ref, boundaryOwnerId: scope.boundaryOwnerId }))) return { kind: "forbidden" };
  if (scope.retired) return { kind: "retired" };
  const month = monthStart(input.month);
  const reportingDate = input.reportingDate ? new Date(`${input.reportingDate}T00:00:00.000Z`) : defaultReportingDate(month, now);
  const problem = reportingDateProblem(reportingDate, month, now);
  if (problem) return { kind: "bad-date", message: problem };
  try {
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.leadershipReport.create({
        data: {
          businessUnitId: input.businessUnitId ?? null,
          boundaryId: input.boundaryId ?? null,
          month,
          reportingDate,
          createdById: user.id,
          measures: { create: MEASURE_ORDER.map((key) => ({ key })) },
        },
        select: SUMMARY_SELECT,
      });
      await logChangeEvent(null, "LEADERSHIP_REPORT_CHANGED", `Leadership Report created for ${scopeText(scope.info)}, ${monthName(month)}, as of ${input.reportingDate ?? reportingDate.toISOString().slice(0, 10)}`, user.id, tx);
      return created;
    });
    return { kind: "ok", report: summarize(row) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { kind: "duplicate" };
    throw error;
  }
}

// --- Read ---------------------------------------------------------------------------------------------------------------------------

/**
 * The reports `user` may read: an Admin's are all; a Business Risk Owner's those of their Business Units; a Boundary Owner's those of
 * their Boundaries; and, for anyone, the approved reports shared with them (#643). A shared report is listed once, as the user's own
 * when they also manage it.
 */
export async function listLeadershipReports(user: User): Promise<ReportSummary[]> {
  return prisma.$transaction(async (tx) => {
    const or: Prisma.LeadershipReportWhereInput[] = [{ boundary: { is: { boundaryOwnerId: user.id } } }];
    if (user.role === "BUSINESS_RISK_OWNER") or.push({ businessUnitId: { in: (await getAssignedScope(user.id, tx)).businessUnitIds } });
    const managed = await tx.leadershipReport.findMany({ where: user.role === "ADMIN" ? {} : { OR: or }, select: SUMMARY_SELECT });
    const shared = await tx.leadershipReport.findMany({
      where: { frozenAt: { not: null }, shares: { some: { userId: user.id } }, id: { notIn: managed.map((row) => row.id) } },
      select: SUMMARY_SELECT,
    });
    return [...managed.map((row) => summarize(row, "manage")), ...shared.map((row) => summarize(row, "shared"))].sort(
      (a, b) => b.month.localeCompare(a.month) || b.createdAt.localeCompare(a.createdAt),
    );
  }, READ_SNAPSHOT);
}

export type LoadResult = { kind: "ok"; report: ReportDetail } | { kind: "not-found" } | { kind: "forbidden" };

/**
 * One report with its measures: live for a draft (computed as of its reporting date), stored for a frozen one. One RepeatableRead
 * snapshot. Whoever manages the scope reads a draft or an approved report; a User it was shared with reads the approved report only,
 * from the stored copy (a share can't exist on a draft, and a draft is refused to a reader all the same).
 */
export async function loadLeadershipReport(user: User, id: string): Promise<LoadResult> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.leadershipReport.findUnique({
      where: { id },
      select: {
        ...SUMMARY_SELECT,
        businessUnitId: true,
        boundaryId: true,
        frozenBy: { select: { name: true } },
        boundary: { select: { id: true, name: true, boundaryOwnerId: true } },
        measures: { select: { key: true, commentary: true, frozen: true } },
        shares: { select: { userId: true, sharedAt: true, user: { select: { name: true, email: true } }, sharedBy: { select: { name: true } } }, orderBy: { sharedAt: "asc" } },
      },
    });
    if (!row) return { kind: "not-found" } as const;
    const manages = await mayManage(tx, user, { businessUnitId: row.businessUnitId, boundaryId: row.boundaryId, boundaryOwnerId: row.boundary?.boundaryOwnerId ?? null });
    const reads = manages || (row.frozenAt !== null && row.shares.some((share) => share.userId === user.id));
    if (!reads) return { kind: "forbidden" } as const;
    const summary = summarize(row, manages ? "manage" : "shared");
    const stored = new Map(row.measures.map((measure) => [measure.key, measure]));
    let measures: ReportDetail["measures"];
    if (row.frozenAt !== null) {
      // A frozen report is read from what was stored, and nothing else.
      measures = MEASURE_ORDER.flatMap((key) => {
        const frozen = stored.get(key)?.frozen as FrozenMeasure | null | undefined;
        return frozen ? [withoutContributions(frozen)] : [];
      });
    } else {
      const scope: ReportScope = row.businessUnitId !== null ? { businessUnitId: row.businessUnitId } : { boundaryId: row.boundaryId! };
      const live = await computeLeadershipMeasures(tx, scope, row.reportingDate);
      measures = live.map((measure) => ({ ...measure, commentary: stored.get(measure.key)?.commentary ?? null }));
    }
    const shares: ReportShare[] = manages
      ? row.shares.map((share) => ({ userId: share.userId, name: share.user.name, email: share.user.email, sharedAt: share.sharedAt.toISOString(), sharedByName: share.sharedBy?.name ?? null }))
      : [];
    return { kind: "ok", report: { ...summary, frozenScopeName: row.frozenScopeName, approvedByName: row.frozenBy?.name ?? null, shares, measures } } as const;
  }, READ_SNAPSHOT);
}

export type PrintableResult = LoadResult | { kind: "not-approved" };

/**
 * The report for the print view (#644): the approved report exactly as `loadLeadershipReport` reads it for this user, so the same people
 * may print it, with the share list removed (a PDF holds the frozen figures, definitions and commentary only). A draft is `not-approved`
 * for whoever may read it, and a refusal stays a refusal.
 */
export async function loadPrintableReport(user: User, id: string): Promise<PrintableResult> {
  const result = await loadLeadershipReport(user, id);
  if (result.kind !== "ok") return result;
  if (result.report.frozenAt === null) return { kind: "not-approved" };
  return { kind: "ok", report: { ...result.report, shares: [] } };
}

// --- Writes on a draft ---------------------------------------------------------------------------------------------------------------

export type WriteResult = { kind: "ok" } | { kind: "not-found" } | { kind: "forbidden" } | { kind: "frozen" } | { kind: "bad-date"; message: string };

type Locked = { scope: ScopeInfo; month: Date };

/**
 * The shared start of a write: finds the report, checks the person may write it, then claims its row if it is still a draft (the row
 * lock serialises this write with a freeze and with other writes). Returns the refusal, or the report's scope and month.
 */
async function claimDraft(tx: Tx, user: User, id: string, now: Date): Promise<WriteResult | { kind: "claimed"; locked: Locked }> {
  const row = await tx.leadershipReport.findUnique({ where: { id }, select: { ...SUMMARY_SELECT, businessUnitId: true, boundaryId: true, boundary: { select: { id: true, name: true, boundaryOwnerId: true } } } });
  if (!row) return { kind: "not-found" };
  if (!(await mayManage(tx, user, { businessUnitId: row.businessUnitId, boundaryId: row.boundaryId, boundaryOwnerId: row.boundary?.boundaryOwnerId ?? null }))) return { kind: "forbidden" };
  const claimed = await tx.leadershipReport.updateMany({ where: { id, frozenAt: null }, data: { updatedAt: now } });
  if (claimed.count === 0) return { kind: "frozen" };
  return { kind: "claimed", locked: { scope: scopeOf(row), month: row.month } };
}

/** Changes the reporting date of a draft. */
export async function setReportingDate(user: User, id: string, reportingDate: string, now = new Date()): Promise<WriteResult> {
  return prisma.$transaction(async (tx) => {
    const claim = await claimDraft(tx, user, id, now);
    if (claim.kind !== "claimed") return claim;
    const date = new Date(`${reportingDate}T00:00:00.000Z`);
    const problem = reportingDateProblem(date, claim.locked.month, now);
    if (problem) {
      // Abort the claim's write: nothing may change on a refusal.
      throw new RefusedDate(problem);
    }
    await tx.leadershipReport.update({ where: { id }, data: { reportingDate: date } });
    await logChangeEvent(null, "LEADERSHIP_REPORT_CHANGED", `Leadership Report for ${scopeText(claim.locked.scope)}, ${monthName(claim.locked.month)}: reporting date set to ${reportingDate}`, user.id, tx);
    return { kind: "ok" } as const;
  }).catch((error) => {
    if (error instanceof RefusedDate) return { kind: "bad-date", message: error.message } as const;
    throw error;
  });
}

class RefusedDate extends Error {}

/** Writes (or clears, with null) the commentary on one measure of a draft. */
export async function setCommentary(user: User, id: string, key: LeadershipMeasureKey, commentary: string | null, now = new Date()): Promise<WriteResult> {
  return prisma.$transaction(async (tx) => {
    const claim = await claimDraft(tx, user, id, now);
    if (claim.kind !== "claimed") return claim;
    const updated = await tx.leadershipReportMeasure.updateMany({ where: { reportId: id, key }, data: { commentary, commentaryUpdatedAt: now, commentaryUpdatedById: user.id } });
    if (updated.count === 0) return { kind: "not-found" } as const;
    await logChangeEvent(null, "LEADERSHIP_REPORT_CHANGED", `Leadership Report for ${scopeText(claim.locked.scope)}, ${monthName(claim.locked.month)}: commentary on "${key}" ${commentary === null ? "cleared" : "written"}`, user.id, tx);
    return { kind: "ok" } as const;
  });
}

// --- Freeze -------------------------------------------------------------------------------------------------------------------------

export type FreezeResult = { kind: "frozen"; measures: FrozenMeasure[] } | { kind: "not-found" } | { kind: "already-frozen" };

/**
 * Freezes a draft: stores every measure as computed at that moment as of the report's reporting date (label, definition, every line's
 * numerator, denominator, value and trend, and the commentary) and the scope's name, sets `frozenAt` and `frozenById`, and records the
 * Change Event, all in the caller's transaction `tx`. After it the report can't be written: every write finds `frozenAt` set and
 * changes nothing, and reads return the stored copy only. Approval (#643) calls this in its own transaction, after checking who may
 * approve; this function checks no permission. Open `tx` as RepeatableRead (`READ_SNAPSHOT`) so the measures agree with one another:
 * the claim below is its first statement and it fails with a serialization error if a draft write committed after the snapshot.
 *
 * A second call finds it frozen and returns `already-frozen`, changing nothing (the stored copy is never recomputed).
 */
export async function freezeLeadershipReport(tx: Tx, reportId: string, actorId: string, now = new Date()): Promise<FreezeResult> {
  const claimed = await tx.leadershipReport.updateMany({ where: { id: reportId, frozenAt: null }, data: { frozenAt: now, frozenById: actorId } });
  if (claimed.count === 0) {
    const exists = await tx.leadershipReport.findUnique({ where: { id: reportId }, select: { id: true } });
    return exists ? { kind: "already-frozen" } : { kind: "not-found" };
  }
  const row = await tx.leadershipReport.findUniqueOrThrow({
    where: { id: reportId },
    select: { ...SUMMARY_SELECT, businessUnitId: true, boundaryId: true, measures: { select: { id: true, key: true, commentary: true } } },
  });
  const scope = scopeOf(row);
  const refScope: ReportScope = row.businessUnitId !== null ? { businessUnitId: row.businessUnitId } : { boundaryId: row.boundaryId! };
  // The freeze keeps each System's contribution too, for the Business Area total (#644).
  const live = await computeLeadershipMeasures(tx, refScope, row.reportingDate, { contributions: true });
  const commentary = new Map(row.measures.map((measure) => [measure.key, measure]));
  const frozen: FrozenMeasure[] = [];
  for (const measure of live) {
    const stored = commentary.get(measure.key);
    const copy: FrozenMeasure = { ...measure, commentary: stored?.commentary ?? null };
    frozen.push(copy);
    if (stored) await tx.leadershipReportMeasure.update({ where: { id: stored.id }, data: { frozen: copy as unknown as Prisma.InputJsonValue } });
  }
  await tx.leadershipReport.update({ where: { id: reportId }, data: { frozenScopeName: scope.name } });
  await logChangeEvent(null, "LEADERSHIP_REPORT_CHANGED", `Leadership Report for ${scopeText(scope)}, ${monthName(row.month)}, as of ${row.reportingDate.toISOString().slice(0, 10)}, approved and frozen`, actorId, tx);
  return { kind: "frozen", measures: frozen.map(withoutContributions) };
}

// --- Approval -------------------------------------------------------------------------------------------------------------------------

export type ApproveResult = { kind: "approved"; measures: FrozenMeasure[] } | { kind: "not-found" } | { kind: "forbidden" } | { kind: "already-approved" };

const isSerializationFailure = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";

/**
 * Approves a draft (#643). Only the scope's owner may: the Business Risk Owner whose portfolio holds the Business Unit, the Boundary
 * Owner, or an Admin; the check comes before anything is written. Approval is the freeze: `freezeLeadershipReport` runs in the same
 * RepeatableRead transaction and records the Change Event. When two approvals race, the loser either finds the report frozen or hits
 * a serialization failure on the row the winner changed; both answer `already-approved` and the report is frozen exactly once. A
 * serialization failure that is not an approval (a draft write that committed after the snapshot) is retried on a fresh snapshot.
 */
export async function approveLeadershipReport(user: User, id: string, now = new Date()): Promise<ApproveResult> {
  const row = await prisma.leadershipReport.findUnique({ where: { id }, select: { businessUnitId: true, boundaryId: true, boundary: { select: { boundaryOwnerId: true } } } });
  if (!row) return { kind: "not-found" };
  if (!(await mayManage(prisma, user, { businessUnitId: row.businessUnitId, boundaryId: row.boundaryId, boundaryOwnerId: row.boundary?.boundaryOwnerId ?? null }))) return { kind: "forbidden" };
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await prisma.$transaction((tx) => freezeLeadershipReport(tx, id, user.id, now), READ_SNAPSHOT);
      if (result.kind === "frozen") return { kind: "approved", measures: result.measures };
      return result.kind === "not-found" ? { kind: "not-found" } : { kind: "already-approved" };
    } catch (error) {
      if (!isSerializationFailure(error)) throw error;
      const current = await prisma.leadershipReport.findUnique({ where: { id }, select: { frozenAt: true } });
      if (!current) return { kind: "not-found" };
      if (current.frozenAt !== null) return { kind: "already-approved" };
      if (attempt >= 3) throw error;
    }
  }
}

// --- Sharing --------------------------------------------------------------------------------------------------------------------------

export type ShareResult =
  | { kind: "ok"; added: number }
  | { kind: "not-found" }
  | { kind: "forbidden" }
  | { kind: "not-approved" }
  | { kind: "unknown-users" };

/** The report, its scope and whether `user` manages it: the start of a share or an unshare. */
async function reportForSharing(tx: Tx, user: User, id: string) {
  const row = await tx.leadershipReport.findUnique({
    where: { id },
    select: { ...SUMMARY_SELECT, businessUnitId: true, boundaryId: true, boundary: { select: { id: true, name: true, boundaryOwnerId: true } } },
  });
  if (!row) return { kind: "not-found" } as const;
  if (!(await mayManage(tx, user, { businessUnitId: row.businessUnitId, boundaryId: row.boundaryId, boundaryOwnerId: row.boundary?.boundaryOwnerId ?? null }))) return { kind: "forbidden" } as const;
  return { kind: "ok", row } as const;
}

/**
 * Shares an approved report with the chosen Users (#643): the scope's owner or an Admin, approved reports only. A User it is already
 * shared with is left as is. Each new share records a Change Event in the same transaction. Sharing gives read access to this report
 * and no right to anything else.
 */
export async function shareLeadershipReport(user: User, id: string, userIds: string[]): Promise<ShareResult> {
  return prisma.$transaction(async (tx) => {
    const found = await reportForSharing(tx, user, id);
    if (found.kind !== "ok") return found;
    if (found.row.frozenAt === null) return { kind: "not-approved" } as const;
    const readers = await tx.user.findMany({ where: { id: { in: userIds }, ...ACTIVE_USER }, select: { id: true, name: true } });
    if (readers.length !== new Set(userIds).size) return { kind: "unknown-users" } as const;
    const created = await tx.leadershipReportShare.createManyAndReturn({
      data: readers.map((reader) => ({ reportId: id, userId: reader.id, sharedById: user.id })),
      skipDuplicates: true,
      select: { userId: true },
    });
    const names = new Map(readers.map((reader) => [reader.id, reader.name]));
    const scope = scopeOf(found.row);
    for (const share of created) {
      await logChangeEvent(null, "LEADERSHIP_REPORT_CHANGED", `Leadership Report for ${scopeText(scope)}, ${monthName(found.row.month)}, shared with ${names.get(share.userId)}`, user.id, tx);
    }
    return { kind: "ok", added: created.length } as const;
  });
}

export type UnshareResult = { kind: "ok" } | { kind: "not-found" } | { kind: "forbidden" };

/** Removes one share (#643). The same people who may share may remove; nothing is left behind of the reader's access. */
export async function unshareLeadershipReport(user: User, id: string, readerId: string): Promise<UnshareResult> {
  return prisma.$transaction(async (tx) => {
    const found = await reportForSharing(tx, user, id);
    if (found.kind !== "ok") return found;
    const removed = await tx.leadershipReportShare.deleteMany({ where: { reportId: id, userId: readerId } });
    if (removed.count === 0) return { kind: "not-found" } as const;
    const reader = await tx.user.findUnique({ where: { id: readerId }, select: { name: true } });
    await logChangeEvent(null, "LEADERSHIP_REPORT_CHANGED", `Leadership Report for ${scopeText(scopeOf(found.row))}, ${monthName(found.row.month)}, no longer shared with ${reader?.name ?? readerId}`, user.id, tx);
    return { kind: "ok" } as const;
  });
}
