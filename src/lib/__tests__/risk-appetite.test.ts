import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RiskStatus, RiskTreatment, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { roleView } from "@/app/home/role-view";
import { PATCH } from "@/app/api/settings/route";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { getRiskOwnerTasks } from "../risk-owner-tasks";
import { isAboveAppetite, readRiskAppetiteThreshold, RISK_APPETITE_KEY } from "../risk-appetite";
import { loadRatingPanel } from "../risk-ratings";

/**
 * Risk appetite and appetite breach (#635). Fixtures only; a fresh User per case owns exactly the Risks the case creates. The threshold is
 * one global App Setting, so every case sets it and `afterAll` deletes the row and these users' Change Events.
 */
const SUFFIX = `${process.pid}-${Date.now()}`;

describe("Risk appetite (#635)", { timeout: 60_000 }, () => {
  const userIds: string[] = [];
  const systemIds: string[] = [];
  let counter = 0;
  let sysOwnerId: string;
  let adminId: string;
  let systemId: string;
  let outsideSystemId: string;
  const unitIds: string[] = [];
  let rubricId: string;
  let scenario: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let orgRiskIds: string[];

  async function makeUser(role: UserRole, extra: object = {}) {
    const user = await prisma.user.create({ data: { email: `test-appetite-${role}-${++counter}-${SUFFIX}@example.com`, name: `Test Appetite ${role} ${counter}`, role, ...extra } });
    userIds.push(user.id);
    return user;
  }
  const makeRisk = (sysId: string | null, ownerId: string | null, status: RiskStatus = "OPEN") =>
    prisma.risk.create({
      data: { systemId: sysId, ownerId, status, severity: "LOW", likelihood: "LOW", title: `Test Appetite Risk ${++counter} ${SUFFIX}`, description: "d" },
    });
  let clock = Date.parse("2026-12-01T00:00:00Z");
  /** A rating of residual l×i; `treatment: null` makes it half-done. Each is stamped a minute after the last, so order is explicit. */
  const rate = (riskId: string, l: number, i: number, treatment: RiskTreatment | null = "MITIGATE") =>
    prisma.riskRating.create({
      data: {
        riskId,
        rubricId,
        inherentLikelihood: 5,
        inherentImpact: 5,
        residualLikelihood: l,
        residualImpact: i,
        treatment,
        treatmentDecidedOn: treatment ? new Date("2026-12-01") : null,
        ratedAt: new Date((clock += 60_000)),
      },
    });
  const setThreshold = async (value: number) => {
    const response = await PATCH(
      new NextRequest("http://localhost/api/settings", { method: "PATCH", body: JSON.stringify({ key: RISK_APPETITE_KEY, value }), headers: { cookie: `${ACTING_USER_COOKIE}=${adminId}` } }),
    );
    expect(response.status).toBe(200);
  };
  const breachRows = async (user: { id: string; role: UserRole }) => (await getRiskOwnerTasks(user)).filter((row) => row.status === "Above appetite");
  const broRows = async (user: { id: string; name: string }) => (await roleView({ ...user, role: "BUSINESS_RISK_OWNER" })).tasks!.filter((row) => row.status === "Above appetite");

  beforeAll(async () => {
    rubricId = (await prisma.riskRubric.findFirstOrThrow({ orderBy: { version: "desc" } })).id;
    adminId = (await makeUser("ADMIN")).id;
    sysOwnerId = (await makeUser("SYSTEM_OWNER")).id;
    systemId = (await prisma.system.create({ data: { name: `Test Appetite In ${SUFFIX}`, ownerId: sysOwnerId, status: "ONBOARDED" } })).id;
    outsideSystemId = (await prisma.system.create({ data: { name: `Test Appetite Out ${SUFFIX}`, ownerId: sysOwnerId, status: "ONBOARDED" } })).id;
    systemIds.push(systemId, outsideSystemId);
    // The database refuses a Risk with neither a System nor a Check-up, so Organization Risks come from real Organization-level Nonconformities.
    scenario = await createCheckUpScenario("635", { systemControls: 0, organizationControls: 3 });
    const auditor = { id: scenario.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" as UserRole };
    orgRiskIds = [];
    for (const control of scenario.organizationControls) {
      const checkUp = scenario.find(control.code, true);
      await scenario.answer(checkUp.id, scenario.controlOwner);
      await evaluateCheckUp(checkUp.id, auditor, { outcome: "NONCONFORMITY", comment: "Organization gap" });
      orgRiskIds.push((await prisma.risk.findUniqueOrThrow({ where: { checkUpId: checkUp.id } })).id);
    }
    await setThreshold(12);
  });

  afterAll(async () => {
    await prisma.appSetting.deleteMany({ where: { key: RISK_APPETITE_KEY } });
    await prisma.changeEvent.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.risk.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.riskRating.deleteMany({ where: { riskId: { in: orgRiskIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await scenario.cleanup();
    await prisma.businessUnit.deleteMany({ where: { id: { in: unitIds } } });
  });

  it("is strictly above: a score equal to the threshold is within appetite", async () => {
    expect(isAboveAppetite(13, 12)).toBe(true);
    expect(isAboveAppetite(12, 12)).toBe(false);
    expect(isAboveAppetite(null, 12)).toBe(false);
    const owner = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await rate(risk.id, 3, 4); // 12
    expect(await breachRows(owner)).toEqual([]);
    await rate(risk.id, 4, 4); // 16
    expect(await breachRows(owner)).toHaveLength(1);
  });

  it("flags the owner's Open Risk above the threshold, with the same id and link as the generic row", async () => {
    const owner = await makeUser("VIEWER");
    const other = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await makeRisk(systemId, other.id).then((r) => rate(r.id, 5, 5));
    await rate(risk.id, 5, 4); // 20
    const rows = await breachRows(owner);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: risk.id, tone: "danger", href: `/systems/${systemId}#risk-${risk.id}` });
    expect(rows[0].subtitle).toContain("above risk appetite (residual 20, appetite 12)");
    // The Risk owner's own row is the one /home shows, once.
    const view = await roleView({ id: owner.id, name: owner.name, role: "VIEWER" });
    expect(view.tasks!.filter((row) => row.id === risk.id)).toHaveLength(1);
    expect(view.tasks!.find((row) => row.id === risk.id)!.status).toBe("Above appetite");
    // The Risk's severity is Low, yet a breach is the owner's move, not "Coming up".
    expect(view.tasks!.find((row) => row.id === risk.id)!.lane).toBe("you");
  });

  it("gives no breach row for a Risk within appetite, with no rating or only a legacy assessment", async () => {
    const owner = await makeUser("VIEWER");
    await makeRisk(systemId, owner.id).then((r) => rate(r.id, 2, 2));
    const legacy = await makeRisk(systemId, owner.id);
    await prisma.risk.update({ where: { id: legacy.id }, data: { severity: "HIGH", likelihood: "HIGH" } });
    expect(await breachRows(owner)).toEqual([]);
    expect(await getRiskOwnerTasks(owner)).toHaveLength(2);
  });

  it("clears on a re-rating to or below the threshold, and comes back above it", async () => {
    const owner = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await rate(risk.id, 5, 5);
    expect(await breachRows(owner)).toHaveLength(1);
    await rate(risk.id, 3, 4); // 12: at the threshold
    expect(await breachRows(owner)).toEqual([]);
    await rate(risk.id, 4, 4);
    expect(await breachRows(owner)).toHaveLength(1);
  });

  it("clears on a threshold change, and an Admin's change is the setting's own history", async () => {
    const owner = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await rate(risk.id, 4, 4); // 16
    try {
      expect(await breachRows(owner)).toHaveLength(1);
      await setThreshold(16);
      expect(await readRiskAppetiteThreshold()).toBe(16);
      expect(await breachRows(owner)).toEqual([]);
      await setThreshold(15);
      expect(await breachRows(owner)).toHaveLength(1);
      const events = await prisma.changeEvent.findMany({ where: { action: "APP_SETTING_CHANGED", actorId: adminId }, orderBy: { createdAt: "asc" } });
      expect(events.some((event) => event.detail?.includes("Risk appetite") && event.detail.includes("from 16 to 15"))).toBe(true);
    } finally {
      await setThreshold(12);
    }
  });

  it("clears when the Risk is no longer Open", async () => {
    const owner = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await rate(risk.id, 5, 5);
    expect(await breachRows(owner)).toHaveLength(1);
    await prisma.risk.update({ where: { id: risk.id }, data: { status: "CLOSED" } });
    expect(await getRiskOwnerTasks(owner)).toEqual([]);
  });

  it("is not cleared by an Accept treatment decision", async () => {
    const owner = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await rate(risk.id, 5, 5, "ACCEPT");
    expect(await breachRows(owner)).toHaveLength(1);
  });

  it("reads the latest complete rating: a newer half-done one changes nothing", async () => {
    const owner = await makeUser("VIEWER");
    const risk = await makeRisk(systemId, owner.id);
    await rate(risk.id, 5, 5);
    await rate(risk.id, 1, 1, null); // newer, half-done and low
    expect(await breachRows(owner)).toHaveLength(1);
    const low = await makeRisk(systemId, owner.id);
    await rate(low.id, 2, 2);
    await rate(low.id, 5, 5, null); // newer, half-done and high
    expect(await breachRows(owner)).toHaveLength(1);
    const panel = await loadRatingPanel(prisma, low.id, null);
    expect(panel.appetite).toEqual({ threshold: 12, breach: null });
    const highPanel = await loadRatingPanel(prisma, risk.id, null);
    expect(highPanel.appetite.breach).toEqual({ score: 25, threshold: 12 });
  });

  it("gives an Organization Risk's owner a breach row, only when it is above appetite and the role may read it", async () => {
    const riskOwner = await makeUser("RISK_OWNER");
    const viewer = await makeUser("VIEWER");
    const [above, within, hidden] = orgRiskIds;
    await prisma.risk.update({ where: { id: above }, data: { ownerId: riskOwner.id } });
    await prisma.risk.update({ where: { id: within }, data: { ownerId: riskOwner.id } });
    await prisma.risk.update({ where: { id: hidden }, data: { ownerId: viewer.id } });
    await rate(above, 5, 5);
    await rate(within, 1, 1);
    await rate(hidden, 5, 5);
    const rows = await getRiskOwnerTasks(riskOwner);
    expect(rows.map((row) => row.id)).toEqual([above]);
    expect(rows[0]).toMatchObject({ status: "Above appetite", href: "/risks/organization" });
    expect(await getRiskOwnerTasks(viewer)).toEqual([]);
  });

  it("gives a Business Risk Owner breach rows for the Systems in the portfolio only, and never an Organization Risk", async () => {
    // Its own Business Unit and System, so the Risks of the other cases don't show in this portfolio.
    const unit = await prisma.businessUnit.create({ data: { name: `Test Appetite Portfolio ${SUFFIX}` } });
    unitIds.push(unit.id);
    const systemId = (await prisma.system.create({ data: { name: `Test Appetite Portfolio System ${SUFFIX}`, ownerId: sysOwnerId, status: "ONBOARDED", businessUnits: { connect: { id: unit.id } } } })).id;
    systemIds.push(systemId);
    const inside = await makeUser("BUSINESS_RISK_OWNER", { businessUnitScopes: { connect: [{ id: unit.id }] } });
    const elsewhere = await makeUser("BUSINESS_RISK_OWNER");
    const owner = await makeUser("VIEWER");
    const insideRisk = await makeRisk(systemId, owner.id);
    const withinRisk = await makeRisk(systemId, owner.id);
    const outsideRisk = await makeRisk(outsideSystemId, owner.id);
    const orgRisk = { id: orgRiskIds[0] };
    await prisma.risk.update({ where: { id: orgRisk.id }, data: { ownerId: owner.id } });
    await rate(orgRisk.id, 5, 5);
    for (const risk of [insideRisk, outsideRisk]) await rate(risk.id, 5, 5);
    await rate(withinRisk.id, 2, 2);
    const rows = await broRows(inside);
    expect(rows.map((row) => row.id)).toEqual([insideRisk.id]);
    expect(rows[0]).toMatchObject({ tone: "danger", lane: "you", href: `/systems/${systemId}#risk-${insideRisk.id}` });
    // The within-appetite Risk is still listed, unflagged; the unassigned Business Risk Owner has nothing at all.
    const all = (await roleView({ ...inside, role: "BUSINESS_RISK_OWNER" })).tasks!;
    expect(all.find((row) => row.id === withinRisk.id)!.status).not.toBe("Above appetite");
    expect(all.some((row) => row.id === outsideRisk.id || row.id === orgRisk.id)).toBe(false);
    expect(await broRows(elsewhere)).toEqual([]);
  });

  it("lets only an Admin set the threshold, refusing the rest with nothing changed", async () => {
    const before = await prisma.appSetting.findUnique({ where: { key: RISK_APPETITE_KEY } });
    const eventsBefore = await prisma.changeEvent.count({ where: { action: "APP_SETTING_CHANGED" } });
    const asUser = (userId: string | null, value: unknown) =>
      PATCH(new NextRequest("http://localhost/api/settings", { method: "PATCH", body: JSON.stringify({ key: RISK_APPETITE_KEY, value }), headers: userId ? { cookie: `${ACTING_USER_COOKIE}=${userId}` } : {} }));
    const riskOwner = await makeUser("RISK_OWNER");
    const manager = await makeUser("COMPLIANCE_MANAGER");
    expect((await asUser(null, 3)).status).toBe(401);
    expect((await asUser(riskOwner.id, 3)).status).toBe(403);
    expect((await asUser(manager.id, 3)).status).toBe(403);
    for (const bad of [0, 26, 7.5, "9"]) expect((await asUser(adminId, bad)).status).toBe(400);
    expect(await prisma.appSetting.findUnique({ where: { key: RISK_APPETITE_KEY } })).toEqual(before);
    expect(await prisma.changeEvent.count({ where: { action: "APP_SETTING_CHANGED" } })).toBe(eventsBefore);
  });
});
