import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { loadRiskRegister } from "@/lib/risk-register";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";

/**
 * Who sees which Risks in the cross-System register (#322): the System rule (`visibleSystemsWhere`) plus
 * Organization Risks for the roles that may read them. Fixtures only (CI's database is migrated, not seeded);
 * the assertions look only at this file's Risks, since other rows may exist.
 */

describe("loadRiskRegister", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let otherOwner: string;
  const risk: Record<"own" | "others" | "organization" | "onboarded", string> = { own: "", others: "", organization: "", onboarded: "" };

  const idsFor = async (userId: string, role: UserRole) => {
    const { rows } = await loadRiskRegister({ id: userId, role });
    return Object.entries(risk)
      .filter(([, id]) => rows.some((row) => row.id === id))
      .map(([key]) => key)
      .sort();
  };

  beforeAll(async () => {
    s = await createCheckUpScenario("322r", { systemControls: 1, organizationControls: 1 });
    otherOwner = (await prisma.user.create({ data: { email: `test-322r-other-owner-${s.suffix}@example.com`, name: "Test 322r other owner", role: "SYSTEM_OWNER" } })).id;
    const others = await prisma.system.create({ data: { name: `Test 322r Others System ${s.suffix}`, ownerId: otherOwner, status: "DRAFT" } });
    const onboarded = await prisma.system.create({ data: { name: `Test 322r Onboarded System ${s.suffix}`, ownerId: otherOwner, status: "ONBOARDED" } });
    const base = { description: "d", severity: "HIGH" as const, likelihood: "LOW" as const };
    risk.own = (await prisma.risk.create({ data: { ...base, title: "Test 322r own", systemId: s.systemId, source: "AD_HOC" } })).id;
    risk.others = (await prisma.risk.create({ data: { ...base, title: "Test 322r others", systemId: others.id, source: "REQUIREMENT_NONCONFORMANCE", ownerId: s.roleUser.VIEWER } })).id;
    risk.onboarded = (await prisma.risk.create({ data: { ...base, title: "Test 322r onboarded", systemId: onboarded.id, source: "AD_HOC" } })).id;
    const orgCheckUp = s.find(s.organizationControls[0].code, true);
    risk.organization = (await prisma.risk.create({ data: { ...base, title: "Test 322r organization", systemId: null, checkUpId: orgCheckUp.id, source: "AUDIT_FINDING" } })).id;
  });

  afterAll(async () => {
    await s.cleanup();
  });

  it("shows a System Owner the Risks on their own Systems and on Onboarded ones, never another's Draft System or an Organization Risk", async () => {
    expect(await idsFor(s.systemOwner, "SYSTEM_OWNER")).toEqual(["onboarded", "own"]);
    expect(await idsFor(otherOwner, "SYSTEM_OWNER")).toEqual(["onboarded", "others"]);
  });

  it("shows a Viewer only the Risks on Onboarded Systems", async () => {
    expect(await idsFor(s.roleUser.VIEWER, "VIEWER")).toEqual(["onboarded"]);
  });

  it.each<UserRole>(["ADMIN", "RISK_OWNER", "INTERNAL_AUDITOR"])("shows a %s every Risk, the Organization Risk included", async (role) => {
    expect(await idsFor(s.roleUser[role], role)).toEqual(["onboarded", "organization", "others", "own"]);
  });

  it.each<UserRole>(["REVIEWER", "COMPLIANCE_MANAGER"])("shows a %s the Risks on every System but not the Organization Risk", async (role) => {
    expect(await idsFor(s.roleUser[role], role)).toEqual(["onboarded", "others", "own"]);
  });

  it("never shows an Organization Risk to a role that may not read them", async () => {
    for (const role of ALL_ROLES.filter((r) => !["ADMIN", "RISK_OWNER", "INTERNAL_AUDITOR"].includes(r))) {
      expect(await idsFor(s.roleUser[role], role), role).not.toContain("organization");
    }
  });

  it("returns each Risk with its source, System (null for an Organization Risk), owner and an ISO opened date", async () => {
    const { rows } = await loadRiskRegister({ id: s.roleUser.ADMIN, role: "ADMIN" });
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(risk.own)).toMatchObject({ source: "AD_HOC", system: { id: s.systemId, name: s.systemName }, owner: null, severity: "HIGH", likelihood: "LOW", status: "OPEN" });
    expect(byId.get(risk.others)).toMatchObject({ source: "REQUIREMENT_NONCONFORMANCE", owner: { id: s.roleUser.VIEWER } });
    expect(byId.get(risk.organization)).toMatchObject({ source: "AUDIT_FINDING", system: null });
    expect(byId.get(risk.own)!.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("returns each Risk's current rating, its breach (#635) and whether the reader may rate it (#636), and the rubric and appetite", async () => {
    const rubric = await prisma.riskRubric.findFirstOrThrow({ orderBy: { version: "desc" } });
    const rating = (riskId: string, residual: number | null, at: string) =>
      prisma.riskRating.create({
        data: {
          riskId,
          rubricId: rubric.id,
          inherentLikelihood: 5,
          inherentImpact: 5,
          residualLikelihood: residual,
          residualImpact: residual,
          treatment: residual === null ? null : "MITIGATE",
          treatmentDecidedOn: residual === null ? null : new Date("2026-12-01"),
          ratedAt: new Date(at),
        },
      });
    // Residual 5x5 = 25 is above any threshold (at most 24); a newer half-done rating doesn't replace the complete one.
    await rating(risk.own, 5, "2026-12-01T10:00:00Z");
    await rating(risk.own, null, "2026-12-02T10:00:00Z");
    await rating(risk.organization, 1, "2026-12-01T10:00:00Z");
    await rating(risk.others, null, "2026-12-01T10:00:00Z");

    const owner = await loadRiskRegister({ id: s.systemOwner, role: "SYSTEM_OWNER" });
    const own = owner.rows.find((row) => row.id === risk.own)!;
    expect(own.rating).toEqual({ state: "rated", inherent: { likelihood: 5, impact: 5 }, residual: { likelihood: 5, impact: 5 }, inProgress: true });
    expect(own.breach).toEqual({ score: 25, threshold: owner.threshold });
    expect(own.canRate).toBe(true);
    // A legacy Risk has no rating; a half-done one is not rated; neither can be in breach.
    expect(owner.rows.find((row) => row.id === risk.onboarded)).toMatchObject({ rating: { state: "legacy", inherent: null, residual: null }, breach: null, canRate: false });
    expect(owner.threshold).toBeGreaterThanOrEqual(1);
    expect(owner.rubric).toMatchObject({ version: rubric.version, likelihood: expect.any(Array), impact: expect.any(Array) });
    expect(owner.rubric!.likelihood).toHaveLength(5);

    const admin = await loadRiskRegister({ id: s.roleUser.ADMIN, role: "ADMIN" });
    expect(admin.rows.find((row) => row.id === risk.others)).toMatchObject({ rating: { state: "not-rated", inherent: null, residual: null, inProgress: true }, breach: null, canRate: true });
    expect(admin.rows.find((row) => row.id === risk.organization)).toMatchObject({ rating: { state: "rated" }, breach: null, canRate: true });
    // An Internal Auditor reads an Organization Risk but doesn't rate it.
    const auditor = await loadRiskRegister({ id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" });
    expect(auditor.rows.find((row) => row.id === risk.organization)!.canRate).toBe(false);
  });

  it("never reports a breach on a Risk that isn't Open", async () => {
    await prisma.risk.update({ where: { id: risk.own }, data: { status: "CLOSED" } });
    try {
      const { rows } = await loadRiskRegister({ id: s.roleUser.ADMIN, role: "ADMIN" });
      expect(rows.find((row) => row.id === risk.own)).toMatchObject({ status: "CLOSED", breach: null });
    } finally {
      await prisma.risk.update({ where: { id: risk.own }, data: { status: "OPEN" } });
    }
  });
});
