import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { utcDay } from "@/app/home/home-snapshots";
import { COMPLIANCE_SYSTEM_SELECT } from "@/lib/compliance";
import { withEffectiveScope } from "@/lib/effective-framework-scope";
import { COUNTED_STATUSES } from "@/lib/compliance-boundary";
import {
  addDerivedStatusCounts,
  compliancePercentage,
  countRowStatuses,
  deriveStatusesFromData,
  emptyDerivedStatusCounts,
  isFrameworkInEffectiveScope,
  readFrameworkDerivationDataWhere,
  type DerivedStatusCounts,
} from "@/lib/requirement-status";

/**
 * The daily compliance snapshots (#466, OSCAL roadmap #462): per System and Framework, and per Compliance Boundary and Framework,
 * the derived Requirement status counts and the Compliance Percentage of that (UTC) day. Recorded by the same Vercel cron as the
 * stat snapshots (`/api/cron/stat-snapshots`), read back as a trend on the System page and the Boundary page.
 *
 * Product-owner decisions, each in one place so it can flip:
 * - Retention: daily rows for `COMPLIANCE_SNAPSHOT_DAILY_DAYS` days, then thinned to one per month (the earliest kept day of the
 *   month, normally the 1st), in the same run.
 * - A Boundary has its own series, pooled over its counted Systems exactly as the Boundary page shows it. Retired Boundaries are
 *   not recorded (the page shows no figures for them).
 * - Closed Systems (Rejected or Not selected, `evaluationClosedAt` set) are skipped. A Framework is recorded for a System only
 *   while it is Published and in the System's effective scope, the rule the System page's Framework view uses.
 * - A second run on one day keeps the first values (`skipDuplicates`), as the stat snapshots do.
 *
 * Everything is read in one RepeatableRead transaction and in bulk: per Framework the derivation's few queries for all Systems,
 * never a query per System. Recording and thinning fail independently, and neither stops the User stat snapshots.
 */
export const COMPLIANCE_SNAPSHOT_DAILY_DAYS = 90;

const CHUNK = 1000;

export type ComplianceSnapshotRow = {
  frameworkId: string;
  met: number;
  partiallyMet: number;
  notMet: number;
  notApplicable: number;
  percentage: number | null;
};
type SystemRow = ComplianceSnapshotRow & { systemId: string };
type BoundaryRow = ComplianceSnapshotRow & { boundaryId: string };

export type ComplianceSnapshotRun = {
  day: string;
  systemRows: number;
  boundaryRows: number;
  thinned: number;
  /** True when recording or thinning threw (logged). The other half still ran. */
  failed: boolean;
};

function figures(frameworkId: string, counts: DerivedStatusCounts): ComplianceSnapshotRow {
  return {
    frameworkId,
    met: counts.MET,
    partiallyMet: counts.PARTIALLY_MET,
    notMet: counts.NOT_MET,
    notApplicable: counts.NOT_APPLICABLE,
    percentage: compliancePercentage(counts),
  };
}

/** The figures of every open System and every active Boundary for today, read through one snapshot (`db`). */
export async function computeComplianceSnapshotRows(db: Prisma.TransactionClient): Promise<{ systems: SystemRow[]; boundaries: BoundaryRow[] }> {
  const systems = (
    await db.system.findMany({
      where: { evaluationClosedAt: null },
      select: { ...COMPLIANCE_SYSTEM_SELECT, status: true },
      orderBy: { createdAt: "asc" },
    })
  ).map(withEffectiveScope);
  const counted = new Set(systems.filter((system) => (COUNTED_STATUSES as readonly string[]).includes(system.status)).map((system) => system.id));
  const boundaries = await db.complianceBoundary.findMany({
    where: { retiredAt: null },
    select: { id: true, frameworks: { select: { frameworkId: true } }, systems: { select: { systemId: true } } },
  });
  const frameworks = await db.framework.findMany({ where: { status: "PUBLISHED" }, select: { id: true } });

  const systemRows: SystemRow[] = [];
  const boundaryRows: BoundaryRow[] = [];
  // Sequential: a transaction has one connection.
  for (const { id: frameworkId } of frameworks) {
    const data = await readFrameworkDerivationDataWhere({ id: frameworkId }, db);
    if (!data) continue;
    const inScope = systems.filter((system) => isFrameworkInEffectiveScope(data.framework, system.frameworkScopes));
    const { bySystem } = await deriveStatusesFromData(data, inScope, db);
    const countsBySystem = new Map<string, DerivedStatusCounts>();
    for (const system of inScope) {
      const counts = countRowStatuses(bySystem.get(system.id) ?? []);
      countsBySystem.set(system.id, counts);
      systemRows.push({ systemId: system.id, ...figures(frameworkId, counts) });
    }
    for (const boundary of boundaries) {
      if (!boundary.frameworks.some((entry) => entry.frameworkId === frameworkId)) continue;
      // The pooled figure of the counted members that have the Framework in scope: total Met / total applicable.
      let pooled = emptyDerivedStatusCounts();
      for (const { systemId } of boundary.systems) {
        const counts = counted.has(systemId) ? countsBySystem.get(systemId) : undefined;
        if (counts) pooled = addDerivedStatusCounts(pooled, counts);
      }
      boundaryRows.push({ boundaryId: boundary.id, ...figures(frameworkId, pooled) });
    }
  }
  return { systems: systemRows, boundaries: boundaryRows };
}

