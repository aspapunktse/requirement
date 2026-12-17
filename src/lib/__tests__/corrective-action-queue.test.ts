import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { decideRevision, submitRevision } from "@/lib/corrective-action-revisions";
import { getCorrectiveActionTasks } from "@/lib/corrective-action-tasks";
import { loadCorrectiveActionQueue, type CorrectiveActionQueueItem } from "@/lib/corrective-action-queue";
import { auditTeamReason, correctiveActionLane } from "@/lib/corrective-action-rules";

/**
 * The Corrective Action queue loader (#595): each lane, both scopes, paused, needs reassignment, the order inside a lane and who sees
 * what, against real Postgres. Fixtures only (CI's database is migrated, not seeded). The queue of an Internal Auditor holds every
 * action in the database, other test files' included, so each assertion narrows to this file's own action ids first.
 */

const GOOD = { description: "Enabled the control end to end", references: [{ url: "https://example.com/proof", note: "build 42" }] };
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);
type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;

describe("loadCorrectiveActionQueue (#595)", () => {
  let s: Scenario;
  let p: Scenario;
  let bso: string;
  let ghost: string;
  let pausedBso: string;
  const ids: Record<string, string> = {};
  const created: string[] = [];
  const pool = { system: [] as Scenario["checkUps"], organization: [] as Scenario["checkUps"] };
  const auditor = () => ({ id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" as const });
  const as = (id: string, role: UserRole) => ({ id, role });
  const mine = () => new Set(created);
  const queueOf = async (user: { id: string; role: UserRole }) => {
    const queue = await loadCorrectiveActionQueue(user);
    return { scope: queue.scope, items: queue.items.filter((item) => mine().has(item.id)), all: queue.items };
  };
  const laneOf = (items: CorrectiveActionQueueItem[], key: string) => items.find((item) => item.id === ids[key])?.lane;
  const namesOf = (items: CorrectiveActionQueueItem[]) => Object.keys(ids).filter((key) => items.some((item) => item.id === ids[key])).sort();

  /** A Nonconformity's action in `scenario`, with the assignee and due date this test wants (the recipient by default is not assigned). */
  async function make(key: string, scenario: Scenario, scope: "system" | "organization", data: { assigneeId: string | null; dueDate: Date | null }) {
    const checkUp = (scenario === s ? pool : poolOf(scenario))[scope].pop()!;
    await scenario.answer(checkUp.id, scope === "system" ? scenario.systemOwner : scenario.controlOwner);
    await evaluateCheckUp(checkUp.id, { id: scenario.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" }, { outcome: "NONCONFORMITY", comment: "Broken" });
    const action = await prisma.correctiveAction.update({ where: { checkUpId: checkUp.id }, data });
    created.push(action.id);
    ids[key] = action.id;
    return action.id;
  }
  const pausedPool = { system: [] as Scenario["checkUps"], organization: [] as Scenario["checkUps"] };
  const poolOf = (scenario: Scenario) => (scenario === p ? pausedPool : pool);

  beforeAll(async () => {
    s = await createCheckUpScenario("595-queue", { systemControls: 10, organizationControls: 4 });
    p = await createCheckUpScenario("595-paused", { systemControls: 3, organizationControls: 1 });
    for (const [scenario, target] of [[s, pool], [p, pausedPool]] as const) {
      target.system = scenario.checkUps.filter((c) => c.target.kind === "system");
      target.organization = scenario.checkUps.filter((c) => c.target.kind === "organization");
    }
    const makeUser = async (label: string, role: UserRole) => (await prisma.user.create({ data: { email: `test-595-queue-${label}-${s.suffix}@example.com`, name: `Test 595 queue ${label}`, role } })).id;
    bso = await makeUser("bso", "VIEWER");
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
    pausedBso = await makeUser("paused-bso", "VIEWER");
    await prisma.system.update({ where: { id: p.systemId }, data: { businessSystemOwnerId: pausedBso } });
    ghost = await makeUser("ghost", "REVIEWER");

    const viewer = s.roleUser.VIEWER;
    // To verify (a System and an Organization action), the second submitted by the Organization's assignee.
    await make("toVerifySystem", s, "system", { assigneeId: bso, dueDate: day(5) });
    await submitRevision(ids.toVerifySystem, as(bso, "VIEWER"), GOOD);
    await make("toVerifyOrg", s, "organization", { assigneeId: viewer, dueDate: day(6) });
    await submitRevision(ids.toVerifyOrg, as(viewer, "VIEWER"), GOOD);
    // Needs the audit team: unassigned, undated, and an assignee who can no longer take it.
    await make("unassigned", s, "system", { assigneeId: null, dueDate: day(7) });
    await make("noDueDate", s, "system", { assigneeId: bso, dueDate: null });
    await make("reassign", s, "system", { assigneeId: ghost, dueDate: day(8) });
    await prisma.user.update({ where: { id: ghost }, data: { deactivatedAt: new Date() } });
    // With the assignee: Open (later and earlier), overdue, Returned, and an Organization one.
    await make("openLate", s, "system", { assigneeId: bso, dueDate: day(20) });
    await make("openSoon", s, "system", { assigneeId: bso, dueDate: day(2) });
    await make("overdue", s, "system", { assigneeId: bso, dueDate: day(-3) });
    await make("returned", s, "system", { assigneeId: bso, dueDate: day(9) });
    await submitRevision(ids.returned, as(bso, "VIEWER"), GOOD);
    const [revision] = await prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: ids.returned } });
    await decideRevision(ids.returned, revision.id, as(s.secondAuditor, "INTERNAL_AUDITOR"), "RETURNED", "Not enough");
    await make("openOrg", s, "organization", { assigneeId: viewer, dueDate: day(4) });
    // Verified.
    await make("verified", s, "organization", { assigneeId: viewer, dueDate: day(-10) });
    await submitRevision(ids.verified, as(viewer, "VIEWER"), GOOD);
    const [done] = await prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: ids.verified } });
    await decideRevision(ids.verified, done.id, as(s.secondAuditor, "INTERNAL_AUDITOR"), "VERIFIED", "");

    // The pause fixtures sit on their own System, which only this file closes and reopens.
    await make("pausedOpen", p, "system", { assigneeId: pausedBso, dueDate: day(-2) });
    await make("pausedSubmitted", p, "system", { assigneeId: pausedBso, dueDate: day(3) });
    await submitRevision(ids.pausedSubmitted, as(pausedBso, "VIEWER"), GOOD);
    await make("pausedVerified", p, "system", { assigneeId: pausedBso, dueDate: day(3) });
    await submitRevision(ids.pausedVerified, as(pausedBso, "VIEWER"), GOOD);
    const [pv] = await prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: ids.pausedVerified } });
    await decideRevision(ids.pausedVerified, pv.id, as(p.secondAuditor, "INTERNAL_AUDITOR"), "VERIFIED", "");
    await make("pausedOrg", p, "organization", { assigneeId: p.roleUser.VIEWER, dueDate: day(3) });
  });

  afterAll(async () => {
    await prisma.system.update({ where: { id: p.systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await p.cleanup();
    await s.cleanup();
    await prisma.user.deleteMany({ where: { email: { startsWith: "test-595-queue-" } } });
  });

  it("derives the lane from stored status, needs-reassignment and the System's closure", () => {
    const base = { systemClosed: false, hasAssignee: true, needsReassignment: false, hasDueDate: true };
    expect(correctiveActionLane({ ...base, status: "VERIFIED", systemClosed: true })).toBe("VERIFIED");
    expect(correctiveActionLane({ ...base, status: "SUBMITTED", systemClosed: true })).toBe("PAUSED");
    expect(correctiveActionLane({ ...base, status: "SUBMITTED" })).toBe("TO_VERIFY");
    expect(correctiveActionLane({ ...base, status: "SUBMITTED", hasAssignee: false })).toBe("TO_VERIFY");
    expect(correctiveActionLane({ ...base, status: "OPEN", hasAssignee: false })).toBe("NEEDS_TEAM");
    expect(correctiveActionLane({ ...base, status: "RETURNED", hasDueDate: false })).toBe("NEEDS_TEAM");
    expect(correctiveActionLane({ ...base, status: "OPEN", needsReassignment: true })).toBe("NEEDS_TEAM");
    expect(correctiveActionLane({ ...base, status: "RETURNED" })).toBe("WITH_ASSIGNEE");
    expect(auditTeamReason({ hasAssignee: true, needsReassignment: true, hasDueDate: false })).toBe("NEEDS_REASSIGNMENT");
    expect(auditTeamReason({ hasAssignee: false, needsReassignment: false, hasDueDate: false })).toBe("UNASSIGNED");
    expect(auditTeamReason({ hasAssignee: true, needsReassignment: false, hasDueDate: false })).toBe("NO_DUE_DATE");
    expect(auditTeamReason({ hasAssignee: true, needsReassignment: false, hasDueDate: true })).toBeNull();
  });

  it("puts every action in exactly one lane, for an Internal Auditor who sees all of them, both scopes", async () => {
    const { scope, items } = await queueOf(auditor());
    expect(scope).toBe("all");
    expect(items).toHaveLength(created.length);
    expect(new Set(items.map((item) => item.id)).size).toBe(created.length);
    expect(laneOf(items, "toVerifySystem")).toBe("TO_VERIFY");
    expect(laneOf(items, "toVerifyOrg")).toBe("TO_VERIFY");
    for (const key of ["unassigned", "noDueDate", "reassign"]) expect(laneOf(items, key)).toBe("NEEDS_TEAM");
    for (const key of ["openLate", "openSoon", "overdue", "returned", "openOrg"]) expect(laneOf(items, key)).toBe("WITH_ASSIGNEE");
    expect(laneOf(items, "verified")).toBe("VERIFIED");
    expect(items.find((item) => item.id === ids.toVerifyOrg)?.target).toEqual({ kind: "organization" });
    expect(items.find((item) => item.id === ids.toVerifySystem)?.target).toEqual({ kind: "system", name: s.systemName });
    const reasons = Object.fromEntries(["unassigned", "noDueDate", "reassign", "openLate", "verified"].map((key) => [key, items.find((item) => item.id === ids[key])?.reason]));
    expect(reasons).toEqual({ unassigned: "UNASSIGNED", noDueDate: "NO_DUE_DATE", reassign: "NEEDS_REASSIGNMENT", openLate: null, verified: null });
    expect(items.find((item) => item.id === ids.reassign)?.needsReassignment).toBe(true);
    expect(items.find((item) => item.id === ids.reassign)?.assigneeName).toBe("Test 595 queue ghost");
  });

  it("sorts each lane overdue first, then by due date, undated last", async () => {
    const { items } = await queueOf(auditor());
    const inLane = (lane: string) =>
      items
        .filter((item) => item.lane === lane)
        .map((item) => Object.keys(ids).find((key) => ids[key] === item.id)!)
        .filter((key) => !key.startsWith("paused"));
    expect(inLane("WITH_ASSIGNEE")).toEqual(["overdue", "openSoon", "openOrg", "returned", "openLate"]);
    expect(items.find((item) => item.id === ids.overdue)?.overdue).toBe(true);
    expect(items.find((item) => item.id === ids.openSoon)?.overdue).toBe(false);
    // The lane order is the display order.
    const rank = ["TO_VERIFY", "NEEDS_TEAM", "WITH_ASSIGNEE", "PAUSED", "VERIFIED"];
    expect(items.map((item) => rank.indexOf(item.lane))).toEqual([...items.map((item) => rank.indexOf(item.lane))].sort((a, b) => a - b));
    // A Verified action is never overdue, whatever its date.
    expect(items.find((item) => item.id === ids.verified)?.overdue).toBe(false);
  });

  it("agrees with My tasks: the Internal Auditor's rows and the assignee's rows follow the lanes", async () => {
    const { items } = await queueOf(auditor());
    const auditTasks = (await getCorrectiveActionTasks(auditor())).filter((row) => created.some((id) => row.id.startsWith(`${id}:`)));
    for (const key of Object.keys(ids).filter((k) => !k.startsWith("paused"))) {
      const rows = auditTasks.filter((row) => row.id.startsWith(`${ids[key]}:`)).map((row) => row.status);
      const lane = laneOf(items, key);
      expect(rows.includes("To verify"), key).toBe(lane === "TO_VERIFY");
      const teamRows = rows.filter((status) => ["Needs reassignment", "Unassigned", "No due date"].includes(status));
      if (lane === "NEEDS_TEAM") expect(teamRows, key).toHaveLength(1);
      if (lane === "WITH_ASSIGNEE" || lane === "VERIFIED") expect(rows, key).toEqual([]);
    }
    expect(auditTasks.filter((row) => row.id.startsWith(`${ids.reassign}:`)).map((row) => row.status)).toEqual(["Needs reassignment"]);
    expect(auditTasks.filter((row) => row.id.startsWith(`${ids.unassigned}:`)).map((row) => row.status)).toEqual(["Unassigned"]);
    expect(auditTasks.filter((row) => row.id.startsWith(`${ids.noDueDate}:`)).map((row) => row.status)).toEqual(["No due date"]);
    // The assignee's own rows are exactly the With the assignee lane (Open, Overdue, Returned) and what waits for the audit team (Awaiting verification).
    for (const [userId, role] of [[bso, "VIEWER"], [s.roleUser.VIEWER, "VIEWER"]] as const) {
      const queue = (await queueOf(as(userId, role))).items;
      const taskRows = (await getCorrectiveActionTasks(as(userId, role))).filter((row) => created.some((id) => row.id.startsWith(`${id}:`)));
      for (const item of queue) {
        const rows = taskRows.filter((row) => row.id.startsWith(`${item.id}:`) && !row.id.endsWith(":follow")).map((row) => row.status);
        if (item.lane === "WITH_ASSIGNEE") expect(rows.length === 1 && ["Open", "Overdue", "Returned"].includes(rows[0])).toBe(true);
        if (item.lane === "TO_VERIFY") expect(rows).toEqual(["Awaiting verification"]);
        if (item.lane === "VERIFIED") expect(rows).toEqual([]);
      }
    }
  });

  it("shows an assignee exactly the actions they are the eligible assignee of, and nothing about the rest", async () => {
    const { scope, items, all } = await queueOf(as(bso, "VIEWER"));
    expect(scope).toBe("readable");
    expect(namesOf(items)).toEqual(["noDueDate", "openLate", "openSoon", "overdue", "returned", "toVerifySystem"]);
    // Nothing else is in the result, other test files' actions included, and its payload names no other action.
    expect(all.map((item) => item.id).sort()).toEqual(items.map((item) => item.id).sort());
    const payload = JSON.stringify(all);
    // No audit name for a reader who may not read Internal Audits (#589), in the items or anywhere in the payload.
    expect(items.every((item) => item.auditTitle === null)).toBe(true);
    expect(payload).not.toContain(s.auditTitle);
    for (const key of ["unassigned", "reassign", "toVerifyOrg", "openOrg", "verified", "pausedOpen"]) {
      expect(payload).not.toContain(ids[key]);
    }
    for (const checkUpOfOthers of await prisma.checkUp.findMany({ where: { correctiveAction: { id: { in: ["unassigned", "reassign", "toVerifyOrg", "openOrg", "verified"].map((key) => ids[key]) } } }, select: { control: { select: { code: true } } } })) {
      expect(payload).not.toContain(checkUpOfOthers.control.code);
    }
  });

  it("shows the target owner every action on their target, read-only, with the assignee who can no longer take it flagged", async () => {
    const owner = await queueOf(as(s.systemOwner, "SYSTEM_OWNER"));
    expect(owner.scope).toBe("readable");
    expect(namesOf(owner.items)).toEqual(["noDueDate", "openLate", "openSoon", "overdue", "reassign", "returned", "toVerifySystem", "unassigned"]);
    expect(owner.items.every((item) => item.auditTitle === null)).toBe(true);
    expect(JSON.stringify(owner.all)).not.toContain(s.auditTitle);
    expect(owner.items.find((item) => item.id === ids.reassign)).toMatchObject({ lane: "NEEDS_TEAM", needsReassignment: true });
    // The Control Owner follows the Organization findings, and no System one.
    const controlOwner = await queueOf(as(s.controlOwner, "RISK_OWNER"));
    expect(namesOf(controlOwner.items)).toEqual(["openOrg", "toVerifyOrg", "verified"]);
    expect(controlOwner.items.every((item) => item.target.kind === "organization")).toBe(true);
    // An Organization assignee sees theirs only.
    expect(namesOf((await queueOf(as(s.roleUser.VIEWER, "VIEWER"))).items)).toEqual(["openOrg", "toVerifyOrg", "verified"]);
  });

  it("shows an unrelated user and an assignee who can no longer take the action nothing: an empty queue, not an error", async () => {
    for (const [userId, role] of [[s.roleUser.ADMIN, "ADMIN"], [s.roleUser.COMPLIANCE_MANAGER, "COMPLIANCE_MANAGER"], [s.roleUser.REVIEWER, "REVIEWER"], [ghost, "REVIEWER"]] as const) {
      const queue = await loadCorrectiveActionQueue(as(userId, role));
      expect(queue).toEqual({ scope: "readable", items: [] });
    }
    // The second Internal Auditor sees all as well.
    expect((await queueOf(as(s.secondAuditor, "INTERNAL_AUDITOR"))).items).toHaveLength(created.length);
  });

  it("moves an assignee who loses access into Needs the audit team, and back when eligible again", async () => {
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: null } });
    try {
      const during = await queueOf(auditor());
      expect(laneOf(during.items, "openLate")).toBe("NEEDS_TEAM");
      expect(during.items.find((item) => item.id === ids.openLate)?.reason).toBe("NEEDS_REASSIGNMENT");
      // The former assignee no longer reads it.
      expect((await queueOf(as(bso, "VIEWER"))).items).toEqual([]);
    } finally {
      await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
    }
    expect(laneOf((await queueOf(auditor())).items, "openLate")).toBe("WITH_ASSIGNEE");
  });

  it("pauses the actions of a closed System in the Paused lane only, and resumes them with their due date when it is reopened", async () => {
    const before = await queueOf(auditor());
    expect(laneOf(before.items, "pausedOpen")).toBe("WITH_ASSIGNEE");
    expect(before.items.find((item) => item.id === ids.pausedOpen)?.overdue).toBe(true);
    await prisma.system.update({ where: { id: p.systemId }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    try {
      for (const user of [auditor(), as(pausedBso, "VIEWER"), as(p.systemOwner, "SYSTEM_OWNER")]) {
        const { items } = await queueOf(user);
        expect(laneOf(items, "pausedOpen")).toBe("PAUSED");
        expect(laneOf(items, "pausedSubmitted")).toBe("PAUSED");
        // Verified is final and never shown as paused; an Organization action never pauses.
        expect(laneOf(items, "pausedVerified")).toBe("VERIFIED");
        if (user.role === "INTERNAL_AUDITOR") expect(laneOf(items, "pausedOrg")).toBe("WITH_ASSIGNEE");
        // A paused action isn't in any other lane and has no clock running.
        expect(items.filter((item) => item.id === ids.pausedOpen)).toHaveLength(1);
        expect(items.find((item) => item.id === ids.pausedOpen)?.overdue).toBe(false);
      }
      // Paused actions have no My tasks row for anyone, as in the queue they aren't to verify or to do.
      const rows = (await getCorrectiveActionTasks(auditor())).filter((row) => row.id.startsWith(`${ids.pausedSubmitted}:`) || row.id.startsWith(`${ids.pausedOpen}:`));
      expect(rows).toEqual([]);
    } finally {
      await prisma.system.update({ where: { id: p.systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
    }
    const after = await queueOf(auditor());
    expect(laneOf(after.items, "pausedOpen")).toBe("WITH_ASSIGNEE");
    expect(laneOf(after.items, "pausedSubmitted")).toBe("TO_VERIFY");
    expect(after.items.find((item) => item.id === ids.pausedOpen)?.overdue).toBe(true);
  });
});
