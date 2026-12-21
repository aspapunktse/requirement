import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { getRecoveryExerciseTasks } from "@/lib/recovery-exercise-tasks";
import { GET as GET_PLANS, POST as POST_PLAN } from "../[id]/plan-versions/route";
import { PATCH as PATCH_PLAN } from "../[id]/plan-versions/[versionId]/route";
import { POST as APPROVE_PLAN } from "../[id]/plan-versions/[versionId]/approve/route";
import { GET as GET_EXERCISES, POST as POST_EXERCISE } from "../[id]/exercises/route";
import { PATCH as PATCH_EXERCISE } from "../[id]/exercises/[exerciseId]/route";
import { POST as DECIDE } from "../[id]/exercises/[exerciseId]/decision/route";

/**
 * The recovery plan, Recovery Exercises, sign-off and follow-up Risk of a Business Service (#651, slice 2 of #558): who may do what,
 * that an approved plan version never changes, that the owner can't sign off, and that signing off a failed exercise opens exactly one
 * linked Risk, also on a retry and under concurrency. Fixtures are `Test 651 ...` and removed in afterAll.
 */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  riskOwner: "RISK_OWNER",
  riskOwner2: "RISK_OWNER",
  owner: "SYSTEM_OWNER",
  ownerRo: "RISK_OWNER", // owns a service while being a Risk Owner
  reader: "SYSTEM_OWNER", // owns a System the service depends on
  stranger: "VIEWER",
};
const users: Record<string, string> = {};
const serviceIds: string[] = [];
const systemIds: string[] = [];
let primarySys: string;
let supportSys: string;
let hiddenSys: string; // a draft owned by the admin: hidden from `owner`
let readerSys: string;
let vendorId: string;

const todayUtc = () => new Date().toISOString().slice(0, 10);
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const svc = (id: string) => ({ params: Promise.resolve({ id }) });
const svcVersion = (id: string, versionId: string) => ({ params: Promise.resolve({ id, versionId }) });
const svcExercise = (id: string, exerciseId: string) => ({ params: Promise.resolve({ id, exerciseId }) });
const as = (key: string | null) => (key ? users[key] : null);
const out = async (response: Response) => ({ status: response.status, json: await response.json() });

const addPlan = (key: string | null, id: string, body: unknown = { link: "https://docs.example.org/plan", summary: "Restore from the nightly backup" }) =>
  POST_PLAN(requestAs(`/api/business-services/${id}/plan-versions`, as(key), "POST", body), svc(id)).then(out);
const editPlan = (key: string | null, id: string, versionId: string, body: unknown) =>
  PATCH_PLAN(requestAs(`/api/business-services/${id}/plan-versions/${versionId}`, as(key), "PATCH", body), svcVersion(id, versionId)).then(out);
const approvePlan = (key: string | null, id: string, versionId: string) =>
  APPROVE_PLAN(requestAs(`/api/business-services/${id}/plan-versions/${versionId}/approve`, as(key), "POST"), svcVersion(id, versionId)).then(out);
const listPlans = (key: string | null, id: string) => GET_PLANS(requestAs(`/api/business-services/${id}/plan-versions`, as(key), "GET"), svc(id)).then(out);
const listExercises = (key: string | null, id: string) => GET_EXERCISES(requestAs(`/api/business-services/${id}/exercises`, as(key), "GET"), svc(id)).then(out);

type Fixture = { id: string };
/** A service owned by `ownerKey` with the primary System, a supporting System and a Vendor. */
async function makeService(label: string, ownerKey = "owner", withPrimary = true): Promise<Fixture> {
  const service = await prisma.businessService.create({
    data: {
      name: `Test 651 ${label} ${suffix}`,
      summary: "Salary runs",
      ownerId: users[ownerKey],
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
      systems: { create: [{ systemId: primarySys, role: withPrimary ? "PRIMARY" : "SUPPORTING", recoveryTimeHours: 8, recoveryPointMinutes: 60 }, { systemId: supportSys, role: "SUPPORTING", recoveryTimeHours: 4, recoveryPointMinutes: 30 }, { systemId: readerSys, role: "DATA_SOURCE", recoveryTimeHours: 12, recoveryPointMinutes: 120 }] },
      vendors: { create: [{ vendorId, role: "EXTERNAL_PROVIDER", recoveryTimeHours: 24, recoveryPointMinutes: 240 }] },
    },
    select: { id: true },
  });
  serviceIds.push(service.id);
  return service;
}