/**
 * Thins snapshots older than `COMPLIANCE_SNAPSHOT_DAILY_DAYS` to one row per System (or Boundary), Framework and month: the
 * earliest remaining day of that month. Rows inside the daily window are never touched. Returns the number of rows deleted.
 */
export async function thinComplianceSnapshots(now = new Date(), db: Pick<typeof prisma, "$executeRaw"> = prisma): Promise<number> {
  const cutoff = new Date(utcDay(now).getTime() - COMPLIANCE_SNAPSHOT_DAILY_DAYS * 86_400_000).toISOString().slice(0, 10);
  const fromSystems = await db.$executeRaw(Prisma.sql`
    DELETE FROM "ComplianceSnapshot" AS c
    WHERE c."day" < ${cutoff}::date
      AND EXISTS (
        SELECT 1 FROM "ComplianceSnapshot" AS o
        WHERE o."systemId" = c."systemId" AND o."frameworkId" = c."frameworkId"
          AND date_trunc('month', o."day") = date_trunc('month', c."day") AND o."day" < c."day"
      )`);
  const fromBoundaries = await db.$executeRaw(Prisma.sql`
    DELETE FROM "BoundaryComplianceSnapshot" AS c
    WHERE c."day" < ${cutoff}::date
      AND EXISTS (
        SELECT 1 FROM "BoundaryComplianceSnapshot" AS o
        WHERE o."boundaryId" = c."boundaryId" AND o."frameworkId" = c."frameworkId"
          AND date_trunc('month', o."day") = date_trunc('month', c."day") AND o."day" < c."day"
      )`);
  return fromSystems + fromBoundaries;
}

/**
 * Records today's (UTC) compliance snapshots, then thins the old ones. Recording twice on one day inserts nothing the second
 * time. The figures are read for every System in one pass; `only` limits what is written to those Systems and Boundaries (tests,
 * so a fixture deleted by another test file meanwhile cannot fail the insert).
 */
export async function recordComplianceSnapshots(now = new Date(), only?: { systemIds: string[]; boundaryIds: string[] }): Promise<ComplianceSnapshotRun> {
  const day = utcDay(now);
  const run: ComplianceSnapshotRun = { day: day.toISOString().slice(0, 10), systemRows: 0, boundaryRows: 0, thinned: 0, failed: false };
  try {
    const computed = await prisma.$transaction((tx) => computeComplianceSnapshotRows(tx), {
      isolationLevel: "RepeatableRead",
      timeout: 45_000,
      maxWait: 10_000,
    });
    const systems = only ? computed.systems.filter((row) => only.systemIds.includes(row.systemId)) : computed.systems;
    const boundaries = only ? computed.boundaries.filter((row) => only.boundaryIds.includes(row.boundaryId)) : computed.boundaries;
    for (let i = 0; i < systems.length; i += CHUNK) {
      const result = await prisma.complianceSnapshot.createMany({ data: systems.slice(i, i + CHUNK).map((row) => ({ ...row, day })), skipDuplicates: true });
      run.systemRows += result.count;
    }
    for (let i = 0; i < boundaries.length; i += CHUNK) {
      const result = await prisma.boundaryComplianceSnapshot.createMany({ data: boundaries.slice(i, i + CHUNK).map((row) => ({ ...row, day })), skipDuplicates: true });
      run.boundaryRows += result.count;
    }
  } catch (error) {
    run.failed = true;
    console.error("compliance snapshots failed", error);
  }
  // Thinning is its own step: a failure above must not leave the table to grow, nor the other way round.
  try {
    run.thinned = await thinComplianceSnapshots(now);
  } catch (error) {
    run.failed = true;
    console.error("compliance snapshot thinning failed", error);
  }
  return run;
}

/** One recorded point of a trend: oldest first, one per recorded day. */
export type ComplianceTrendPoint = { day: string; percentage: number | null; met: number; applicable: number };

type TrendRow = { frameworkId: string; day: Date; percentage: number | null; met: number; partiallyMet: number; notMet: number };

const TREND_SELECT = { frameworkId: true, day: true, percentage: true, met: true, partiallyMet: true, notMet: true } as const;

function group(rows: TrendRow[]) {
  const byFramework: Record<string, ComplianceTrendPoint[]> = {};
  for (const row of rows) {
    (byFramework[row.frameworkId] ??= []).push({
      day: row.day.toISOString().slice(0, 10),
      percentage: row.percentage,
      met: row.met,
      applicable: row.met + row.partiallyMet + row.notMet,
    });
  }
  return byFramework;
}

type TrendDb = Pick<Prisma.TransactionClient, "complianceSnapshot" | "boundaryComplianceSnapshot">;

/** One System's recorded series per Framework id (one query). */
export async function readSystemComplianceTrends(systemId: string, db: TrendDb = prisma) {
  return group(await db.complianceSnapshot.findMany({ where: { systemId }, select: TREND_SELECT, orderBy: { day: "asc" } }));
}

/** One Boundary's recorded series per Framework id (one query). */
export async function readBoundaryComplianceTrends(boundaryId: string, db: TrendDb = prisma) {
  return group(await db.boundaryComplianceSnapshot.findMany({ where: { boundaryId }, select: TREND_SELECT, orderBy: { day: "asc" } }));
}
