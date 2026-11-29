import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { utcDay } from "@/app/home/home-snapshots";
import { getSystemFrameworkRequirements } from "@/lib/requirement-status";
import { getBoundaryCompliance } from "@/lib/compliance-boundary-data";
import { COMPLIANCE_SNAPSHOT_DAILY_DAYS, readBoundaryComplianceTrends, readSystemComplianceTrends, recordComplianceSnapshots, thinComplianceSnapshots } from "@/lib/compliance-snapshots";
import { cleanupFixtureRequirements, createFixtureFramework, getBaseFramework, mapControlsToFramework } from "@/test/framework-fixtures";

/** The daily compliance snapshots (#466), against real Postgres. Fixtures only, removed in `afterAll`. */
const suffix = `${process.pid}-${Date.now()}`;
const N = (label: string) => `Test #466 ${label} ${suffix}`;

describe("compliance snapshots", { timeout: 90_000 }, () => {
  let ownerId: string;
  let facetId: string;
  let fw: string;
  let base: string;
  const controlIds: string[] = [];
  const systemIds: string[] = [];
  const boundaryIds: string[] = [];

  const makeSystem = async (label: string, data: { status: "DRAFT" | "APPROVED" | "REJECTED"; closed?: boolean; scoped?: boolean; fulfilled?: string[] }) => {
    const system = await prisma.system.create({
      data: {
        name: N(label),
        ownerId,
        status: data.status,
        evaluationClosedAt: data.closed ? new Date() : null,
        deploymentFacets: { connect: [{ id: facetId }] },
        ...(data.scoped === false ? {} : { frameworkScopes: { connect: [{ id: fw }] } }),
      },
    });
    systemIds.push(system.id);
    await prisma.controlAssessment.createMany({ data: (data.fulfilled ?? []).map((controlId) => ({ systemId: system.id, controlId, status: "FULFILLED" as const })) });
    return system.id;
  };
  const only = (ids: string[], boundaries: string[] = []) => ({ systemIds: ids, boundaryIds: boundaries });

  beforeAll(async () => {
    ownerId = (await prisma.user.create({ data: { email: `test-466-owner-${suffix}@example.com`, name: "Test #466 Owner", role: "SYSTEM_OWNER" } })).id;
    facetId = (await prisma.deploymentFacet.create({ data: { name: N("Facet") } })).id;
    fw = (await createFixtureFramework("466")).id;
    base = (await getBaseFramework()).id;
    for (const code of ["C1", "C2", "C3"]) {
      const control = await prisma.control.create({
        data: { code: `T466-${code}-${suffix}`, title: N(code), description: "d", category: "Test", applicability: "PER_SYSTEM", deploymentFacets: { connect: [{ id: facetId }] } },
      });
      controlIds.push(control.id);
      await mapControlsToFramework(fw, [control.id]);
    }
  }, 60_000);

  afterAll(async () => {
    // Snapshots go with their System, Boundary and Framework (onDelete Cascade).
    await prisma.complianceBoundary.deleteMany({ where: { id: { in: boundaryIds } } });
    await prisma.controlAssessment.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await cleanupFixtureRequirements();
    await prisma.control.deleteMany({ where: { id: { in: controlIds } } });
    await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
    await prisma.user.deleteMany({ where: { id: ownerId } });
  }, 60_000);

  it("records one row per System and Framework (and Boundary and Framework) however often it runs, and skips closed Systems", async () => {
    const open = await makeSystem("open", { status: "APPROVED", fulfilled: [controlIds[0], controlIds[1]] });
    const closed = await makeSystem("closed", { status: "REJECTED", closed: true });
    const unscoped = await makeSystem("unscoped", { status: "DRAFT", scoped: false });
    const boundary = (await prisma.complianceBoundary.create({ data: { name: N("boundary"), frameworks: { create: [{ frameworkId: fw }] }, systems: { create: [{ systemId: open }] } } })).id;
    boundaryIds.push(boundary);
    const now = new Date();

    const first = await recordComplianceSnapshots(now, only([open, closed, unscoped], [boundary]));
    const second = await recordComplianceSnapshots(now, only([open, closed, unscoped], [boundary]));
    expect(first.failed).toBe(false);
    expect(second).toMatchObject({ failed: false, systemRows: 0, boundaryRows: 0 });

    const rows = await prisma.complianceSnapshot.findMany({ where: { systemId: { in: [open, closed, unscoped] } } });
    // The open System: the Framework it declares and the base Framework it always has. The unscoped Draft: only the base. Closed: none.
    expect(rows.filter((row) => row.systemId === open).map((row) => row.frameworkId).sort()).toEqual([base, fw].sort());
    expect(rows.filter((row) => row.systemId === unscoped).map((row) => row.frameworkId)).toEqual([base]);
    expect(rows.filter((row) => row.systemId === closed)).toHaveLength(0);
    expect(rows.every((row) => row.day.getTime() === utcDay(now).getTime())).toBe(true);
    expect(await prisma.boundaryComplianceSnapshot.count({ where: { boundaryId: boundary } })).toBe(1);

    // The figures are what the System page shows: its Framework view's counts and Compliance Percentage.
    // Compared for the fixture Framework only: the base Framework's Requirements belong to every test file,
    // and others add and delete fixture base Requirements between the snapshot and the page read.
    const system = await prisma.system.findUniqueOrThrow({
      where: { id: open },
      select: { id: true, sensitivityLevel: true, integrityImpactLevel: true, availabilityImpactLevel: true, deploymentFacets: { select: { id: true } }, frameworkScopes: { select: { id: true } } },
    });
    const page = await getSystemFrameworkRequirements(system);
    const entry = page.find((e) => e.framework.id === fw);
    const row = rows.find((r) => r.systemId === open && r.frameworkId === fw);
    expect(entry).toBeDefined();
    expect(row).toBeDefined();
    expect({ met: row!.met, partiallyMet: row!.partiallyMet, notMet: row!.notMet, notApplicable: row!.notApplicable }).toEqual({
      met: entry!.counts.MET,
      partiallyMet: entry!.counts.PARTIALLY_MET,
      notMet: entry!.counts.NOT_MET,
      notApplicable: entry!.counts.NOT_APPLICABLE,
    });
    const fixtureRow = rows.find((r) => r.systemId === open && r.frameworkId === fw)!;
    expect(fixtureRow).toMatchObject({ met: 2, notMet: 1, percentage: 66.7 });

    // The Boundary's figures are the Boundary page's.
    const [pageFigures] = await getBoundaryCompliance(boundary, [fw]);
    const boundaryRow = await prisma.boundaryComplianceSnapshot.findFirstOrThrow({ where: { boundaryId: boundary } });
    expect({ met: boundaryRow.met, percentage: boundaryRow.percentage, applicable: boundaryRow.met + boundaryRow.partiallyMet + boundaryRow.notMet }).toEqual({
      met: pageFigures.met,
      percentage: pageFigures.percentage,
      applicable: pageFigures.applicable,
    });

    const trends = await readSystemComplianceTrends(open);
    expect(trends[fw]).toEqual([{ day: now.toISOString().slice(0, 10), percentage: 66.7, met: 2, applicable: 3 }]);
    expect((await readBoundaryComplianceTrends(boundary))[fw]).toHaveLength(1);
  });

  it("keeps a Boundary's not yet operating and closed members out of its figures, and records nothing for a retired Boundary", async () => {
    const draft = await makeSystem("boundary draft", { status: "DRAFT" });
    const retired = (await prisma.complianceBoundary.create({ data: { name: N("retired"), retiredAt: new Date(), frameworks: { create: [{ frameworkId: fw }] }, systems: { create: [{ systemId: draft }] } } })).id;
    const active = (await prisma.complianceBoundary.create({ data: { name: N("active draft only"), frameworks: { create: [{ frameworkId: fw }] }, systems: { create: [{ systemId: draft }] } } })).id;
    boundaryIds.push(retired, active);
    await recordComplianceSnapshots(new Date(), only([draft], [retired, active]));
    expect(await prisma.boundaryComplianceSnapshot.count({ where: { boundaryId: retired } })).toBe(0);
    // Only a Draft member: nothing counted, so nothing applicable and no percentage.
    expect(await prisma.boundaryComplianceSnapshot.findFirstOrThrow({ where: { boundaryId: active } })).toMatchObject({ met: 0, notMet: 0, partiallyMet: 0, percentage: null });
  });

  it("thins rows older than the daily window to one per month and leaves recent rows alone", async () => {
    const system = await makeSystem("thinning", { status: "APPROVED" });
    const boundary = (await prisma.complianceBoundary.create({ data: { name: N("thinning boundary"), frameworks: { create: [{ frameworkId: fw }] } } })).id;
    boundaryIds.push(boundary);
    const now = new Date("2026-11-28T03:00:00Z");
    const cutoff = new Date(utcDay(now).getTime() - COMPLIANCE_SNAPSHOT_DAILY_DAYS * 86_400_000).toISOString().slice(0, 10);
    expect(cutoff).toBe("2026-08-30");
    const days = ["2026-05-15", "2026-05-01", "2026-05-20", "2026-06-10", "2026-06-30", "2026-08-29", "2026-08-30", "2026-08-31", "2026-09-05", "2026-09-06", "2026-11-28"];
    const figures = { met: 1, partiallyMet: 0, notMet: 0, notApplicable: 0, percentage: 100 };
    await prisma.complianceSnapshot.createMany({ data: days.map((day) => ({ systemId: system, frameworkId: fw, day: new Date(day), ...figures })) });
    await prisma.boundaryComplianceSnapshot.createMany({ data: days.map((day) => ({ boundaryId: boundary, frameworkId: fw, day: new Date(day), ...figures })) });

    const deleted = await thinComplianceSnapshots(now);
    expect(deleted).toBeGreaterThanOrEqual(6); // 3 per table: 05-15, 05-20, 06-30
    const kept = (await prisma.complianceSnapshot.findMany({ where: { systemId: system }, orderBy: { day: "asc" } })).map((row) => row.day.toISOString().slice(0, 10));
    // May and June collapse to their earliest day; August's only old row stays; everything from the cutoff on is untouched.
    expect(kept).toEqual(["2026-05-01", "2026-06-10", "2026-08-29", "2026-08-30", "2026-08-31", "2026-09-05", "2026-09-06", "2026-11-28"]);
    expect((await prisma.boundaryComplianceSnapshot.findMany({ where: { boundaryId: boundary }, orderBy: { day: "asc" } })).map((row) => row.day.toISOString().slice(0, 10))).toEqual(kept);

    // Idempotent.
    expect(await thinComplianceSnapshots(now)).toBe(0);
  });

  it("removes a System's snapshots with the System", async () => {
    const system = await makeSystem("cascade", { status: "DRAFT" });
    await recordComplianceSnapshots(new Date(), only([system]));
    expect(await prisma.complianceSnapshot.count({ where: { systemId: system } })).toBeGreaterThan(0);
    await prisma.system.delete({ where: { id: system } });
    expect(await prisma.complianceSnapshot.count({ where: { systemId: system } })).toBe(0);
  });
});