const results = (extra: Record<string, unknown>[] = []) => [
  { systemId: primarySys, achievedRecoveryTimeHours: 7, achievedRecoveryPointMinutes: 50 },
  { systemId: supportSys, achievedRecoveryTimeHours: 3, achievedRecoveryPointMinutes: 20 },
  { systemId: readerSys, achievedRecoveryTimeHours: 10, achievedRecoveryPointMinutes: 100 },
  { vendorId, achievedRecoveryTimeHours: 20, achievedRecoveryPointMinutes: 200 },
  ...extra,
];
const exerciseBody = (extra: Record<string, unknown> = {}) => ({ date: daysAgo(1), scenario: "Fail over payroll to the standby", result: "PASSED", dependencies: results(), ...extra });
const record = (key: string | null, id: string, extra: Record<string, unknown> = {}) =>
  POST_EXERCISE(requestAs(`/api/business-services/${id}/exercises`, as(key), "POST", exerciseBody(extra)), svc(id)).then(out);
const resubmit = (key: string | null, id: string, exerciseId: string, extra: Record<string, unknown> = {}) =>
  PATCH_EXERCISE(requestAs(`/api/business-services/${id}/exercises/${exerciseId}`, as(key), "PATCH", exerciseBody(extra)), svcExercise(id, exerciseId)).then(out);
const decide = (key: string | null, id: string, exerciseId: string, body: unknown) =>
  DECIDE(requestAs(`/api/business-services/${id}/exercises/${exerciseId}/decision`, as(key), "POST", body), svcExercise(id, exerciseId)).then(out);

