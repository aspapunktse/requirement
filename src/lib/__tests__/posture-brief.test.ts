// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { loadPostureBrief, summarizePosture } from "@/lib/posture-brief";
import { parsePeriod } from "@/lib/posture-brief-rules";

/**
 * The posture brief (#468) end to end against real Postgres. Fixtures only (`Test #468 ...`): one Control that went Fulfilled ->
 * In Progress -> Fulfilled in the period (with authors), one with no history, one with an Internal Audit finding in the period,
 * Evidence that expired mid-period, a Risk opened and one accepted in it.
 */
const suffix = `${process.pid}-${Date.now()}`;
const N = (label: string) => `Test #468 ${label} ${suffix}`;
const at = (s: string) => new Date(`${s}T10:00:00.000Z`);

describe("loadPostureBrief (#468)", { timeout: 90_000 }, () => {
  const ids = { admin: "", ann: "", bo: "", facet: "", system: "", other: "", audit: "", unseen: "" };
  const controlIds: string[] = [];
  const codes = { a: `T468A-${suffix}`, b: `T468B-${suffix}`, c: `T468C-${suffix}`, d: `T468D-${suffix}` };
  const period = () => {
    const r = parsePeriod("2026-11-01", "2026-11-30", new Date("2026-12-15T00:00:00Z"));
    if (!r.ok) throw new Error(r.error);
    return r.period;
  };

  beforeAll(async () => {
    ids.admin = (await prisma.user.create({ data: { email: `test-468-admin-${suffix}@example.com`, name: N("admin"), role: "INTERNAL_AUDITOR" } })).id;
    ids.ann = (await prisma.user.create({ data: { email: `test-468-ann-${suffix}@example.com`, name: N("Ann"), role: "SYSTEM_OWNER" } })).id;
    ids.bo = (await prisma.user.create({ data: { email: `test-468-bo-${suffix}@example.com`, name: N("Bo"), role: "SYSTEM_OWNER" } })).id;
    ids.facet = (await prisma.deploymentFacet.create({ data: { name: N("Facet") } })).id;
    for (const [code, validity] of [[codes.a, 6], [codes.b, null], [codes.c, null], [codes.d, null]] as const) {
      const c = await prisma.control.create({
        data: { code, title: N(code), description: "D", category: "Test", applicability: "PER_SYSTEM", evidenceValidityMonths: validity, deploymentFacets: { connect: [{ id: ids.facet }] } },
      });
      controlIds.push(c.id);
    }
    await mapControlsToBase(controlIds);
    ids.system = (await prisma.system.create({ data: { name: N("System"), ownerId: ids.ann, status: "DRAFT", deploymentFacets: { connect: [{ id: ids.facet }] } } })).id;
    const [a, b, c] = await Promise.all(controlIds.slice(0, 3).map((controlId) => prisma.controlAssessment.create({ data: { systemId: ids.system, controlId, status: "FULFILLED", selfAssessmentAnswer: "YES" } })));

    const row = (assessmentId: string, controlId: string, from: string | null, to: string, when: string, actorId: string | null) =>
      prisma.statusChange.create({ data: { systemId: ids.system, subjectType: "CONTROL_ASSESSMENT", subjectId: assessmentId, controlId, fromStatus: from, toStatus: to, actorId, changedAt: at(when) } });
    // A: Fulfilled before the period, In Progress on 10 Nov, Fulfilled again on 20 Nov.
    await row(a.id, a.controlId, null, "FULFILLED", "2026-09-01", ids.ann);
    await row(a.id, a.controlId, "FULFILLED", "IN_PROGRESS", "2026-11-10", ids.bo);
    await row(a.id, a.controlId, "IN_PROGRESS", "FULFILLED", "2026-11-20", ids.ann);
    // B: Fulfilled before and unchanged. C: no history at all.
    await row(b.id, b.controlId, null, "FULFILLED", "2026-09-01", ids.ann);
    void c;
    // D: its Assessment was removed when it stopped applying (no row for the removal): Fulfilled in September, nothing after.
    await prisma.statusChange.create({ data: { systemId: ids.system, subjectType: "CONTROL_ASSESSMENT", subjectId: `gone-${suffix}`, controlId: controlIds[3], fromStatus: null, toStatus: "FULFILLED", actorId: ids.ann, changedAt: at("2026-09-01") } });

    // Evidence on A: 6 months from 1 Mar expires 1 Sep (before the period), then a fresh one from 12 Nov (gap 1-12 Nov = 11 days).
    await prisma.evidenceItem.create({ data: { controlAssessmentId: a.id, kind: "LINK", url: "https://example.com/old", title: "Old", collectedAt: at("2026-03-01") } });
    await prisma.evidenceItem.create({ data: { controlAssessmentId: a.id, kind: "LINK", url: "https://example.com/new", title: "New", collectedAt: at("2026-11-12"), expiresAt: null } });
    await prisma.evidenceItem.create({ data: { controlAssessmentId: b.id, kind: "LINK", url: "https://example.com/b", title: "B", collectedAt: at("2026-10-01") } });

    // An Internal Audit finding on B in the period.
    ids.audit = (await prisma.internalAudit.create({ data: { title: N("Audit"), dueDate: at("2026-11-30"), createdById: ids.admin, status: "LAUNCHED", launchedAt: at("2026-11-05"), launchedById: ids.admin } })).id;
    await prisma.internalAuditControl.create({ data: { internalAuditId: ids.audit, controlId: b.controlId } });
    const checkUp = await prisma.checkUp.create({ data: { internalAuditId: ids.audit, controlId: b.controlId, systemId: ids.system } });
    await prisma.checkUpEvaluation.create({ data: { checkUpId: checkUp.id, outcome: "CONFORMING", evaluatedById: ids.admin, evaluatedAt: at("2026-11-15") } });

    // Risks: one opened in the period, one older accepted in it.
    const opened = await prisma.risk.create({ data: { systemId: ids.system, title: N("Opened"), description: "D", severity: "HIGH", likelihood: "HIGH", createdAt: at("2026-11-08") } });
    const old = await prisma.risk.create({ data: { systemId: ids.system, title: N("Old"), description: "D", severity: "LOW", likelihood: "LOW", status: "ACCEPTED", createdAt: at("2026-08-01") } });
    await prisma.statusChange.create({ data: { systemId: ids.system, subjectType: "RISK", subjectId: opened.id, fromStatus: null, toStatus: "OPEN", changedAt: at("2026-11-08") } });
    await prisma.statusChange.create({ data: { systemId: ids.system, subjectType: "RISK", subjectId: old.id, fromStatus: "OPEN", toStatus: "ACCEPTED", actorId: ids.bo, changedAt: at("2026-11-18") } });

    // Another System's history must not leak in.
    ids.other = (await prisma.system.create({ data: { name: N("Other"), ownerId: ids.ann, status: "DRAFT" } })).id;
    await prisma.statusChange.create({ data: { systemId: ids.other, subjectType: "CONTROL_ASSESSMENT", subjectId: "x", controlId: a.controlId, fromStatus: null, toStatus: "NOT_STARTED", changedAt: at("2026-11-02") } });
  }, 60_000);

  afterAll(async () => {
    const systems = [ids.system, ids.other].filter(Boolean);
    await prisma.checkUpEvaluation.deleteMany({ where: { checkUp: { internalAuditId: ids.audit } } });
    await prisma.checkUp.deleteMany({ where: { internalAuditId: ids.audit } });
    await prisma.internalAudit.deleteMany({ where: { id: ids.audit } });
    await prisma.risk.deleteMany({ where: { systemId: { in: systems } } });
    await cleanupFixtureRequirements();
    await prisma.statusChange.deleteMany({ where: { systemId: { in: systems } } });
    await prisma.system.deleteMany({ where: { id: { in: systems } } });
    await prisma.control.deleteMany({ where: { id: { in: controlIds } } });
    await prisma.deploymentFacet.deleteMany({ where: { id: ids.facet } });
    await prisma.user.deleteMany({ where: { id: { in: [ids.admin, ids.ann, ids.bo] } } });
  }, 60_000);

  it("reports Fulfilled -> In Progress -> Fulfilled as not continuous, with both changes and their authors", async () => {
    const brief = await loadPostureBrief({ id: ids.system, name: "S" }, period());
    const a = brief.controls.find((c) => c.code === codes.a)!;
    expect(a.timeline).toMatchObject({ kind: "known", continuous: false, startStatus: "FULFILLED", endStatus: "FULFILLED", fulfilledDays: 20 });
    expect(a.timeline.kind === "known" && a.timeline.changes.map((c) => [c.from, c.to, c.by])).toEqual([
      ["FULFILLED", "IN_PROGRESS", N("Bo")],
      ["IN_PROGRESS", "FULFILLED", N("Ann")],
    ]);
    expect(a.evidence.coverage).toMatchObject({ state: "partial", uncoveredDays: 11 });
  });

  it("says history is not recorded instead of assuming a status, and counts a Control Fulfilled throughout", async () => {
    const brief = await loadPostureBrief({ id: ids.system, name: "S" }, period());
    expect(brief.controls.find((c) => c.code === codes.c)!.timeline).toEqual({ kind: "unknown" });
    expect(brief.controls.find((c) => c.code === codes.b)!.timeline).toMatchObject({ continuous: true });
    expect(summarizePosture(brief.controls)).toMatchObject({ total: 4, continuous: 1, changedOrNot: 1, unknown: 2, verified: 1, staleEvidence: 1 });
  });

  it("shows the audit finding as verification and the self-assessment apart from it", async () => {
    const brief = await loadPostureBrief({ id: ids.system, name: "S" }, period());
    const b = brief.controls.find((c) => c.code === codes.b)!;
    expect(b.findings).toMatchObject([{ outcome: "CONFORMING", auditTitle: N("Audit"), evaluatedBy: N("admin") }]);
    const c = brief.controls.find((x) => x.code === codes.c)!;
    expect(c.findings).toEqual([]);
    expect(c.selfAssessment).toMatchObject({ answer: "YES" });
  });

  it("keeps a Control whose Assessment was removed, with no current status, and does not carry its old status into the gap", async () => {
    const brief = await loadPostureBrief({ id: ids.system, name: "S" }, period());
    const d = brief.controls.find((c) => c.code === codes.d)!;
    expect(d.currentStatus).toBeNull();
    expect(d.timeline).toMatchObject({ kind: "known", continuous: false, startStatus: "UNKNOWN", fulfilledDays: 0, unknownDays: 30 });
    expect(d.evidence.items).toEqual([]);
  });

  it("lists the Risk opened and the Risk accepted in the period, only this System's history, and no finding outside the period", async () => {
    const brief = await loadPostureBrief({ id: ids.system, name: "S" }, period());
    expect(brief.risks.map((r) => r.title)).toEqual([N("Opened"), N("Old")]);
    expect(brief.risks[0].changes).toEqual([]);
    expect(brief.risks[1]).toMatchObject({ openedAt: null, changes: [{ from: "OPEN", to: "ACCEPTED", by: N("Bo") }] });
    const r = parsePeriod("2026-10-01", "2026-10-31", new Date("2026-12-15T00:00:00Z"));
    if (!r.ok) throw new Error(r.error);
    const october = await loadPostureBrief({ id: ids.system, name: "S" }, r.period);
    expect(october.controls.every((c) => c.findings.length === 0)).toBe(true);
    expect(october.risks).toEqual([]);
    const a = october.controls.find((c) => c.code === codes.a)!;
    expect(a.timeline).toMatchObject({ continuous: true });
  });
});
