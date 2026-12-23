import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { createCheckUpScenario, ALL_ROLES } from "@/test/check-up-fixtures";
import { listPackLog } from "@/lib/audit-pack";
import { listLinkableAudits } from "@/lib/audit-plans";
import { PUT as putForAudit } from "../../internal-audits/[id]/workpaper/route";
import { POST as submitWorkpaper } from "../../workpapers/[id]/submit/route";
import { POST as signOffWorkpaper } from "../../workpapers/[id]/sign-off/route";
import { POST as createPlan } from "../route";
import { POST as addEntries } from "../[id]/entries/route";
import { POST as submitPlan } from "../[id]/submit/route";
import { POST as approvePlan } from "../[id]/approve/route";
import { POST as exportPack } from "../[id]/export/route";

/**
 * The export pack (#640, slice 3 of #555): an approved Audit Plan plus the signed-off Workpapers chosen for it, for Internal Auditors only.
 * Real Postgres, `Test 640 …` fixtures only (CI's database is migrated, not seeded). Plans use the years 2095 to 2097 (the year must be 2000 to 2100, so each test's plans are removed afterwards); `afterAll` removes
 * only what this suite's fixture users made.
 */

type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;
let nextYear = 2095;

describe("Audit pack export (#640)", () => {
  let s: Scenario;
  let ia: string;
  let second: string;
  let admin: string;
  let counter = 0;
  const systemIdsMade: string[] = [];

  const call = async (handler: (...args: never[]) => Promise<Response>, userId: string | null, url: string, params: Record<string, string>, method = "POST", body?: unknown) => {
    const response = await (handler as (r: NextRequest, c: never) => Promise<Response>)(requestAs(userId, url, { method, body }), ctx(params));
    return { status: response.status, json: await response.json().catch(() => ({})) };
  };
  const exportAs = (planId: string, userId: string | null, body: unknown) => call(exportPack, userId, `/api/audit-plans/${planId}/export`, { id: planId }, "POST", body);
  // Under either action, so a refused export is known to have recorded nothing at all.
  const events = () => prisma.changeEvent.count({ where: { action: { in: ["AUDIT_PACK_EXPORTED", "AUDIT_PLAN_CHANGED"] }, actorId: { in: [...Object.values(s.roleUser), s.secondAuditor] }, detail: { contains: "export pack built" } } });
  const eventsOf = (action: "AUDIT_PACK_EXPORTED" | "AUDIT_PLAN_CHANGED") => prisma.changeEvent.findMany({ where: { action, actorId: ia }, orderBy: { createdAt: "asc" } });

  async function system(label: string) {
    const made = (await prisma.system.create({ data: { name: `Test 640 ${label} ${s.suffix}`, ownerId: s.systemOwner, integrityImpactLevel: "HIGH", availabilityImpactLevel: "HIGH" } })).id;
    systemIdsMade.push(made);
    return made;
  }
  /** An approved plan of one System whose audit is launched and whose Workpaper is `state`. */
  async function approvedPlan(workpapers: ("SIGNED_OFF" | "DRAFT")[]) {
    const year = nextYear++;
    const created = await createPlan(requestAs(ia, "/api/audit-plans", { method: "POST", body: { year, capacity: 5 } }));
    const planId = (await created.json()).plan.id as string;
    const systemIds: string[] = [];
    for (let i = 0; i < workpapers.length; i++) systemIds.push(await system(`area ${counter++}`));
    if (systemIds.length) expect((await call(addEntries, ia, `/api/audit-plans/${planId}/entries`, { id: planId }, "POST", { entries: systemIds.map((id) => ({ kind: "SYSTEM", id })) })).status).toBe(201);
    expect((await call(submitPlan, ia, `/api/audit-plans/${planId}/submit`, { id: planId })).status).toBe(200);
    expect((await call(approvePlan, admin, `/api/audit-plans/${planId}/approve`, { id: planId })).status).toBe(200);
    const entries = await prisma.auditPlanEntry.findMany({ where: { planId }, orderBy: { createdAt: "asc" } });
    const ids: string[] = [];
    for (const [i, state] of workpapers.entries()) {
      const audit = await prisma.internalAudit.create({ data: { title: `Test 640 audit ${counter++} ${s.suffix}`, dueDate: new Date("2097-03-01"), status: "LAUNCHED", launchedAt: new Date(), launchedById: ia, createdById: ia } });
      await prisma.auditPlanEntry.update({ where: { id: entries[i].id }, data: { internalAuditId: audit.id } });
      ids.push(await workpaper(audit.id, state));
    }
    return { planId, workpaperIds: ids };
  }
  async function workpaper(auditId: string, state: "SIGNED_OFF" | "DRAFT") {
    const saved = await call(putForAudit, ia, `/api/internal-audits/${auditId}/workpaper`, { id: auditId }, "PUT", {
      scope: "Scope of the audit",
      population: "214 changes",
      sampleSize: 25,
      sampleRationale: "All emergency changes plus a random sample.",
      conclusion: "No exceptions",
      notes: "PRIVATE-NOTE-640",
      evidenceReferences: [{ url: "https://evidence.example.org/log", note: "v3" }],
    });
    expect(saved.status).toBe(200);
    const id = saved.json.workpaper.id as string;
    if (state === "SIGNED_OFF") {
      expect((await call(submitWorkpaper, ia, `/api/workpapers/${id}/submit`, { id })).status).toBe(200);
      expect((await call(signOffWorkpaper, second, `/api/workpapers/${id}/sign-off`, { id }, "POST", { revision: 1 })).status).toBe(200);
    }
    return id;
  }

  beforeAll(async () => {
    s = await createCheckUpScenario("640", { systemControls: 1, organizationControls: 0 });
    ia = s.roleUser.INTERNAL_AUDITOR;
    second = s.secondAuditor;
    admin = s.roleUser.ADMIN;
  });

  // Years run out at 2100, so each test's plans go once it is done (only those made by this suite's fixture users).
  afterEach(async () => {
    await prisma.auditPlan.deleteMany({ where: { createdById: { in: [...Object.values(s.roleUser), s.secondAuditor] } } });
    nextYear = 2095;
  });

  afterAll(async () => {
    const users = [...Object.values(s.roleUser), s.secondAuditor];
    await prisma.workpaperRevision.deleteMany({ where: { workpaper: { preparedById: { in: users } } } });
    await prisma.workpaper.deleteMany({ where: { preparedById: { in: users } } });
    await prisma.auditPlan.deleteMany({ where: { createdById: { in: users } } });
    await prisma.internalAudit.deleteMany({ where: { createdById: { in: users }, title: { startsWith: "Test 640 audit " } } });
    await prisma.changeEvent.deleteMany({ where: { action: { in: ["AUDIT_PLAN_CHANGED", "AUDIT_PACK_EXPORTED", "WORKPAPER_CHANGED"] }, actorId: { in: users } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIdsMade } } });
    await s.cleanup();
  });

  it("every other role, Admin included, is refused and nothing is exposed or recorded", async () => {
    const { planId, workpaperIds } = await approvedPlan(["SIGNED_OFF"]);
    const before = await events();
    for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) {
      const result = await exportAs(planId, s.roleUser[role], { workpaperIds });
      expect(result.status, role).toBe(403);
      expect(JSON.stringify(result.json)).not.toContain("emergency");
    }
    expect((await exportAs(planId, null, { workpaperIds })).status).toBe(401);
    expect(await events()).toBe(before);
  });

  it("builds the pack from the approved plan and the signed revision, with no notes, and records one Change Event", async () => {
    const { planId, workpaperIds } = await approvedPlan(["SIGNED_OFF", "DRAFT"]);
    const before = await events();
    const packsBefore = (await eventsOf("AUDIT_PACK_EXPORTED")).length;
    const planChangesBefore = (await eventsOf("AUDIT_PLAN_CHANGED")).length;
    const result = await exportAs(planId, ia, { workpaperIds: [workpaperIds[0]], recipient: "  Auditor Anna  ", purpose: "Surveillance audit" });
    expect(result.status).toBe(200);
    const pack = result.json.pack;
    expect(pack.recipient).toBe("Auditor Anna");
    expect(pack.plan.entries).toHaveLength(2);
    expect(pack.workpapers).toHaveLength(1);
    expect(pack.workpapers[0]).toMatchObject({ id: workpaperIds[0], scope: "Scope of the audit", conclusion: "No exceptions" });
    expect(JSON.stringify(pack)).not.toContain("PRIVATE-NOTE-640");
    expect(await events()).toBe(before + 1);
    expect(await eventsOf("AUDIT_PACK_EXPORTED")).toHaveLength(packsBefore + 1);
    expect(await eventsOf("AUDIT_PLAN_CHANGED")).toHaveLength(planChangesBefore);
    const log = await listPackLog(pack.plan.year);
    expect(log[0].detail).toContain("1 signed-off Workpaper");
  });

  it("the pack carries each entry's planned quarter (#683)", async () => {
    const { planId } = await approvedPlan(["DRAFT", "DRAFT"]);
    const first = await prisma.auditPlanEntry.findFirstOrThrow({ where: { planId }, orderBy: { createdAt: "asc" }, include: { system: true } });
    await prisma.auditPlanEntry.update({ where: { id: first.id }, data: { plannedQuarter: 3 } });
    const result = await exportAs(planId, ia, { workpaperIds: [] });
    const entries = result.json.pack.plan.entries as { name: string; plannedQuarter: number | null }[];
    expect(entries.find((e) => e.name === first.system!.name)!.plannedQuarter).toBe(3);
    expect(entries.find((e) => e.name !== first.system!.name)!.plannedQuarter).toBeNull();
  });

  it("the log reads packs by their action and keeps to its year, so an override that starts like a pack is left out", async () => {
    const first = await approvedPlan(["DRAFT"]);
    const second = await approvedPlan(["DRAFT"]);
    for (const plan of [first, second]) expect((await exportAs(plan.planId, ia, { workpaperIds: [] })).status).toBe(200);
    const year = (await prisma.auditPlan.findUniqueOrThrow({ where: { id: first.planId } })).year;
    const override = await prisma.changeEvent.create({
      data: { systemId: null, action: "AUDIT_PLAN_CHANGED", detail: `Audit Plan ${year}, revision 1: moved X from score rank 3 to rank 1. Reason: export pack built with 0 signed-off Workpapers`, actorId: ia },
    });
    const log = await listPackLog(year);
    expect(log.map((row) => row.id)).not.toContain(override.id);
    const mine = (await eventsOf("AUDIT_PACK_EXPORTED")).filter((event) => event.detail.startsWith(`Audit Plan ${year}, `));
    expect(mine.length).toBeGreaterThan(0);
    expect(log.map((row) => row.id)).toEqual(expect.arrayContaining(mine.map((event) => event.id)));
    expect(log.every((row) => row.detail.startsWith(`Audit Plan ${year}, revision `))).toBe(true);
  });

  it("a pack of the plan alone is allowed", async () => {
    const { planId } = await approvedPlan(["DRAFT"]);
    const result = await exportAs(planId, ia, { workpaperIds: [] });
    expect(result.status).toBe(200);
    expect(result.json.pack.workpapers).toEqual([]);
  });

  it("refuses a plan that is not approved, and records nothing", async () => {
    const created = await createPlan(requestAs(ia, "/api/audit-plans", { method: "POST", body: { year: nextYear++, capacity: 3 } }));
    const planId = (await created.json()).plan.id as string;
    const before = await events();
    expect((await exportAs(planId, ia, { workpaperIds: [] })).status).toBe(409);
    expect(await events()).toBe(before);
  });

  it("refuses a Workpaper that is not signed off", async () => {
    const { planId, workpaperIds } = await approvedPlan(["DRAFT"]);
    const before = await events();
    expect((await exportAs(planId, ia, { workpaperIds })).status).toBe(409);
    expect(await events()).toBe(before);
  });

  it("refuses a signed-off Workpaper of another plan's audit, and an unknown one", async () => {
    const mine = await approvedPlan(["SIGNED_OFF"]);
    const other = await approvedPlan(["SIGNED_OFF"]);
    const before = await events();
    const foreign = await exportAs(mine.planId, ia, { workpaperIds: [other.workpaperIds[0]] });
    expect(foreign.status).toBe(400);
    expect(JSON.stringify(foreign.json)).not.toContain("Scope of the audit");
    expect((await exportAs(mine.planId, ia, { workpaperIds: ["no-such-workpaper"] })).status).toBe(400);
    expect(await events()).toBe(before);
  });

  it("validates the body and the plan id", async () => {
    const { planId } = await approvedPlan(["DRAFT"]);
    expect((await exportAs(planId, ia, {})).status).toBe(400);
    expect((await exportAs(planId, ia, { workpaperIds: [], purpose: "Nope" })).status).toBe(400);
    expect((await exportAs(planId, ia, { workpaperIds: [], recipient: "x".repeat(201) })).status).toBe(400);
    expect((await exportAs("no-such-plan", ia, { workpaperIds: [] })).status).toBe(404);
  });

  it("an audit linked in another plan is still a choice to link; one linked in this plan is not", async () => {
    const mine = await approvedPlan(["DRAFT"]);
    const other = await approvedPlan(["DRAFT"]);
    const linked = async (planId: string) => (await prisma.auditPlanEntry.findFirstOrThrow({ where: { planId } })).internalAuditId!;
    const inMine = await linked(mine.planId);
    const inOther = await linked(other.planId);
    const ids = (await listLinkableAudits(mine.planId)).map((a) => a.id);
    expect(ids).toContain(inOther);
    expect(ids).not.toContain(inMine);
  });
});
