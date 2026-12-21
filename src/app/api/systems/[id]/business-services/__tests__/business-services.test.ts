import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { loadServiceRegister } from "@/lib/business-service-register";
import { GET } from "../route";

/**
 * The Business Services of a System and the register's data (#652, slice 3 of #558): who sees which System and which service, the last
 * signed-off result, that a hidden System is never named, and the tasks. Fixtures are `Test 652 ...` and removed in afterAll.
 */

const suffix = `${process.pid}${Date.now()}`;
const users: Record<string, string> = {};
const ids = { primary: "", hidden: "", reader: "", service: "", other: "" };
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const get = async (userKey: string | null, systemId: string) => {
  const response = await GET(requestAs(`/api/systems/${systemId}/business-services`, userKey ? users[userKey] : null, "GET"), ctx(systemId));
  return { status: response.status, json: await response.json() };
};
const actor = (key: string) => prisma.user.findUniqueOrThrow({ where: { id: users[key] }, select: { id: true, role: true } });
const exercise = (date: string, status: "SUBMITTED" | "SIGNED_OFF" | "RETURNED", result: "PASSED" | "FAILED" | "PARTLY_PASSED", by = "owner") =>
  prisma.recoveryExercise.create({ data: { serviceId: ids.service, date: new Date(`${date}T00:00:00Z`), scenario: "Fail over", result, findings: result === "PASSED" ? null : "The standby lacked a certificate", status, recordedById: users[by], submittedById: users[by], ...(status === "SUBMITTED" ? {} : { decidedById: users.riskOwner, decidedAt: new Date(), decisionNote: status === "RETURNED" ? "Add detail" : null }) } });

