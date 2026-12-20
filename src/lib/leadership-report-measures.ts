import type { LeadershipMeasureKey, Prisma, RiskStatus } from "@prisma/client";
import { COUNTED_STATUSES } from "@/lib/compliance-boundary";
import {
  endOfDay,
  MAX_SNAPSHOT_AGE_DAYS,
  MEASURE_DEFINITION,
  MEASURE_LABEL,
  MEASURE_ORDER,
  percent,
  type ComputedMeasure,
  type MeasureLine,
  type SystemContribution,
  type TrendPoint,
  withoutContributions,
} from "@/lib/leadership-report-rules";

/**
 * The measures of a Leadership Report (#642), computed as of a reporting date from existing records. Every function takes the
 * caller's transaction client and reads only through it, so a report's five measures agree with one another (the caller opens one
 * RepeatableRead transaction). Nothing here writes.
 *
 * "As of the reporting date" is the end of that UTC day: a record counts if it existed (was created, decided) before the next UTC day
 * started. Records whose history the app keeps (Risk status, Corrective Action verification, Waiver Approval decision, end and
 * supersession, the daily compliance snapshots) are read as they were. Two things are not versioned and are read as they are now: the
 * scope's membership (a Business Unit's Systems, a Boundary's Systems and the Systems' status) and a Risk's deadline.
 *
 * `options.contributions` keeps, on each line, what every System added to it (`MeasureLine.contributions`); the freeze asks for it (#644).
 *
 * Scope: a Business Unit is the Systems that declare it; a Compliance Boundary is its member Systems. Records that belong to no System
 * (an Organization Risk, an Organization-level Corrective Action) are in no scope.
 */

type Db = Prisma.TransactionClient;
export type ReportScope = { businessUnitId: string; boundaryId?: never } | { boundaryId: string; businessUnitId?: never };

const DAY_MS = 86_400_000;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The ids of the Systems in scope, and (for the trend) which of them count: an ATO or Onboarded, as in a Boundary's figures. */
async function scopeSystems(db: Db, scope: ReportScope): Promise<{ all: string[]; counted: string[] }> {
  const rows =
    scope.businessUnitId !== undefined
      ? await db.system.findMany({ where: { businessUnits: { some: { id: scope.businessUnitId } } }, select: { id: true, status: true } })
      : (await db.complianceBoundarySystem.findMany({ where: { boundaryId: scope.boundaryId }, select: { system: { select: { id: true, status: true } } } })).map((row) => row.system);
  return {
    all: rows.map((row) => row.id),
    counted: rows.filter((row) => (COUNTED_STATUSES as readonly string[]).includes(row.status)).map((row) => row.id),
  };
}

/** The date `months` calendar months before `date`, the same day of the month or the last day of a shorter one. */
export function monthsBefore(date: Date, months: number): Date {
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(date.getUTCDate(), lastDay)));
}

type SnapshotRow = { systemId: string | null; frameworkId: string; day: Date; met: number; partiallyMet: number; notMet: number };

/**
 * The compliance trend: one line per Framework with at least one usable snapshot, each with six points ending at the reporting date.
 * A point takes each System's own latest snapshot on or before the date (a Boundary has one series), ignoring one more than 40 days
 * older than the date, and pools their Met and applicable counts. Retention keeps different days for different Systems after 90 days,
 * so pooling by one exact day would silently drop Systems.
 */