/** Records an exercise as the owner and returns its id. */
async function recorded(id: string, extra: Record<string, unknown> = {}, key = "owner") {
  const { status, json } = await record(key, id, extra);
  expect(status).toBe(201);
  return json.exercise.id as string;
}
const exerciseRow = (id: string) => prisma.recoveryExercise.findUniqueOrThrow({ where: { id }, include: { dependencies: { orderBy: { id: "asc" } } } });
const historyKinds = async (id: string) => (await prisma.businessServiceHistory.findMany({ where: { serviceId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })).map((row) => row.kind);
const risksOf = (exerciseId: string) => prisma.risk.findMany({ where: { recoveryExerciseId: exerciseId } });
const riskCount = () => prisma.risk.count({ where: { systemId: { in: systemIds } } });
const snapshotExercise = async (id: string) => JSON.stringify(await exerciseRow(id));

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-651-${key}-${suffix}@example.com`, name: `Test 651 ${key}`, role } })).id;
  }
  primarySys = (await prisma.system.create({ data: { name: `Test 651 Primary ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
  supportSys = (await prisma.system.create({ data: { name: `Test 651 Support ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
  hiddenSys = (await prisma.system.create({ data: { name: `Test 651 Secret Draft ${suffix}`, ownerId: users.admin, status: "DRAFT" } })).id;
  readerSys = (await prisma.system.create({ data: { name: `Test 651 Reader ${suffix}`, ownerId: users.reader, status: "ONBOARDED" } })).id;
  systemIds.push(primarySys, supportSys, hiddenSys, readerSys);
  vendorId = (await prisma.vendor.create({ data: { name: `Qzxw651 Vendor ${suffix}` } })).id;
});

afterAll(async () => {
  // Approved plan versions are only deleted with their service (the trigger allows that).
  await prisma.businessService.deleteMany({ where: { id: { in: serviceIds } } });
  await prisma.businessService.deleteMany({ where: { name: { contains: suffix } } });
  await prisma.changeEvent.deleteMany({ where: { OR: [{ systemId: { in: systemIds } }, { actorId: { in: Object.values(users) } }] } });
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendor.deleteMany({ where: { id: vendorId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("the recovery plan (#651)", () => {
  it("lets the owner, a Risk Owner and an Admin add numbered drafts with a history row; the numbers count from 1", async () => {
    const service = await makeService("Plan drafts");
    const first = await addPlan("owner", service.id);
    expect(first.status).toBe(201);
    expect(first.json.version).toMatchObject({ number: 1, status: "DRAFT", current: false, link: "https://docs.example.org/plan" });
    expect((await addPlan("riskOwner", service.id)).json.version.number).toBe(2);
    expect((await addPlan("admin", service.id)).json.version.number).toBe(3);
    expect(await historyKinds(service.id)).toEqual(["PLAN_DRAFTED", "PLAN_DRAFTED", "PLAN_DRAFTED"]);
  });

  it("numbers two simultaneous drafts differently", async () => {
    const service = await makeService("Plan numbers");
    const both = await Promise.all([addPlan("owner", service.id), addPlan("admin", service.id)]);
    expect(both.map((entry) => entry.status)).toEqual([201, 201]);
    expect(both.map((entry) => entry.json.version.number).sort()).toEqual([1, 2]);
  });

  it("refuses a link that isn't http or https, a missing summary and an unknown field, writing nothing", async () => {
    const service = await makeService("Plan input");
    for (const body of [
      { link: "javascript:alert(1)", summary: "x" },
      { link: "ftp://files.example.org/plan", summary: "x" },
      { link: "data:text/html,hi", summary: "x" },
      { link: "not a url", summary: "x" },
      { link: "https://", summary: "x" },
      { link: "https://docs.example.org/plan", summary: "   " },
      { link: "https://docs.example.org/plan", summary: "x", status: "APPROVED" },
    ]) {
      expect((await addPlan("owner", service.id, body)).status).toBe(400);
    }
    expect(await prisma.recoveryPlanVersion.count({ where: { serviceId: service.id } })).toBe(0);
  });

  it("refuses a reader who can't edit with 403 and a User who can't read the service with 404, writing nothing", async () => {
    const service = await makeService("Plan rights");
    expect((await addPlan("reader", service.id)).status).toBe(403);
    expect((await addPlan("stranger", service.id)).status).toBe(404);
    expect((await addPlan(null, service.id)).status).toBe(401);
    expect(await prisma.recoveryPlanVersion.count({ where: { serviceId: service.id } })).toBe(0);
    expect(await historyKinds(service.id)).toEqual([]);
    expect((await listPlans("reader", service.id)).status).toBe(200);
    expect((await listPlans("stranger", service.id)).status).toBe(404);
  });

  it("is approved by a Risk Owner or an Admin who isn't the owner: the owner is always refused, even as Risk Owner", async () => {
    const service = await makeService("Plan approval");
    const draft = (await addPlan("owner", service.id)).json.version.id as string;
    for (const key of ["owner", "stranger", "reader"]) {
      const refused = await approvePlan(key, service.id, draft);
      expect(refused.status).toBe(key === "stranger" ? 404 : 403);
    }
    expect(await prisma.recoveryPlanVersion.findUniqueOrThrow({ where: { id: draft } })).toMatchObject({ status: "DRAFT", approvedById: null, approvedAt: null });

    const own = await makeService("Plan approval own", "ownerRo");
    const ownDraft = (await addPlan("ownerRo", own.id)).json.version.id as string;
    expect((await approvePlan("ownerRo", own.id, ownDraft)).status).toBe(403);
    expect((await prisma.recoveryPlanVersion.findUniqueOrThrow({ where: { id: ownDraft } })).status).toBe("DRAFT");
    expect((await approvePlan("admin", own.id, ownDraft)).status).toBe(200);

    const ok = await approvePlan("riskOwner", service.id, draft);
    expect(ok.status).toBe(200);
    expect(ok.json.version).toMatchObject({ status: "APPROVED", current: true, approvedByName: "Test 651 riskOwner" });
    expect((await approvePlan("riskOwner2", service.id, draft)).status).toBe(409);
  });

  it("lets only one of two simultaneous approvals through", async () => {
    const service = await makeService("Plan approval race");
    const draft = (await addPlan("owner", service.id)).json.version.id as string;
    const both = await Promise.all([approvePlan("riskOwner", service.id, draft), approvePlan("riskOwner2", service.id, draft)]);
    expect(both.map((entry) => entry.status).sort()).toEqual([200, 409]);
    expect((await historyKinds(service.id)).filter((kind) => kind === "PLAN_APPROVED")).toHaveLength(1);
  });

  it("makes a newer approved version current and the older one superseded, both kept in the list", async () => {
    const service = await makeService("Plan supersede");
    const v1 = (await addPlan("owner", service.id)).json.version.id as string;
    await approvePlan("riskOwner", service.id, v1);
    const v2 = (await addPlan("owner", service.id, { link: "https://docs.example.org/plan-2", summary: "Second" })).json.version.id as string;
    const v3 = (await addPlan("owner", service.id, { link: "https://docs.example.org/plan-3", summary: "Third, still a draft" })).json.version.id as string;
    await approvePlan("admin", service.id, v2);
    const { json } = await listPlans("owner", service.id);
    expect(json.currentPlanNumber).toBe(2);
    const byNumber = Object.fromEntries(json.planVersions.map((version: { number: number }) => [version.number, version]));
    expect(byNumber[1]).toMatchObject({ status: "APPROVED", current: false, superseded: true });
    expect(byNumber[2]).toMatchObject({ status: "APPROVED", current: true, superseded: false });
    expect(byNumber[3]).toMatchObject({ status: "DRAFT", current: false, superseded: false, id: v3 });
    const details = (await prisma.businessServiceHistory.findMany({ where: { serviceId: service.id, kind: "PLAN_APPROVED" }, orderBy: { createdAt: "asc" } })).map((row) => row.detail);
    expect(details[1]).toContain("supersedes version 1");
  });

  it("edits a draft but never an approved version: the API says 409 and the database refuses a direct update or delete", async () => {
    const service = await makeService("Plan immutable");
    const draft = (await addPlan("owner", service.id)).json.version.id as string;
    const edited = await editPlan("riskOwner", service.id, draft, { summary: "Edited draft" });
    expect(edited.status).toBe(200);
    expect(edited.json.version.summary).toBe("Edited draft");
    expect((await editPlan("reader", service.id, draft, { summary: "x" })).status).toBe(403);
    expect((await editPlan("stranger", service.id, draft, { summary: "x" })).status).toBe(404);
    expect((await editPlan("owner", service.id, draft, {})).status).toBe(400);
    await approvePlan("riskOwner", service.id, draft);

    const before = JSON.stringify(await prisma.recoveryPlanVersion.findUniqueOrThrow({ where: { id: draft } }));
    const historyBefore = await historyKinds(service.id);
    for (const body of [{ summary: "Rewritten history" }, { link: "https://docs.example.org/other" }]) {
      const refused = await editPlan("owner", service.id, draft, body);
      expect(refused.status).toBe(409);
    }
    expect(JSON.stringify(await prisma.recoveryPlanVersion.findUniqueOrThrow({ where: { id: draft } }))).toBe(before);
    expect(await historyKinds(service.id)).toEqual(historyBefore);

    // The database refuses it too, whatever the code does.
    await expect(prisma.recoveryPlanVersion.update({ where: { id: draft }, data: { summary: "sneaky" } })).rejects.toThrow();
    await expect(prisma.recoveryPlanVersion.update({ where: { id: draft }, data: { status: "DRAFT", approvedAt: null, approvedById: null } })).rejects.toThrow();
    await expect(prisma.recoveryPlanVersion.delete({ where: { id: draft } })).rejects.toThrow();
    expect(JSON.stringify(await prisma.recoveryPlanVersion.findUniqueOrThrow({ where: { id: draft } }))).toBe(before);
  });

  it("is removed with its service even when approved (the trigger only guards a live service)", async () => {
    const service = await makeService("Plan cascade");
    const draft = (await addPlan("owner", service.id)).json.version.id as string;
    await approvePlan("riskOwner", service.id, draft);
    await prisma.businessService.delete({ where: { id: service.id } });
    expect(await prisma.recoveryPlanVersion.count({ where: { serviceId: service.id } })).toBe(0);
  });

  it("keeps the database checks: a link must be http(s) and approval needs who and when", async () => {
    const service = await makeService("Plan checks");
    await expect(prisma.recoveryPlanVersion.create({ data: { serviceId: service.id, number: 1, link: "javascript:alert(1)", summary: "x", createdById: users.owner } })).rejects.toThrow();
    await expect(prisma.recoveryPlanVersion.create({ data: { serviceId: service.id, number: 1, link: "https://docs.example.org/p", summary: "x", status: "APPROVED", createdById: users.owner } })).rejects.toThrow();
    await expect(prisma.recoveryPlanVersion.create({ data: { serviceId: service.id, number: 0, link: "https://docs.example.org/p", summary: "x", createdById: users.owner } })).rejects.toThrow();
  });
});

describe("recording a Recovery Exercise (#651)", () => {
  it("is recorded by the owner, linked to the plan version current at the time, waiting for a sign-off", async () => {
    const service = await makeService("Record");
    const none = await record("owner", service.id);
    expect(none.status).toBe(201);
    expect(none.json.exercise).toMatchObject({ status: "SUBMITTED", result: "PASSED", planVersionNumber: null, canSignOffOrReturn: false, followUpRisk: null });
    const draft = (await addPlan("owner", service.id)).json.version.id as string;
    await approvePlan("riskOwner", service.id, draft);
    const withPlan = await record("owner", service.id, { date: todayUtc() });
    expect(withPlan.json.exercise.planVersionNumber).toBe(1);
    expect(withPlan.json.exercise.dependencies).toHaveLength(4);
    expect(withPlan.json.exercise.dependencies.find((entry: { kind: string }) => entry.kind === "VENDOR")).toMatchObject({ achievedRecoveryTimeHours: 20, targetRecoveryTimeHours: 24, achievedRecoveryPointMinutes: 200, targetRecoveryPointMinutes: 240 });
    expect(await historyKinds(service.id)).toEqual(expect.arrayContaining(["EXERCISE_RECORDED"]));
    expect((await prisma.recoveryExercise.findUniqueOrThrow({ where: { id: none.json.exercise.id } })).planVersionId).toBeNull();
  });

  it("lets an Admin record one too, but no other reader, writing nothing", async () => {
    const service = await makeService("Record rights");
    expect((await record("admin", service.id)).status).toBe(201);
    const before = await prisma.recoveryExercise.count({ where: { serviceId: service.id } });
    expect((await record("riskOwner", service.id)).status).toBe(403);
    expect((await record("reader", service.id)).status).toBe(403);
    expect((await record("stranger", service.id)).status).toBe(404);
    expect((await record(null, service.id)).status).toBe(401);
    expect(await prisma.recoveryExercise.count({ where: { serviceId: service.id } })).toBe(before);
  });

  it("refuses a date in the future, a bad date, a result that isn't one of the three and missing findings unless it passed", async () => {
    const service = await makeService("Record input");
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    expect((await record("owner", service.id, { date: tomorrow })).status).toBe(400);
    expect((await record("owner", service.id, { date: "2026-02-30" })).status).toBe(400);
    expect((await record("owner", service.id, { date: "yesterday" })).status).toBe(400);
    expect((await record("owner", service.id, { result: "OK" })).status).toBe(400);
    expect((await record("owner", service.id, { result: "FAILED" })).status).toBe(400);
    expect((await record("owner", service.id, { result: "PARTLY_PASSED", findings: "   " })).status).toBe(400);
    expect((await record("owner", service.id, { scenario: " " })).status).toBe(400);
    expect((await record("owner", service.id, { result: "FAILED", findings: "The standby had no certificate" })).status).toBe(201);
    expect((await record("owner", service.id, { result: "PARTLY_PASSED", findings: "Slow import" })).status).toBe(201);
    expect((await record("owner", service.id, { date: todayUtc() })).status).toBe(201);
    expect(await prisma.recoveryExercise.count({ where: { serviceId: service.id } })).toBe(3);
  });

  it("takes whole numbers of 0 or more per dependency, one result for each dependency the recorder can see", async () => {
    const service = await makeService("Record numbers");
    const bad = (patch: Record<string, unknown>) => record("owner", service.id, { dependencies: results().map((entry, index) => (index === 0 ? { ...entry, ...patch } : entry)) });
    expect((await bad({ achievedRecoveryTimeHours: -1 })).status).toBe(400);
    expect((await bad({ achievedRecoveryTimeHours: 1.5 })).status).toBe(400);
    expect((await bad({ achievedRecoveryPointMinutes: -5 })).status).toBe(400);
    expect((await bad({ achievedRecoveryPointMinutes: "10" })).status).toBe(400);
    expect((await bad({ vendorId })).status).toBe(400); // both a System and a Vendor
    expect((await record("owner", service.id, { dependencies: results().slice(1) })).status).toBe(400); // one dependency missing
    expect((await record("owner", service.id, { dependencies: [...results(), { systemId: primarySys, achievedRecoveryTimeHours: 1, achievedRecoveryPointMinutes: 1 }] })).status).toBe(400); // twice
    expect((await record("owner", service.id, { dependencies: [...results(), { systemId: hiddenSys, achievedRecoveryTimeHours: 1, achievedRecoveryPointMinutes: 1 }] })).status).toBe(400); // not a dependency
    expect((await bad({ achievedRecoveryTimeHours: 0, achievedRecoveryPointMinutes: 0 })).status).toBe(201);
    expect(await prisma.recoveryExercise.count({ where: { serviceId: service.id } })).toBe(1);
  });

  it("doesn't ask for, store or name a System the recorder can't see, and counts it for them", async () => {
    const service = await makeService("Record hidden");
    await prisma.businessServiceSystem.create({ data: { serviceId: service.id, systemId: hiddenSys, role: "SUPPORTING", recoveryTimeHours: 2, recoveryPointMinutes: 5 } });
    const id = await recorded(service.id);
    const mine = await listExercises("owner", service.id);
    expect(JSON.stringify(mine.json)).not.toContain("Secret Draft");
    expect(mine.json.exercises[0]).toMatchObject({ hiddenDependencyCount: 0 });
    // An Admin sees every System and must give a result for the hidden one too; their exercise then shows the owner a count, not a name.
    const adminBody = { dependencies: [...results(), { systemId: hiddenSys, achievedRecoveryTimeHours: 1, achievedRecoveryPointMinutes: 2 }] };
    expect((await record("admin", service.id, adminBody)).status).toBe(201);
    const seen = await listExercises("owner", service.id);
    expect(JSON.stringify(seen.json)).not.toContain("Secret Draft");
    expect(seen.json.exercises.map((entry: { hiddenDependencyCount: number }) => entry.hiddenDependencyCount).sort()).toEqual([0, 1]);
    expect(id).toBeTruthy();
  });
});

describe("signing off and returning (#651)", () => {
  it("refuses the owner, even a Risk Owner or an Admin who owns the service, and whoever recorded it, with nothing changed", async () => {
    const service = await makeService("Owner refused", "ownerRo");
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "Restore failed" }, "ownerRo");
    const before = await snapshotExercise(exerciseId);
    const historyBefore = await historyKinds(service.id);
    const risks = await riskCount();
    expect((await decide("ownerRo", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(403);
    expect((await decide("ownerRo", service.id, exerciseId, { decision: "RETURN", note: "no" })).status).toBe(403);
    expect(await snapshotExercise(exerciseId)).toBe(before);
    expect(await historyKinds(service.id)).toEqual(historyBefore);
    expect(await riskCount()).toBe(risks);

    // An Admin who owns another service is refused too, as is an Admin who recorded the exercise for a service they don't own.
    const adminOwned = await makeService("Admin owned", "admin");
    const adminExercise = await recorded(adminOwned.id, {}, "admin");
    expect((await decide("admin", adminOwned.id, adminExercise, { decision: "SIGN_OFF" })).status).toBe(403);
    const other = await makeService("Admin recorded");
    const recordedByAdmin = await recorded(other.id, {}, "admin");
    const otherBefore = await snapshotExercise(recordedByAdmin);
    expect((await decide("admin", other.id, recordedByAdmin, { decision: "SIGN_OFF" })).status).toBe(403);
    expect(await snapshotExercise(recordedByAdmin)).toBe(otherBefore);
    expect((await decide("riskOwner", other.id, recordedByAdmin, { decision: "SIGN_OFF" })).status).toBe(200);
  });

  it("refuses everyone who isn't a Risk Owner or an Admin: 403 for a reader, 404 for one who can't read, 401 for nobody", async () => {
    const service = await makeService("Rights");
    const exerciseId = await recorded(service.id);
    const before = await snapshotExercise(exerciseId);
    expect((await decide("reader", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(403);
    expect((await decide("stranger", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(404);
    expect((await decide(null, service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(401);
    expect((await decide("riskOwner", service.id, "missing-id", { decision: "SIGN_OFF" })).status).toBe(404);
    expect((await decide("riskOwner", service.id, exerciseId, { decision: "MAYBE" })).status).toBe(400);
    expect((await decide("riskOwner", service.id, exerciseId, { decision: "RETURN" })).status).toBe(400);
    expect(await snapshotExercise(exerciseId)).toBe(before);
  });

  it("signs off a passed or partly passed exercise without opening a Risk", async () => {
    const service = await makeService("No risk");
    const passed = await recorded(service.id);
    const partly = await recorded(service.id, { result: "PARTLY_PASSED", findings: "Slow import" });
    const risks = await riskCount();
    const signed = await decide("riskOwner", service.id, passed, { decision: "SIGN_OFF", note: "Fine" });
    expect(signed.status).toBe(200);
    expect(signed.json.exercise).toMatchObject({ status: "SIGNED_OFF", decidedByName: "Test 651 riskOwner", decisionNote: "Fine", followUpRisk: null });
    expect((await decide("admin", service.id, partly, { decision: "SIGN_OFF" })).status).toBe(200);
    expect(await riskCount()).toBe(risks);
    expect(await historyKinds(service.id)).toEqual(expect.arrayContaining(["EXERCISE_SIGNED_OFF"]));
  });

  it("opens exactly one Risk on the primary System when a failed exercise is signed off, linked to it, with its events", async () => {
    const service = await makeService("Failed");
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "The standby had no bank certificate" });
    expect(await risksOf(exerciseId)).toHaveLength(0);
    const signed = await decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" });
    expect(signed.status).toBe(200);
    const risks = await risksOf(exerciseId);
    expect(risks).toHaveLength(1);
    expect(risks[0]).toMatchObject({ systemId: primarySys, source: "RECOVERY_EXERCISE", status: "OPEN", severity: "MEDIUM", likelihood: "MEDIUM", ownerId: null, recoveryExerciseId: exerciseId });
    expect(risks[0].title).toContain(`Test 651 Failed ${suffix}`);
    expect(risks[0].description).toContain(`Test 651 Failed ${suffix}`);
    expect(risks[0].description).toContain("The standby had no bank certificate");
    expect(signed.json.exercise.followUpRisk).toMatchObject({ id: risks[0].id, systemId: primarySys });
    expect(await prisma.changeEvent.count({ where: { systemId: primarySys, action: "RISK_LOGGED", detail: { contains: "failed recovery exercise" } } })).toBeGreaterThanOrEqual(1);
    expect(await prisma.statusChange.count({ where: { subjectType: "RISK", subjectId: risks[0].id } })).toBe(1);

    // A retry, by the same or another signer, is refused and opens no second Risk.
    expect((await decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(409);
    expect((await decide("riskOwner2", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(409);
    expect((await decide("riskOwner2", service.id, exerciseId, { decision: "RETURN", note: "late" })).status).toBe(409);
    expect(await risksOf(exerciseId)).toHaveLength(1);
    expect((await exerciseRow(exerciseId)).status).toBe("SIGNED_OFF");
  });

  it("opens one Risk, not two, when two Risk Owners sign off the same failed exercise at once", async () => {
    const service = await makeService("Failed race");
    for (let round = 0; round < 3; round += 1) {
      const exerciseId = await recorded(service.id, { result: "FAILED", findings: `Round ${round} failed` });
      const both = await Promise.all([decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" }), decide("riskOwner2", service.id, exerciseId, { decision: "SIGN_OFF" }), decide("admin", service.id, exerciseId, { decision: "SIGN_OFF" })]);
      expect(both.map((entry) => entry.status).sort()).toEqual([200, 409, 409]);
      expect(await risksOf(exerciseId)).toHaveLength(1);
    }
  });

  it("lets one of a simultaneous sign-off and return win", async () => {
    const service = await makeService("Sign or return race");
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "Failed" });
    const both = await Promise.all([decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" }), decide("riskOwner2", service.id, exerciseId, { decision: "RETURN", note: "Add detail" })]);
    expect(both.map((entry) => entry.status).sort()).toEqual([200, 409]);
    const row = await exerciseRow(exerciseId);
    expect(await risksOf(exerciseId)).toHaveLength(row.status === "SIGNED_OFF" ? 1 : 0);
  });

  it("refuses to sign off a failed exercise when the service has no primary System, with nothing written; a return still works", async () => {
    const service = await makeService("No primary", "owner", false);
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "Failed" });
    const before = await snapshotExercise(exerciseId);
    const historyBefore = await historyKinds(service.id);
    const risks = await riskCount();
    const refused = await decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" });
    expect(refused.status).toBe(409);
    expect(refused.json.error).toContain("Pick a primary System first");
    expect(await snapshotExercise(exerciseId)).toBe(before);
    expect(await historyKinds(service.id)).toEqual(historyBefore);
    expect(await riskCount()).toBe(risks);
    expect((await decide("riskOwner", service.id, exerciseId, { decision: "RETURN", note: "Name a primary System first" })).status).toBe(200);
  });

  it("refuses to sign off a failed exercise whose primary System is closed, writing nothing; a return still works", async () => {
    const service = await makeService("Closed primary");
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "Failed" });
    await prisma.system.update({ where: { id: primarySys }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    try {
      const before = await snapshotExercise(exerciseId);
      const historyBefore = await historyKinds(service.id);
      const risks = await riskCount();
      const changeEvents = await prisma.changeEvent.count({ where: { systemId: primarySys } });
      const refused = await decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" });
      expect(refused.status).toBe(409);
      expect(await snapshotExercise(exerciseId)).toBe(before);
      expect(await historyKinds(service.id)).toEqual(historyBefore);
      expect(await riskCount()).toBe(risks);
      expect(await prisma.changeEvent.count({ where: { systemId: primarySys } })).toBe(changeEvents);
      expect((await decide("riskOwner", service.id, exerciseId, { decision: "RETURN", note: "Primary System is closed" })).status).toBe(200);
    } finally {
      await prisma.system.update({ where: { id: primarySys }, data: { status: "ONBOARDED", evaluationClosedAt: null } });
    }
  });

  it("keeps whoever resubmitted a returned exercise from signing it off, though the owner recorded it", async () => {
    const service = await makeService("Resubmitter");
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "Failed" });
    await decide("riskOwner", service.id, exerciseId, { decision: "RETURN", note: "Redo" });
    expect((await resubmit("admin", service.id, exerciseId, { result: "PASSED", findings: undefined })).status).toBe(200);
    expect((await exerciseRow(exerciseId)).submittedById).toBe(users.admin);
    const before = await snapshotExercise(exerciseId);
    const risks = await riskCount();
    expect((await decide("admin", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(403);
    expect((await decide("admin", service.id, exerciseId, { decision: "RETURN", note: "no" })).status).toBe(403);
    expect(await snapshotExercise(exerciseId)).toBe(before);
    expect(await riskCount()).toBe(risks);
    expect((await decide("riskOwner2", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(200);
  });

  it("lets a different Admin sign off an exercise another Admin resubmitted", async () => {
    const service = await makeService("Resubmitter two");
    const admin2 = (await prisma.user.create({ data: { email: `test-651-admin2-${suffix}@example.com`, name: "Test 651 admin2", role: "ADMIN" } })).id;
    users.admin2 = admin2;
    const exerciseId = await recorded(service.id);
    await decide("riskOwner", service.id, exerciseId, { decision: "RETURN", note: "Redo" });
    await resubmit("admin", service.id, exerciseId);
    expect((await decide("admin2", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(200);
  });

  it("returns with a reason; the owner edits and resubmits it, which clears the decision and asks again", async () => {
    const service = await makeService("Return");
    const exerciseId = await recorded(service.id, { result: "PARTLY_PASSED", findings: "Slow" });
    const returned = await decide("riskOwner", service.id, exerciseId, { decision: "RETURN", note: "Say which step was slow" });
    expect(returned.status).toBe(200);
    expect(returned.json.exercise).toMatchObject({ status: "RETURNED", decisionNote: "Say which step was slow", canSignOffOrReturn: false, canResubmit: false });
    expect((await decide("riskOwner2", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(409);

    // Only the owner (or an Admin) edits; readers and signers don't.
    expect((await resubmit("riskOwner", service.id, exerciseId)).status).toBe(403);
    expect((await resubmit("stranger", service.id, exerciseId)).status).toBe(404);
    expect((await resubmit("owner", service.id, exerciseId, { result: "FAILED" })).status).toBe(400); // findings still required
    const row = await exerciseRow(exerciseId);
    expect(row).toMatchObject({ status: "RETURNED", result: "PARTLY_PASSED", decisionNote: "Say which step was slow" });

    const again = await resubmit("owner", service.id, exerciseId, { result: "FAILED", findings: "The certificate import was the slow step", dependencies: results().map((entry) => ({ ...entry, achievedRecoveryTimeHours: 5 })) });
    expect(again.status).toBe(200);
    expect(again.json.exercise).toMatchObject({ status: "SUBMITTED", result: "FAILED", decisionNote: null, decidedByName: null });
    const after = await exerciseRow(exerciseId);
    expect(after.dependencies).toHaveLength(4);
    expect(after.dependencies.every((entry) => entry.achievedRecoveryTimeHours === 5)).toBe(true);
    expect(await historyKinds(service.id)).toEqual(expect.arrayContaining(["EXERCISE_RETURNED", "EXERCISE_RESUBMITTED"]));

    // A submitted exercise can't be edited, and the resubmitted FAILED one opens its Risk when signed off.
    expect((await resubmit("owner", service.id, exerciseId)).status).toBe(409);
    expect((await decide("riskOwner2", service.id, exerciseId, { decision: "SIGN_OFF" })).status).toBe(200);
    expect(await risksOf(exerciseId)).toHaveLength(1);
    expect((await resubmit("owner", service.id, exerciseId)).status).toBe(409); // signed off: final
  });

  it("keeps the database checks: findings unless passed, a reason for a return, one Risk per exercise", async () => {
    const service = await makeService("DB checks");
    const base = { serviceId: service.id, date: new Date("2026-12-01T00:00:00.000Z"), scenario: "s", recordedById: users.owner, submittedById: users.owner };
    await expect(prisma.recoveryExercise.create({ data: { ...base, result: "FAILED" } })).rejects.toThrow();
    await expect(prisma.recoveryExercise.create({ data: { ...base, result: "PARTLY_PASSED", findings: " " } })).rejects.toThrow();
    await expect(prisma.recoveryExercise.create({ data: { ...base, result: "PASSED", status: "RETURNED", decidedById: users.admin, decidedAt: new Date() } })).rejects.toThrow();
    const exerciseId = await recorded(service.id, { result: "FAILED", findings: "Failed" });
    await decide("riskOwner", service.id, exerciseId, { decision: "SIGN_OFF" });
    await expect(prisma.risk.create({ data: { systemId: primarySys, recoveryExerciseId: exerciseId, source: "RECOVERY_EXERCISE", title: "Second", description: "Second", severity: "LOW", likelihood: "LOW" } })).rejects.toThrow();
    expect(await risksOf(exerciseId)).toHaveLength(1);
  });
});

describe("My tasks rows (#651)", () => {
  it("gives a Risk Owner who isn't the owner a row for each exercise awaiting sign-off, and the owner a row for each returned one", async () => {
    const service = await makeService("Tasks");
    const waiting = await recorded(service.id);
    const mine = await makeService("Tasks own", "ownerRo");
    const ownWaiting = await recorded(mine.id, {}, "ownerRo");

    const rowsFor = async (key: string) => (await getRecoveryExerciseTasks({ id: users[key], role: ROLES[key] })).filter((row) => [`${waiting}`, `${ownWaiting}`].some((id) => row.id.startsWith(id)));
    expect((await rowsFor("riskOwner")).map((row) => row.id)).toEqual([`${waiting}:exercise-signoff`, `${ownWaiting}:exercise-signoff`]);
    expect((await rowsFor("riskOwner2")).map((row) => row.status)).toEqual(["Awaiting sign-off", "Awaiting sign-off"]);
    // Their own service's exercise is never theirs to sign off, and a System Owner has no sign-off rows at all.
    const ownRows = await rowsFor("ownerRo");
    expect(ownRows.find((row) => row.id.startsWith(ownWaiting))).toBeUndefined();
    expect(ownRows.find((row) => row.id.startsWith(waiting))?.href).toBe(`/systems/business-services/${service.id}#exercises`);
    expect(await rowsFor("owner")).toEqual([]);
    expect(await rowsFor("stranger")).toEqual([]);

    await decide("riskOwner", service.id, waiting, { decision: "RETURN", note: "More detail" });
    expect((await rowsFor("riskOwner2")).map((row) => row.id)).toEqual([`${ownWaiting}:exercise-signoff`]);
    const ownerRows = await rowsFor("owner");
    expect(ownerRows).toHaveLength(1);
    expect(ownerRows[0]).toMatchObject({ id: `${waiting}:exercise-returned`, status: "Returned", kind: "Recovery exercise" });
    expect(await rowsFor("stranger")).toEqual([]);

    await resubmit("owner", service.id, waiting);
    expect(await rowsFor("owner")).toEqual([]);
    expect((await rowsFor("riskOwner2")).map((row) => row.id)).toEqual([`${waiting}:exercise-signoff`, `${ownWaiting}:exercise-signoff`]);
    await decide("riskOwner2", service.id, waiting, { decision: "SIGN_OFF" });
    expect((await rowsFor("riskOwner2")).map((row) => row.id)).toEqual([`${ownWaiting}:exercise-signoff`]);
  });
});
