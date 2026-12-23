import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { createCheckUpScenario, ALL_ROLES } from "@/test/check-up-fixtures";
import { scoreFromPoints } from "@/lib/audit-plan-rules";
import { loadAuditPlan } from "@/lib/audit-plans";
import { getAuditPlanTasks } from "@/lib/audit-plan-tasks";
import { GET as listPlans, POST as createPlan } from "../route";
import { GET as getPlan, PATCH as patchPlan } from "../[id]/route";
import { POST as addEntries } from "../[id]/entries/route";
import { DELETE as removeEntry } from "../[id]/entries/[entryId]/route";
import { PUT as putOverride } from "../[id]/entries/[entryId]/override/route";
import { PUT as putQuarter } from "../[id]/entries/[entryId]/quarter/route";
import { POST as entryAudit } from "../[id]/entries/[entryId]/audit/route";
import { POST as submit } from "../[id]/submit/route";
import { POST as approve } from "../[id]/approve/route";
import { POST as sendBack } from "../[id]/return/route";
import { POST as revise } from "../[id]/revisions/route";

/**
 * Audit Plans, slice 1 (#638): the annual plan, the ranking, overrides, Admin approval, revisions and starting audits from an approved plan,
 * against real Postgres with `Test 638 …` fixtures only (CI's database is migrated, not seeded). Every test plans a year of its own from 2060 on (a counter), so
 * no real plan is likely met; `afterAll` removes only the plans this suite's own fixture users created.
 */

type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;
let nextYear = 2060;
const newYear = () => nextYear++;