async function complianceMeasure(db: Db, scope: ReportScope, systems: { counted: string[] }, reportingDate: Date): Promise<MeasureLine[]> {
  const asked = [5, 4, 3, 2, 1, 0].map((back) => monthsBefore(reportingDate, back));
  const from = new Date(asked[0].getTime() - MAX_SNAPSHOT_AGE_DAYS * DAY_MS);
  const where = { day: { gte: from, lte: reportingDate } };
  const select = { frameworkId: true, day: true, met: true, partiallyMet: true, notMet: true } as const;
  const rows: SnapshotRow[] =
    scope.businessUnitId !== undefined
      ? systems.counted.length === 0
        ? []
        : await db.complianceSnapshot.findMany({ where: { ...where, systemId: { in: systems.counted } }, select: { ...select, systemId: true } })
      : (await db.boundaryComplianceSnapshot.findMany({ where: { ...where, boundaryId: scope.boundaryId }, select })).map((row) => ({ ...row, systemId: null }));
  if (rows.length === 0) return [];

  // Per Framework, then per series (a System, or the Boundary), the snapshots by day.
  const series = new Map<string, Map<string, SnapshotRow[]>>();
  for (const row of rows) {
    const bySeries = series.get(row.frameworkId) ?? new Map<string, SnapshotRow[]>();
    const key = row.systemId ?? "";
    bySeries.set(key, [...(bySeries.get(key) ?? []), row]);
    series.set(row.frameworkId, bySeries);
  }
  const frameworks = await db.framework.findMany({ where: { id: { in: [...series.keys()] } }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  const lines: MeasureLine[] = [];
  for (const framework of frameworks) {
    const seriesEntries = [...(series.get(framework.id)?.entries() ?? [])];
    const bySeries = seriesEntries.map(([, snapshots]) => snapshots);
    const trend: TrendPoint[] = asked.map((date) => {
      let met = 0;
      let applicable = 0;
      let latest: Date | null = null;
      for (const snapshots of bySeries) {
        let found: SnapshotRow | undefined;
        for (const row of snapshots) if (row.day.getTime() <= date.getTime() && (!found || row.day.getTime() > found.day.getTime())) found = row;
        if (!found || date.getTime() - found.day.getTime() > MAX_SNAPSHOT_AGE_DAYS * DAY_MS) continue;
        met += found.met;
        applicable += found.met + found.partiallyMet + found.notMet;
        if (!latest || found.day.getTime() > latest.getTime()) latest = found.day;
      }
      const usable = latest !== null;
      return {
        asked: isoDay(date),
        day: latest ? isoDay(latest) : null,
        numerator: usable ? met : null,
        denominator: usable ? applicable : null,
        value: usable ? percent(met, applicable) : null,
      };
    });
    const headline = trend[trend.length - 1];
    // Each System's own share of the headline: its latest usable snapshot on or before the reporting date (a Business Unit's report only; a Boundary has one series).
    const contributions: SystemContribution[] = [];
    for (const [systemId, snapshots] of seriesEntries) {
      if (systemId === "") continue;
      let found: SnapshotRow | undefined;
      for (const row of snapshots) if (row.day.getTime() <= reportingDate.getTime() && (!found || row.day.getTime() > found.day.getTime())) found = row;
      if (!found || reportingDate.getTime() - found.day.getTime() > MAX_SNAPSHOT_AGE_DAYS * DAY_MS) continue;
      contributions.push({ systemId, numerator: found.met, denominator: found.met + found.partiallyMet + found.notMet });
    }
    lines.push({ label: framework.name, frameworkId: framework.id, numerator: headline.numerator ?? 0, denominator: headline.denominator ?? 0, value: headline.value, trend, ...(contributions.length > 0 ? { contributions } : {}) });
  }
  return lines;
}

/** A Risk's status on the reporting date, from the append-only status history; the current status when the history says nothing. */
function statusAsOf(current: RiskStatus, history: { fromStatus: string | null; toStatus: string; changedAt: Date }[], end: Date): string {
  let before: string | null = null;
  for (const change of history) if (change.changedAt.getTime() < end.getTime()) before = change.toStatus;
  if (before !== null) return before;
  const after = history.find((change) => change.changedAt.getTime() >= end.getTime() && change.fromStatus !== null);
  return after ? after.fromStatus! : current;
}

async function overdueRisksMeasure(db: Db, systemIds: string[], reportingDate: Date): Promise<MeasureLine[]> {
  const end = endOfDay(reportingDate);
  const risks = systemIds.length === 0 ? [] : await db.risk.findMany({ where: { systemId: { in: systemIds }, createdAt: { lt: end } }, select: { id: true, systemId: true, status: true, deadline: true } });
  const history = risks.length === 0 ? [] : await db.statusChange.findMany({ where: { subjectType: "RISK", subjectId: { in: risks.map((risk) => risk.id) } }, orderBy: [{ changedAt: "asc" }, { id: "asc" }], select: { subjectId: true, fromStatus: true, toStatus: true, changedAt: true } });
  const byRisk = new Map<string, typeof history>();
  for (const change of history) byRisk.set(change.subjectId, [...(byRisk.get(change.subjectId) ?? []), change]);
  let open = 0;
  let overdue = 0;
  const bySystem = new Map<string, SystemContribution>();
  for (const risk of risks) {
    if (statusAsOf(risk.status, byRisk.get(risk.id) ?? [], end) !== "OPEN") continue;
    open += 1;
    const share = bySystem.get(risk.systemId!) ?? { systemId: risk.systemId!, numerator: 0, denominator: 0 };
    share.denominator += 1;
    // Overdue: the deadline day has passed; the deadline day itself is not overdue (as for a Check-up's due date).
    if (risk.deadline !== null && risk.deadline.getTime() < reportingDate.getTime()) {
      overdue += 1;
      share.numerator += 1;
    }
    bySystem.set(risk.systemId!, share);
  }
  return [{ label: "Overdue of open Risks", numerator: overdue, denominator: open, value: percent(overdue, open), contributions: [...bySystem.values()] }];
}

async function correctiveActionsMeasure(db: Db, systemIds: string[], reportingDate: Date): Promise<MeasureLine[]> {
  const end = endOfDay(reportingDate);
  const actions =
    systemIds.length === 0
      ? []
      : await db.correctiveAction.findMany({
          where: { checkUp: { is: { systemId: { in: systemIds } } }, createdAt: { lt: end } },
          select: { status: true, updatedAt: true, checkUp: { select: { systemId: true } }, revisions: { where: { decision: "VERIFIED" }, select: { decidedAt: true } } },
        });
  let open = 0;
  const bySystem = new Map<string, SystemContribution>();
  for (const action of actions) {
    // Verified is final. The day it was verified is the decision on its last Verified revision.
    const decided = action.revisions.map((revision) => revision.decidedAt).filter((at): at is Date => at !== null);
    const verifiedAt = action.status !== "VERIFIED" ? null : decided.length > 0 ? new Date(Math.max(...decided.map((at) => at.getTime()))) : action.updatedAt;
    const systemId = action.checkUp.systemId!;
    const share = bySystem.get(systemId) ?? { systemId, numerator: 0, denominator: 0 };
    share.denominator += 1;
    if (verifiedAt === null || verifiedAt.getTime() >= end.getTime()) {
      open += 1;
      share.numerator += 1;
    }
    bySystem.set(systemId, share);
  }
  return [{ label: "Open of all Corrective Actions", numerator: open, denominator: actions.length, value: percent(open, actions.length), contributions: [...bySystem.values()] }];
}

/** The Waiver Approvals standing on the reporting date: approved by then and not ended, revoked or superseded by then. */
async function standingWaivers(db: Db, systemIds: string[], reportingDate: Date): Promise<{ systemId: string; expiresOn: Date }[]> {
  if (systemIds.length === 0) return [];
  const end = endOfDay(reportingDate);
  const rows = await db.waiverApproval.findMany({
    where: { systemId: { in: systemIds }, status: { in: ["APPROVED", "SUPERSEDED", "REVOKED", "ENDED"] }, decidedAt: { lt: end }, expiresOn: { not: null } },
    select: { systemId: true, expiresOn: true, endedAt: true, supersededBy: { select: { decidedAt: true } } },
  });
  return rows
    .filter((row) => (row.endedAt === null || row.endedAt.getTime() >= end.getTime()) && (row.supersededBy?.decidedAt == null || row.supersededBy.decidedAt.getTime() >= end.getTime()))
    .map((row) => ({ systemId: row.systemId, expiresOn: row.expiresOn! }));
}

/** One measure's lines, for the key. */
async function linesFor(db: Db, key: LeadershipMeasureKey, scope: ReportScope, systems: { all: string[]; counted: string[] }, reportingDate: Date): Promise<MeasureLine[]> {
  switch (key) {
    case "COMPLIANCE_PERCENTAGE":
      return complianceMeasure(db, scope, systems, reportingDate);
    case "OVERDUE_RISKS":
      return overdueRisksMeasure(db, systems.all, reportingDate);
    case "OPEN_CORRECTIVE_ACTIONS":
      return correctiveActionsMeasure(db, systems.all, reportingDate);
    case "CURRENT_WAIVER_APPROVALS":
    case "EXPIRED_WAIVER_APPROVALS": {
      const standing = await standingWaivers(db, systems.all, reportingDate);
      const current = key === "CURRENT_WAIVER_APPROVALS";
      const matching = standing.filter((row) => (row.expiresOn.getTime() >= reportingDate.getTime()) === current);
      const bySystem = new Map<string, SystemContribution>();
      for (const row of standing) {
        const share = bySystem.get(row.systemId) ?? { systemId: row.systemId, numerator: 0, denominator: 0 };
        share.denominator += 1;
        if (matching.includes(row)) share.numerator += 1;
        bySystem.set(row.systemId, share);
      }
      return [{ label: current ? "Current of standing approvals" : "Expired of standing approvals", numerator: matching.length, denominator: standing.length, value: percent(matching.length, standing.length), contributions: [...bySystem.values()] }];
    }
  }
}

/**
 * Every measure of a report for `scope` as of `reportingDate` (a midnight-UTC calendar date), in display order. Call it on a
 * transaction client; the whole report is read from one snapshot when that transaction is RepeatableRead.
 */
export async function computeLeadershipMeasures(db: Db, scope: ReportScope, reportingDate: Date, options: { contributions?: boolean } = {}): Promise<ComputedMeasure[]> {
  const systems = await scopeSystems(db, scope);
  const measures: ComputedMeasure[] = [];
  for (const key of MEASURE_ORDER) {
    const measure: ComputedMeasure = { key, label: MEASURE_LABEL[key], definition: MEASURE_DEFINITION[key], asOf: isoDay(reportingDate), lines: await linesFor(db, key, scope, systems, reportingDate) };
    // The freeze also keeps which Systems the measure covers (compliance: those with a Compliance Snapshot series, i.e. the counted ones).
    if (options.contributions) measure.systemIds = [...(key === "COMPLIANCE_PERCENTAGE" ? systems.counted : systems.all)].sort();
    measures.push(options.contributions ? measure : withoutContributions(measure));
  }
  return measures;
}