beforeAll(async () => {
  for (const [key, role] of [["admin", "ADMIN"], ["owner", "SYSTEM_OWNER"], ["reader", "SYSTEM_OWNER"], ["riskOwner", "RISK_OWNER"], ["stranger", "VIEWER"]] as const) {
    users[key] = (await prisma.user.create({ data: { email: `test-652-${key}-${suffix}@example.com`, name: `Test 652 ${key}`, role } })).id;
  }
  ids.primary = (await prisma.system.create({ data: { name: `Test 652 Primary ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
  ids.reader = (await prisma.system.create({ data: { name: `Test 652 Reader ${suffix}`, ownerId: users.reader, status: "ONBOARDED" } })).id;
  ids.hidden = (await prisma.system.create({ data: { name: `Test 652 Secret ${suffix}`, ownerId: users.admin, status: "DRAFT" } })).id;
  ids.other = (await prisma.system.create({ data: { name: `Test 652 Unrelated ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
  ids.service = (
    await prisma.businessService.create({
      data: {
        name: `Test 652 Payroll ${suffix}`,
        summary: "Salary runs",
        ownerId: users.owner,
        recoveryTimeHours: 8,
        recoveryPointMinutes: 60,
        tier: "CRITICAL",
        maxOutageHours: 24,
        financialImpact: "HIGH",
        legalImpact: "LOW",
        safetyImpact: "LOW",
        reputationImpact: "LOW",
        impactNote: "A missed run is a breach",
        impactAssessedById: users.admin,
        createdById: users.admin,
        systems: {
          create: [
            { systemId: ids.primary, role: "PRIMARY", recoveryTimeHours: 8, recoveryPointMinutes: 60 },
            { systemId: ids.reader, role: "DATA_SOURCE", recoveryTimeHours: 12, recoveryPointMinutes: 120 },
            { systemId: ids.hidden, role: "STANDBY", recoveryTimeHours: 2, recoveryPointMinutes: 5 },
          ],
        },
      },
    })
  ).id;
});

afterAll(async () => {
  await prisma.businessService.deleteMany({ where: { id: ids.service } });
  await prisma.system.deleteMany({ where: { id: { in: [ids.primary, ids.reader, ids.hidden, ids.other] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("GET /api/systems/[id]/business-services", () => {
  it("refuses a request with no acting user", async () => {
    expect((await get(null, ids.primary)).status).toBe(401);
  });

  it("answers 404 for a System the reader can't see, and for one that doesn't exist, the same way", async () => {
    const hidden = await get("stranger", ids.hidden);
    const missing = await get("stranger", "does-not-exist");
    expect(hidden.status).toBe(404);
    expect(hidden.json).toEqual(missing.json);
  });

  it("lists the service for its owner with the System's role, its targets and no signed-off result yet", async () => {
    const { status, json } = await get("owner", ids.primary);
    expect(status).toBe(200);
    expect(json.services).toHaveLength(1);
    expect(json.services[0]).toMatchObject({ name: `Test 652 Payroll ${suffix}`, role: "PRIMARY", recoveryTimeHours: 8, recoveryPointMinutes: 60, serviceRecoveryTimeHours: 8, lastSignedOff: null });
  });

  it("shows the newest signed-off result, not a newer one still waiting", async () => {
    await exercise("2026-03-01", "SIGNED_OFF", "PASSED");
    await exercise("2026-06-01", "SIGNED_OFF", "PARTLY_PASSED");
    await exercise("2026-09-01", "SUBMITTED", "FAILED");
    const { json } = await get("owner", ids.primary);
    expect(json.services[0].lastSignedOff).toEqual({ date: "2026-06-01", result: "PARTLY_PASSED" });
  });

  it("lists a service for the owner of another System it depends on, with that System's role", async () => {
    const { status, json } = await get("reader", ids.reader);
    expect(status).toBe(200);
    expect(json.services[0]).toMatchObject({ role: "DATA_SOURCE", recoveryTimeHours: 12, recoveryPointMinutes: 120 });
  });

  it("lists nothing the reader may not read, and nothing for a System no service uses", async () => {
    expect((await get("stranger", ids.primary)).json.services).toEqual([]);
    expect((await get("owner", ids.other)).json.services).toEqual([]);
  });
});

describe("the register data", () => {
  it("never names or counts a hidden System, and gives a stranger nothing", async () => {
    const owner = await loadServiceRegister(await actor("owner"));
    const item = owner.items.find((entry) => entry.id === ids.service)!;
    expect(item).toMatchObject({ systemCount: 2, hiddenSystemCount: 1, primarySystemName: `Test 652 Primary ${suffix}`, hasPrimary: true });
    expect(JSON.stringify(owner)).not.toContain("Secret");
    expect(owner.systemRows.map((row) => row.system.id)).not.toContain(ids.hidden);
    const stranger = await loadServiceRegister(await actor("stranger"));
    expect(stranger.items.find((entry) => entry.id === ids.service)).toBeUndefined();
    expect(stranger.tasks).toEqual([]);
  });

  it("derives the testing state and the tasks from the exercises", async () => {
    // The newest exercise (2026-09-01, FAILED) is still waiting for a decision.
    const owner = await loadServiceRegister(await actor("owner"), new Date("2026-12-21T00:00:00Z"));
    const item = owner.items.find((entry) => entry.id === ids.service)!;
    expect(item.state).toBe("AWAITING");
    expect(item.exerciseCount).toBe(3);
    // The owner recorded it, so neither may decide it; a Risk Owner may.
    expect(owner.tasks.some((task) => task.kind === "SIGN_OFF")).toBe(false);
    const riskOwner = await loadServiceRegister(await actor("riskOwner"), new Date("2026-12-21T00:00:00Z"));
    const sign = riskOwner.tasks.find((task) => task.kind === "SIGN_OFF" && task.serviceId === ids.service);
    expect(sign).toMatchObject({ section: "exercises", urgent: true });
  });

  it("asks the owner to re-test after a failed sign-off, and to fix a returned exercise", async () => {
    await prisma.recoveryExercise.updateMany({ where: { serviceId: ids.service, status: "SUBMITTED" }, data: { status: "SIGNED_OFF", decidedById: users.riskOwner, decidedAt: new Date() } });
    const failed = await loadServiceRegister(await actor("owner"), new Date("2026-12-21T00:00:00Z"));
    expect(failed.items.find((entry) => entry.id === ids.service)!.state).toBe("FAILED");
    expect(failed.tasks.some((task) => task.kind === "RETEST" && task.serviceId === ids.service)).toBe(true);
    await exercise("2026-11-01", "RETURNED", "PASSED");
    const returned = await loadServiceRegister(await actor("owner"), new Date("2026-12-21T00:00:00Z"));
    expect(returned.tasks.some((task) => task.kind === "RETURNED" && task.serviceId === ids.service)).toBe(true);
  });

  it("gives the returned task to the current owner only, not to a former owner who recorded it", async () => {
    await prisma.recoveryExercise.deleteMany({ where: { serviceId: ids.service } });
    await exercise("2026-11-01", "RETURNED", "PASSED", "owner");
    await prisma.businessService.update({ where: { id: ids.service }, data: { ownerId: users.reader } });
    const now = new Date("2026-12-21T00:00:00Z");
    const former = await loadServiceRegister(await actor("owner"), now);
    expect(former.tasks.some((task) => task.kind === "RETURNED")).toBe(false);
    const current = await loadServiceRegister(await actor("reader"), now);
    expect(current.tasks.some((task) => task.kind === "RETURNED" && task.serviceId === ids.service)).toBe(true);
    await prisma.businessService.update({ where: { id: ids.service }, data: { ownerId: users.owner } });
  });

  it("calls a passed result overdue after the cadence, and tested within it", async () => {
    await prisma.recoveryExercise.deleteMany({ where: { serviceId: ids.service } });
    await exercise("2025-06-01", "SIGNED_OFF", "PASSED");
    const overdue = await loadServiceRegister(await actor("owner"), new Date("2026-12-21T00:00:00Z"));
    expect(overdue.items.find((entry) => entry.id === ids.service)!.state).toBe("OVERDUE");
    expect(overdue.tasks.some((task) => task.kind === "EXERCISE_OVERDUE")).toBe(true);
    const tested = await loadServiceRegister(await actor("owner"), new Date("2026-03-01T00:00:00Z"));
    expect(tested.items.find((entry) => entry.id === ids.service)!.state).toBe("TESTED");
  });
});