describe("Audit Plans (#638)", () => {
  let s: Scenario;
  let ia: string;
  let admin: string;
  let sysCritical: string; // score 70
  let sysHigh: string; // 62
  let sysLow: string; // 38
  let sysAudited: string; // like Low, but with a closed audit of its own
  const unclassified = () => s.systemId; // 54
  const boundaryIds: string[] = [];

  const call = async (handler: (...args: never[]) => Promise<Response>, userId: string | null, url: string, params: Record<string, string>, method = "POST", body?: unknown) => {
    const response = await (handler as (r: NextRequest, c: never) => Promise<Response>)(requestAs(userId, url, { method, body }), ctx(params));
    return { status: response.status, json: await response.json().catch(() => ({})) };
  };
  const create = async (year: number, capacity?: number, userId: string | null = ia) => {
    const response = await createPlan(requestAs(userId, "/api/audit-plans", { method: "POST", body: { year, ...(capacity && { capacity }) } }));
    return { status: response.status, json: await response.json() };
  };
  const add = (id: string, entries: { kind: string; id: string }[], userId: string | null = ia) => call(addEntries, userId, `/api/audit-plans/${id}/entries`, { id }, "POST", { entries });
  const sysEntries = (...ids: string[]) => ids.map((id) => ({ kind: "SYSTEM", id }));
  const act = (handler: (...args: never[]) => Promise<Response>, name: string, userId: string | null, id: string, body?: unknown) => call(handler, userId, `/api/audit-plans/${id}/${name}`, { id }, "POST", body);
  const plan = async (id: string) => (await loadAuditPlan(id))!;
  const entryOf = async (id: string, subjectId: string) => (await plan(id)).entries.find((e) => e.subjectId === subjectId)!;
  const setOverride = (id: string, entryId: string, body: unknown, userId: string | null = ia) =>
    call(putOverride, userId, `/api/audit-plans/${id}/entries/${entryId}/override`, { id, entryId }, "PUT", body);
  const setQuarter = (id: string, entryId: string, body: unknown, userId: string | null = ia) =>
    call(putQuarter, userId, `/api/audit-plans/${id}/entries/${entryId}/quarter`, { id, entryId }, "PUT", body);
  const storedQuarter = async (entryId: string) => (await prisma.auditPlanEntry.findUniqueOrThrow({ where: { id: entryId }, select: { plannedQuarter: true } })).plannedQuarter;
  const planEvents = () => prisma.changeEvent.count({ where: { action: "AUDIT_PLAN_CHANGED", actorId: { in: Object.values(s.roleUser) } } });
  const dbCounts = async (id: string) => ({
    entries: await prisma.auditPlanEntry.count({ where: { planId: id } }),
    overrides: await prisma.auditPlanOverride.count({ where: { entry: { planId: id } } }),
    plan: await prisma.auditPlan.findUniqueOrThrow({ where: { id }, select: { status: true, capacity: true, approvedAt: true, returnReason: true } }),
  });
  async function approved(year: number, systems: string[], capacity = 8) {
    const created = await create(year, capacity);
    const id = created.json.plan.id as string;
    expect((await add(id, sysEntries(...systems))).status).toBe(201);
    expect((await act(submit, "submit", ia, id)).status).toBe(200);
    expect((await act(approve, "approve", admin, id)).status).toBe(200);
    return id;
  }

  beforeAll(async () => {
    s = await createCheckUpScenario("638", { systemControls: 2, organizationControls: 1 });
    ia = s.roleUser.INTERNAL_AUDITOR;
    admin = s.roleUser.ADMIN;
    const mk = async (label: string, level: "LOW" | "HIGH" | "CRITICAL") =>
      (await prisma.system.create({ data: { name: `Test 638 ${label} ${s.suffix}`, ownerId: s.systemOwner, integrityImpactLevel: level, availabilityImpactLevel: level } })).id;
    sysCritical = await mk("Critical", "CRITICAL");
    sysHigh = await mk("High", "HIGH");
    sysLow = await mk("Low", "LOW");
    sysAudited = await mk("Audited", "LOW");
  });

  afterAll(async () => {
    // Only the plans this suite made: the ones its own fixture users created.
    await prisma.auditPlan.deleteMany({ where: { createdById: { in: Object.values(s.roleUser) } } });
    await prisma.changeEvent.deleteMany({ where: { action: "AUDIT_PLAN_CHANGED", actorId: { in: [...Object.values(s.roleUser), s.secondAuditor] } } });
    await prisma.complianceBoundary.deleteMany({ where: { id: { in: boundaryIds } } });
    await s.cleanup();
  });

  it("scores from parts, ranks by score, and a score is reproducible from its parts", async () => {
    const id = (await create(newYear())).json.plan.id as string;
    expect((await add(id, sysEntries(sysLow, sysCritical, unclassified(), sysHigh))).status).toBe(201);
    const detail = await plan(id);
    expect(detail.entries.map((e) => e.subjectId)).toEqual([sysCritical, sysHigh, unclassified(), sysLow]);
    expect(detail.entries.map((e) => e.parts.score)).toEqual([70, 62, 54, 38]);
    for (const entry of detail.entries) expect(scoreFromPoints(entry.parts)).toBe(entry.parts.score);
    expect(detail.entries.find((e) => e.subjectId === sysLow)!.parts).toMatchObject({ criticality: 1, openNonconformities: 0, lastAuditedOn: null, monthsSinceAudit: null });
  });

  it("counts the last closed audit in the score", async () => {
    const id = (await create(newYear())).json.plan.id as string;
    await add(id, sysEntries(sysAudited));
    const before = (await entryOf(id, sysAudited)).parts.score;
    const audit = await prisma.internalAudit.create({
      data: { title: `Test 638 closed ${s.suffix}`, dueDate: new Date("2025-12-20"), status: "CLOSED", closedAt: new Date("2026-06-20T00:00:00.000Z"), createdById: ia, systems: { create: [{ systemId: sysAudited }] } },
    });
    expect(audit.id).toBeTruthy();
    const after = (await entryOf(id, sysAudited)).parts;
    expect(after.lastAuditedOn).toBe("2026-06-20");
    expect(after.monthPoints).toBeLessThan(30);
    expect(after.score).toBeLessThan(before);
  });

  it("one plan per year", async () => {
    const year = newYear();
    expect((await create(year)).status).toBe(201);
    expect((await create(year)).status).toBe(409);
    expect(await prisma.auditPlan.count({ where: { year } })).toBe(1);
  });

  it("refuses a missing subject, a duplicate and a Per-System Control, and adds nothing", async () => {
    const id = (await create(newYear())).json.plan.id as string;
    await add(id, sysEntries(sysLow));
    expect((await add(id, sysEntries(sysLow))).status).toBeGreaterThanOrEqual(400);
    expect((await add(id, sysEntries("no-such-system"))).status).toBeGreaterThanOrEqual(400);
    expect((await add(id, [{ kind: "CONTROL", id: s.systemControls[0].id }])).status).toBeGreaterThanOrEqual(400);
    expect((await dbCounts(id)).entries).toBe(1);
    expect((await add(id, [{ kind: "CONTROL", id: s.organizationControls[0].id }])).status).toBe(201);
  });

  describe("who may do what", () => {
    it("only an Internal Auditor creates a plan; every other role and no user is refused and nothing is created", async () => {
      const year = newYear();
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) expect((await create(year, 3, s.roleUser[role])).status).toBe(403);
      expect((await create(year, 3, null)).status).toBe(401);
      expect(await prisma.auditPlan.count({ where: { year } })).toBe(0);
    });

    it("only Internal Auditors and Admins read a plan", async () => {
      const id = (await create(newYear(), 3)).json.plan.id as string;
      for (const role of ALL_ROLES) {
        const list = await listPlans(requestAs(s.roleUser[role], "/api/audit-plans"));
        const one = await call(getPlan, s.roleUser[role], `/api/audit-plans/${id}`, { id }, "GET");
        const allowed = role === "INTERNAL_AUDITOR" || role === "ADMIN";
        expect(list.status).toBe(allowed ? 200 : 403);
        expect(one.status).toBe(allowed ? 200 : 403);
      }
      expect((await call(getPlan, null, `/api/audit-plans/${id}`, { id }, "GET")).status).toBe(401);
      expect((await call(getPlan, ia, "/api/audit-plans/nope", { id: "nope" }, "GET")).status).toBe(404);
    });

    it("a non-Internal-Auditor can't draft, edit or submit, and the plan is unchanged", async () => {
      const id = (await create(newYear(), 5)).json.plan.id as string;
      await add(id, sysEntries(sysLow));
      const before = await dbCounts(id);
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) {
        const user = s.roleUser[role];
        expect((await add(id, sysEntries(sysHigh), user)).status).toBe(403);
        expect((await call(patchPlan, user, `/api/audit-plans/${id}`, { id }, "PATCH", { capacity: 2 })).status).toBe(403);
        expect((await act(submit, "submit", user, id)).status).toBe(403);
      }
      expect(await dbCounts(id)).toEqual(before);
    });

    it("a Compliance Manager (and every role but an Admin) can't approve or send back; nothing changes", async () => {
      const id = (await create(newYear(), 2)).json.plan.id as string;
      await add(id, sysEntries(sysLow));
      await act(submit, "submit", ia, id);
      const before = await dbCounts(id);
      for (const role of ALL_ROLES.filter((r) => r !== "ADMIN")) {
        expect((await act(approve, "approve", s.roleUser[role], id)).status).toBe(403);
        expect((await act(sendBack, "return", s.roleUser[role], id, { reason: "no" })).status).toBe(403);
      }
      expect((await act(approve, "approve", null, id)).status).toBe(401);
      expect(await dbCounts(id)).toEqual(before);
      expect(before.plan.status).toBe("SUBMITTED");
    });

    it("a deactivated Admin can't approve", async () => {
      const id = (await create(newYear(), 2)).json.plan.id as string;
      await add(id, sysEntries(sysLow));
      await act(submit, "submit", ia, id);
      const gone = await prisma.user.create({ data: { email: `test-638-gone-${s.suffix}@example.com`, name: "Test 638 gone", role: "ADMIN", deactivatedAt: new Date() } });
      try {
        expect((await act(approve, "approve", gone.id, id)).status).toBe(401);
        expect((await dbCounts(id)).plan.status).toBe("SUBMITTED");
      } finally {
        await prisma.user.delete({ where: { id: gone.id } });
      }
    });

    it("a draft can't be approved and an empty plan can't be submitted", async () => {
      const id = (await create(newYear(), 2)).json.plan.id as string;
      expect((await act(submit, "submit", ia, id)).status).toBe(400);
      expect((await act(approve, "approve", admin, id)).status).toBe(409);
      expect((await dbCounts(id)).plan.status).toBe("DRAFT");
    });
  });

  describe("overrides", () => {
    it("need a reason, move the entry, and keep every change in history", async () => {
      const id = (await create(newYear(), 8)).json.plan.id as string;
      await add(id, sysEntries(sysCritical, sysHigh, sysLow));
      const low = await entryOf(id, sysLow);
      expect(low.rank).toBe(3);

      const before = await dbCounts(id);
      expect((await setOverride(id, low.id, { rank: 1 })).status).toBe(400);
      expect((await setOverride(id, low.id, { rank: 1, reason: "   " })).status).toBe(400);
      expect((await setOverride(id, low.id, { rank: 1, reason: "x" }, admin)).status).toBe(403);
      expect(await dbCounts(id)).toEqual(before);

      expect((await setOverride(id, low.id, { rank: 1, reason: "Regulator asked" })).status).toBe(200);
      let detail = await plan(id);
      expect(detail.entries.map((e) => e.subjectId)).toEqual([sysLow, sysCritical, sysHigh]);
      expect(detail.entries[0]).toMatchObject({ rank: 1, scoreRank: 3, override: { rank: 1, reason: "Regulator asked" } });
      expect(detail.entries[0].parts.score).toBe(38); // an override never touches the score

      expect((await setOverride(id, low.id, { rank: 2, reason: "Second thoughts" })).status).toBe(200);
      expect((await setOverride(id, low.id, { rank: null, reason: "Back to the score" })).status).toBe(200);
      detail = await plan(id);
      expect(detail.entries.map((e) => e.subjectId)).toEqual([sysCritical, sysHigh, sysLow]);
      const history = detail.entries.find((e) => e.subjectId === sysLow)!.overrideHistory;
      expect(history.map((h) => [h.rank, h.reason])).toEqual([
        [1, "Regulator asked"],
        [2, "Second thoughts"],
        [null, "Back to the score"],
      ]);
      expect(await prisma.auditPlanOverride.count({ where: { entryId: low.id } })).toBe(3);
    });

    it("refuses a rank already held by another entry's override, and changes nothing", async () => {
      const id = (await create(newYear(), 1)).json.plan.id as string;
      await add(id, sysEntries(sysCritical, sysHigh, sysLow));
      const high = await entryOf(id, sysHigh);
      const low = await entryOf(id, sysLow);
      expect((await setOverride(id, low.id, { rank: 1, reason: "First" })).status).toBe(200);
      const before = await dbCounts(id);
      const refused = await setOverride(id, high.id, { rank: 1, reason: "Also first" });
      expect(refused.status).toBe(409);
      expect(refused.json.error).toContain(`Test 638 Low`);
      expect(refused.json.error).toMatch(/Move or remove that override first/);
      expect(await dbCounts(id)).toEqual(before);
      expect((await entryOf(id, sysHigh)).override).toBeNull();
      // Once the holder lets go, the rank is free.
      expect((await setOverride(id, low.id, { rank: null, reason: "Released" })).status).toBe(200);
      expect((await setOverride(id, high.id, { rank: 1, reason: "Now first" })).status).toBe(200);
      expect((await plan(id)).entries[0].subjectId).toBe(sysHigh);
    });

    it("refuses a rank outside the plan and removing an override that isn't there", async () => {
      const id = (await create(newYear(), 8)).json.plan.id as string;
      await add(id, sysEntries(sysHigh, sysLow));
      const high = await entryOf(id, sysHigh);
      const before = await dbCounts(id);
      expect((await setOverride(id, high.id, { rank: 99, reason: "x" })).status).toBeGreaterThanOrEqual(400);
      expect((await setOverride(id, high.id, { rank: null, reason: "x" })).status).toBe(400);
      expect(await dbCounts(id)).toEqual(before);
    });
  });

  describe("planned quarter (#683)", () => {
    async function draft(systems = [sysHigh, sysLow]) {
      const id = (await create(newYear(), 8)).json.plan.id as string;
      expect((await add(id, sysEntries(...systems))).status).toBe(201);
      return { id, high: (await entryOf(id, sysHigh)).id };
    }

    it("is set, changed and cleared, with one Change Event for each real change and none for a no-op", async () => {
      const { id, high } = await draft();
      let events = await planEvents();
      expect((await entryOf(id, sysHigh)).plannedQuarter).toBeNull();
      expect((await setQuarter(id, high, { quarter: null })).status).toBe(200);
      expect(await planEvents()).toBe(events);
      for (const quarter of [2, 4, null]) {
        const result = await setQuarter(id, high, { quarter });
        expect(result.status).toBe(200);
        expect(result.json.plan.entries.find((e: { id: string }) => e.id === high).plannedQuarter).toBe(quarter);
        expect(await storedQuarter(high)).toBe(quarter);
        expect(await planEvents()).toBe(++events);
        expect((await setQuarter(id, high, { quarter })).status).toBe(200);
        expect(await planEvents()).toBe(events);
      }
      const details = (await prisma.changeEvent.findMany({ where: { action: "AUDIT_PLAN_CHANGED", actorId: ia, detail: { contains: `Test 638 High ${s.suffix}` } }, orderBy: { createdAt: "asc" } })).map((e) => e.detail);
      expect(details.slice(-3)).toEqual([expect.stringContaining("for Q2"), expect.stringContaining("for Q4"), expect.stringContaining("removed the planned quarter")]);
    });

    it("is refused to every other role and to no user, and nothing changes", async () => {
      const { id, high } = await draft();
      expect((await setQuarter(id, high, { quarter: 1 })).status).toBe(200);
      const events = await planEvents();
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) expect((await setQuarter(id, high, { quarter: 3 }, s.roleUser[role])).status, role).toBe(403);
      expect((await setQuarter(id, high, { quarter: 3 }, null)).status).toBe(401);
      expect(await storedQuarter(high)).toBe(1);
      expect(await planEvents()).toBe(events);
    });

    it("refuses a bad body and an entry of another plan, and nothing changes", async () => {
      const { id, high } = await draft();
      const other = await draft();
      const events = await planEvents();
      for (const body of [{ quarter: 0 }, { quarter: 5 }, { quarter: 1.5 }, { quarter: "1" }, {}]) expect((await setQuarter(id, high, body)).status, JSON.stringify(body)).toBe(400);
      expect((await setQuarter(id, other.high, { quarter: 2 })).status).toBe(404);
      expect((await setQuarter("no-such-plan", high, { quarter: 2 })).status).toBe(404);
      expect(await storedQuarter(high)).toBeNull();
      expect(await storedQuarter(other.high)).toBeNull();
      expect(await planEvents()).toBe(events);
    });

    it("is frozen while submitted, approved and superseded, opens again when sent back, and a revision copies it", async () => {
      const { id, high } = await draft();
      const low = (await entryOf(id, sysLow)).id;
      expect((await setQuarter(id, high, { quarter: 2 })).status).toBe(200);
      const refused = async (planId: string, entryId: string, kept: number | null) => {
        const events = await planEvents();
        for (const quarter of [3, null]) expect((await setQuarter(planId, entryId, { quarter })).status).toBe(409);
        expect(await storedQuarter(entryId)).toBe(kept);
        expect(await planEvents()).toBe(events);
      };
      expect((await act(submit, "submit", ia, id)).status).toBe(200);
      await refused(id, high, 2);
      expect((await act(sendBack, "return", admin, id, { reason: "Plan the quarter" })).status).toBe(200);
      expect((await setQuarter(id, high, { quarter: 1 })).status).toBe(200);
      // One entry still has no quarter: submit and approve don't ask for it.
      expect((await act(submit, "submit", ia, id)).status).toBe(200);
      expect((await act(approve, "approve", admin, id)).status).toBe(200);
      await refused(id, high, 1);
      expect((await entryOf(id, sysHigh)).plannedQuarter).toBe(1);

      const second = (await act(revise, "revisions", ia, id)).json.plan.id as string;
      expect((await entryOf(second, sysHigh)).plannedQuarter).toBe(1);
      expect((await entryOf(second, sysLow)).plannedQuarter).toBeNull();
      expect((await act(submit, "submit", ia, second)).status).toBe(200);
      expect((await act(approve, "approve", admin, second)).status).toBe(200);
      await refused(id, high, 1);
      await refused(id, low, null);
      expect((await entryOf(id, sysHigh)).plannedQuarter).toBe(1);
    });
  });

  describe("approval and revisions", () => {
    it("freezes entries, scores and ranks; the approved plan can't be edited in place", async () => {
      const id = await approved(newYear(), [sysCritical, sysHigh, sysLow], 2);
      const detail = await plan(id);
      expect(detail.status).toBe("APPROVED");
      expect(detail.entries.map((e) => [e.subjectId, e.inPlan])).toEqual([
        [sysCritical, true],
        [sysHigh, true],
        [sysLow, false],
      ]);
      expect(detail.scoredAt).not.toBeNull();

      // The System changes after approval: the approved plan keeps the score it was approved with.
      await prisma.system.update({ where: { id: sysCritical }, data: { integrityImpactLevel: "LOW", availabilityImpactLevel: "LOW" } });
      try {
        expect((await entryOf(id, sysCritical)).parts.score).toBe(70);
      } finally {
        await prisma.system.update({ where: { id: sysCritical }, data: { integrityImpactLevel: "CRITICAL", availabilityImpactLevel: "CRITICAL" } });
      }

      const before = await dbCounts(id);
      const low = await entryOf(id, sysLow);
      expect((await add(id, sysEntries(unclassified()))).status).toBe(409);
      expect((await call(patchPlan, ia, `/api/audit-plans/${id}`, { id }, "PATCH", { capacity: 3 })).status).toBe(409);
      expect((await call(removeEntry, ia, `/api/audit-plans/${id}/entries/${low.id}`, { id, entryId: low.id }, "DELETE")).status).toBe(409);
      expect((await setOverride(id, low.id, { rank: 1, reason: "late" })).status).toBe(409);
      expect((await act(submit, "submit", ia, id)).status).toBe(409);
      expect((await act(approve, "approve", admin, id)).status).toBe(409);
      expect(await dbCounts(id)).toEqual(before);
    });

    it("send back needs a reason and returns the plan to the auditors, who edit and submit it again", async () => {
      const id = (await create(newYear(), 2)).json.plan.id as string;
      await add(id, sysEntries(sysHigh));
      await act(submit, "submit", ia, id);
      expect(await getAuditPlanTasks({ id: admin, role: "ADMIN" })).toEqual(expect.arrayContaining([expect.objectContaining({ href: `/audit-plans/${id}`, status: "Awaiting approval" })]));
      // Every Internal Auditor sees every returned plan, so look at this one only (#713).
      expect((await getAuditPlanTasks({ id: ia, role: "INTERNAL_AUDITOR" })).filter((row) => row.href === `/audit-plans/${id}`)).toEqual([]);

      expect((await act(sendBack, "return", admin, id, {})).status).toBe(400);
      expect((await act(sendBack, "return", admin, id, { reason: "  " })).status).toBe(400);
      expect((await dbCounts(id)).plan.status).toBe("SUBMITTED");
      expect((await act(sendBack, "return", admin, id, { reason: "Add the vendor System" })).status).toBe(200);
      expect((await dbCounts(id)).plan).toMatchObject({ status: "RETURNED", returnReason: "Add the vendor System" });

      expect(await getAuditPlanTasks({ id: ia, role: "INTERNAL_AUDITOR" })).toEqual(expect.arrayContaining([expect.objectContaining({ href: `/audit-plans/${id}`, status: "Sent back" })]));
      expect((await getAuditPlanTasks({ id: admin, role: "ADMIN" })).some((row) => row.href === `/audit-plans/${id}`)).toBe(false);

      expect((await add(id, sysEntries(sysLow))).status).toBe(201);
      expect((await act(submit, "submit", ia, id)).status).toBe(200);
      expect((await act(approve, "approve", admin, id)).status).toBe(200);
      expect((await getAuditPlanTasks({ id: admin, role: "ADMIN" })).some((row) => row.href === `/audit-plans/${id}`)).toBe(false);
    });

    it("only one of two concurrent decisions takes effect", async () => {
      const year = newYear();
      const id = (await create(year, 3)).json.plan.id as string;
      await add(id, sysEntries(sysHigh));
      await act(submit, "submit", ia, id);
      const results = await Promise.all([act(approve, "approve", admin, id), act(approve, "approve", admin, id), act(sendBack, "return", admin, id, { reason: "race" })]);
      const codes = results.map((r) => r.status);
      expect(codes.filter((code) => code === 200)).toHaveLength(1);
      expect(codes.filter((code) => code === 409)).toHaveLength(2);
      const final = (await dbCounts(id)).plan.status;
      expect(["APPROVED", "RETURNED"]).toContain(final);
      expect(await prisma.auditPlan.count({ where: { year, status: "APPROVED" } })).toBe(final === "APPROVED" ? 1 : 0);
    });

    it("a revision copies the plan, needs approval again, and supersedes the old one only when approved", async () => {
      const year = newYear();
      const first = await approved(year, [sysHigh, sysLow], 2);
      const low = await entryOf(first, sysLow);
      const frozenBefore = await prisma.auditPlanEntry.findMany({ where: { planId: first }, select: { id: true, frozen: true }, orderBy: { id: "asc" } });

      expect((await act(revise, "revisions", admin, first)).status).toBe(403);
      const made = await act(revise, "revisions", ia, first);
      expect(made.status).toBe(201);
      const second = made.json.plan.id as string;
      expect(made.json.plan).toMatchObject({ revision: 2, status: "DRAFT" });
      expect((await plan(second)).entries.map((e) => e.subjectId)).toEqual([sysHigh, sysLow]);
      // One open revision at a time, and the first stays approved meanwhile.
      expect((await act(revise, "revisions", ia, first)).status).toBe(409);
      expect((await dbCounts(first)).plan.status).toBe("APPROVED");

      // The revision is editable; the approved plan it came from is not.
      expect((await add(second, sysEntries(sysCritical))).status).toBe(201);
      const lowCopy = await entryOf(second, sysLow);
      expect((await setOverride(second, lowCopy.id, { rank: 1, reason: "Revised priority" })).status).toBe(200);
      expect((await setOverride(first, low.id, { rank: 1, reason: "in place" })).status).toBe(409);

      expect((await act(submit, "submit", ia, second)).status).toBe(200);
      expect((await act(approve, "approve", admin, second)).status).toBe(200);
      expect((await dbCounts(first)).plan.status).toBe("SUPERSEDED");
      expect((await dbCounts(second)).plan.status).toBe("APPROVED");
      expect(await prisma.auditPlan.count({ where: { year, status: "APPROVED" } })).toBe(1);
      // The superseded revision is kept as it was approved.
      expect(await prisma.auditPlanEntry.findMany({ where: { planId: first }, select: { id: true, frozen: true }, orderBy: { id: "asc" } })).toEqual(frozenBefore);
      expect((await plan(first)).revisions.map((r) => [r.revision, r.status])).toEqual([
        [2, "APPROVED"],
        [1, "SUPERSEDED"],
      ]);
      // A plan that isn't the year's approved one can't be revised.
      expect((await act(revise, "revisions", ia, first)).status).toBe(409);
    });
  });

  describe("starting audits from the approved plan", () => {
    it("starts or links an Internal Audit only for an entry inside the plan, once", async () => {
      const id = await approved(newYear(), [sysCritical, sysHigh, sysLow], 2);
      const top = await entryOf(id, sysCritical);
      const out = await entryOf(id, sysLow);
      const url = (entryId: string) => `/api/audit-plans/${id}/entries/${entryId}/audit`;
      const start = (entryId: string, userId: string | null, body: unknown) => call(entryAudit, userId, url(entryId), { id, entryId }, "POST", body);
      const due = "2099-01-31";

      expect((await start(top.id, admin, { action: "start", dueDate: due, controlIds: [s.systemControls[0].id] })).status).toBe(403);
      expect((await start(top.id, ia, { action: "start" })).status).toBe(400);
      expect((await start(out.id, ia, { action: "start", dueDate: due, controlIds: [s.systemControls[0].id] })).status).toBe(409);
      expect(await prisma.auditPlanEntry.count({ where: { planId: id, internalAuditId: { not: null } } })).toBe(0);

      const started = await start(top.id, ia, { action: "start", dueDate: due, controlIds: [s.systemControls[0].id] });
      expect(started.status).toBe(201);
      const audit = await prisma.internalAudit.findUniqueOrThrow({ where: { id: started.json.internalAuditId }, include: { systems: true } });
      expect(audit.status).toBe("DRAFT");
      expect(audit.systems.map((x) => x.systemId)).toEqual([sysCritical]);
      expect((await entryOf(id, sysCritical)).internalAudit?.id).toBe(audit.id);
      // Once only.
      expect((await start(top.id, ia, { action: "start", dueDate: due, controlIds: [s.systemControls[0].id] })).status).toBe(409);
      expect(await prisma.internalAudit.count({ where: { title: audit.title } })).toBe(1);

      // Link an existing audit to the other in-plan entry.
      const high = await entryOf(id, sysHigh);
      expect((await start(high.id, ia, { action: "link", internalAuditId: "nope" })).status).toBeGreaterThanOrEqual(400);
      expect((await start(high.id, ia, { action: "link", internalAuditId: s.auditId })).status).toBe(200);
      expect((await entryOf(id, sysHigh)).internalAudit?.id).toBe(s.auditId);
      expect((await start(out.id, ia, { action: "link", internalAuditId: s.auditId })).status).toBe(409);
    });

    it("an unapproved plan starts nothing", async () => {
      const id = (await create(newYear(), 2)).json.plan.id as string;
      await add(id, sysEntries(sysHigh));
      const entry = await entryOf(id, sysHigh);
      const response = await call(entryAudit, ia, `/api/audit-plans/${id}/entries/${entry.id}/audit`, { id, entryId: entry.id }, "POST", { action: "link", internalAuditId: s.auditId });
      expect(response.status).toBe(409);
      expect((await dbCounts(id)).entries).toBe(1);
      expect(await prisma.auditPlanEntry.count({ where: { planId: id, internalAuditId: { not: null } } })).toBe(0);
    });
  });

  it("logs each write as an Audit Plan Change Event with the actor", async () => {
    const before = await prisma.changeEvent.count({ where: { action: "AUDIT_PLAN_CHANGED", actorId: ia } });
    await create(newYear(), 2);
    expect(await prisma.changeEvent.count({ where: { action: "AUDIT_PLAN_CHANGED", actorId: ia } })).toBe(before + 1);
  });
});
