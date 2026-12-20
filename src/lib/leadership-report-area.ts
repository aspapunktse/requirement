import type { LeadershipMeasureKey, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { getAssignedScope } from "@/lib/business-risk-owner";
import {
  MEASURE_ORDER,
  monthKey,
  monthStart,
  percent,
  type FrozenMeasure,
  type SystemContribution,
} from "@/lib/leadership-report-rules";

/**
 * The Business Area view of Leadership Reports (#644, the roll-up of #556): every Business Unit in a Business Area with its report for
 * one month, and one total for the whole area.
 *
 * - The total is built from each unit's **frozen** report only, so it stays reproducible. A draft is listed as a draft and a unit with
 *   no report as missing; neither feeds the total.
 * - A System counts **once**, even when it declares several of the area's units: the frozen measures keep each System's contribution
 *   (`MeasureLine.contributions`) and which Systems the measure covered (`systemIds`), and the total pools over distinct Systems. When
 *   two units both cover a System, the later reporting date decides it (the unit name breaks a tie), even to zero when the System had
 *   nothing to contribute then. Compliance is pooled by Framework id, not by name.
 * - A report frozen before the contributions were stored has none. If any approved report lacks them the total falls back to adding up
 *   the units' own totals and says so (`mayCountSystemTwice`).
 * - One RepeatableRead snapshot; the check of who may read comes first.
 */

export type AreaUnitReport = { id: string; status: "approved" | "draft"; reportingDate: string; frozenAt: string | null; approvedByName: string | null };

export type AreaUnitRow = { businessUnit: { id: string; name: string }; report: AreaUnitReport | null };

export type AreaTotalLine = { label: string; numerator: number; denominator: number; value: number | null };

export type AreaTotalMeasure = { key: LeadershipMeasureKey; label: string; definition: string; lines: AreaTotalLine[] };

export type AreaTotal = {
  /** How many units' approved reports it is built from. */
  approvedReports: number;
  /** The distinct Systems behind it; null on the fallback, which cannot tell. */
  systems: number | null;
  /** True when it adds up the units' totals because an approved report has no stored contributions: a System in two units may count twice. */
  mayCountSystemTwice: boolean;
  measures: AreaTotalMeasure[];
};

export type AreaView = { area: { id: string; name: string }; month: string; units: AreaUnitRow[]; total: AreaTotal | null };

export type AreaResult = { kind: "ok"; view: AreaView } | { kind: "not-found" } | { kind: "forbidden" };

type User = { id: string; role: UserRole };

/** The Business Areas `user` may open the view for: an Admin all of them, a Business Risk Owner the ones assigned to them. */
export async function listAreasFor(user: User): Promise<{ id: string; name: string }[]> {
  if (user.role === "ADMIN") return prisma.businessArea.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  if (user.role !== "BUSINESS_RISK_OWNER") return [];
  const { businessAreaIds } = await getAssignedScope(user.id);
  return businessAreaIds.length === 0 ? [] : prisma.businessArea.findMany({ where: { id: { in: businessAreaIds } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}

type FrozenReport = { unitName: string; reportingDate: string; measures: FrozenMeasure[] };

/**
 * True when the report stored what a pooled total needs: the Systems each measure covered (so a later report supersedes an earlier one
 * for a System even where it contributes nothing) and, on every compliance line, the Framework's id. A report frozen before that has
 * neither, and the total falls back to adding up the units' totals.
 */
const hasContributions = (report: FrozenReport) =>
  report.measures.length > 0 && report.measures.every((measure) => measure.systemIds !== undefined && (measure.key !== "COMPLIANCE_PERCENTAGE" || measure.lines.every((line) => line.frameworkId !== undefined)));

/** A line's identity in the pool: the Framework's id for compliance (the name is only for display), else the label. */
const lineKey = (line: { label: string; frameworkId?: string }) => line.frameworkId ?? line.label;

/**
 * Pools one measure over distinct Systems. For each figure and each System, the report with the latest reporting date (the unit name
 * breaks a tie) that covers the System decides: its contribution, or nothing (zero) when the System added nothing to that figure then.
 */
function poolBySystem(reports: FrozenReport[], key: LeadershipMeasureKey): AreaTotalLine[] {
  const ordered = [...reports].sort((a, b) => b.reportingDate.localeCompare(a.reportingDate) || a.unitName.localeCompare(b.unitName));
  const labels = new Map<string, string>();
  for (const report of ordered) for (const line of report.measures.find((measure) => measure.key === key)?.lines ?? []) if (!labels.has(lineKey(line))) labels.set(lineKey(line), line.label);
  const perLine = new Map<string, Map<string, SystemContribution>>([...labels.keys()].map((id) => [id, new Map()]));
  for (const [id, decided] of perLine) {
    for (const report of ordered) {
      const measure = report.measures.find((candidate) => candidate.key === key);
      const line = measure?.lines.find((candidate) => lineKey(candidate) === id);
      const byId = new Map((line?.contributions ?? []).map((contribution) => [contribution.systemId, contribution]));
      for (const systemId of measure?.systemIds ?? []) {
        if (decided.has(systemId)) continue;
        decided.set(systemId, byId.get(systemId) ?? { systemId, numerator: 0, denominator: 0 });
      }
    }
  }
  return [...perLine.entries()]
    .map(([id, systems]) => {
      let numerator = 0;
      let denominator = 0;
      for (const contribution of systems.values()) {
        numerator += contribution.numerator;
        denominator += contribution.denominator;
      }
      return { id, line: { label: labels.get(id)!, numerator, denominator, value: percent(numerator, denominator) } };
    })
    .sort((a, b) => a.line.label.localeCompare(b.line.label) || a.id.localeCompare(b.id))
    .map((entry) => entry.line);
}

/** The fallback: the units' own lines added up by label. */
function sumUnits(reports: FrozenReport[], key: LeadershipMeasureKey): AreaTotalLine[] {
  const perLabel = new Map<string, { numerator: number; denominator: number }>();
  for (const report of reports) {
    for (const line of report.measures.find((measure) => measure.key === key)?.lines ?? []) {
      const sum = perLabel.get(line.label) ?? { numerator: 0, denominator: 0 };
      sum.numerator += line.numerator;
      sum.denominator += line.denominator;
      perLabel.set(line.label, sum);
    }
  }
  return [...perLabel.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, sum]) => ({ label, ...sum, value: percent(sum.numerator, sum.denominator) }));
}

/** The area total from the approved reports' frozen measures; null when there is none. Exported for the tests. */
export function buildAreaTotal(reports: FrozenReport[]): AreaTotal | null {
  if (reports.length === 0) return null;
  const pooled = reports.every(hasContributions);
  const measures: AreaTotalMeasure[] = MEASURE_ORDER.map((key) => {
    const sample = reports.flatMap((report) => report.measures).find((measure) => measure.key === key);
    return { key, label: sample?.label ?? key, definition: sample?.definition ?? "", lines: pooled ? poolBySystem(reports, key) : sumUnits(reports, key) };
  });
  const systems = pooled ? new Set(reports.flatMap((report) => report.measures.flatMap((measure) => measure.systemIds ?? []))).size : null;
  return { approvedReports: reports.length, systems, mayCountSystemTwice: !pooled, measures };
}

/**
 * The view of one Business Area for one month (`YYYY-MM`). An Admin, or a Business Risk Owner assigned this area (directly: a unit's
 * owner who does not hold the area does not get it). A role that may not, or another area's owner, is `forbidden`; an unknown area is
 * `not-found`.
 */
export async function loadBusinessAreaReports(user: User, areaId: string, month: string): Promise<AreaResult> {
  if (user.role !== "ADMIN" && user.role !== "BUSINESS_RISK_OWNER") return { kind: "forbidden" };
  return prisma.$transaction(async (tx) => {
    const area = await tx.businessArea.findUnique({ where: { id: areaId }, select: { id: true, name: true, businessUnits: { select: { id: true, name: true }, orderBy: { name: "asc" } } } });
    if (!area) return { kind: "not-found" } as const;
    if (user.role === "BUSINESS_RISK_OWNER" && !(await getAssignedScope(user.id, tx)).businessAreaIds.includes(areaId)) return { kind: "forbidden" } as const;
    const rows = await tx.leadershipReport.findMany({
      where: { month: monthStart(month), businessUnitId: { in: area.businessUnits.map((unit) => unit.id) } },
      select: { id: true, businessUnitId: true, reportingDate: true, frozenAt: true, frozenBy: { select: { name: true } }, measures: { select: { key: true, frozen: true } } },
    });
    const byUnit = new Map(rows.map((row) => [row.businessUnitId, row]));
    const frozenReports: FrozenReport[] = [];
    const units: AreaUnitRow[] = area.businessUnits.map((unit) => {
      const row = byUnit.get(unit.id);
      if (!row) return { businessUnit: unit, report: null };
      const frozen = row.frozenAt !== null;
      if (frozen) {
        frozenReports.push({
          unitName: unit.name,
          reportingDate: row.reportingDate.toISOString().slice(0, 10),
          measures: MEASURE_ORDER.flatMap((key) => {
            const stored = row.measures.find((measure) => measure.key === key)?.frozen as FrozenMeasure | null | undefined;
            return stored ? [stored] : [];
          }),
        });
      }
      return {
        businessUnit: unit,
        report: { id: row.id, status: frozen ? "approved" : "draft", reportingDate: row.reportingDate.toISOString().slice(0, 10), frozenAt: row.frozenAt?.toISOString() ?? null, approvedByName: row.frozenBy?.name ?? null },
      };
    });
    return { kind: "ok", view: { area: { id: area.id, name: area.name }, month: monthKey(monthStart(month)), units, total: buildAreaTotal(frozenReports) } } as const;
  }, READ_SNAPSHOT);
}
