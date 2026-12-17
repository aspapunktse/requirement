import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";
import { getCorrectiveActionDetail, listEligibleAssignees } from "@/lib/corrective-actions";
import { getCorrectiveActionTasks } from "@/lib/corrective-action-tasks";
import { POST as postEvaluation } from "@/app/api/check-ups/[id]/evaluation/route";
import { PATCH } from "../[id]/route";

/**
 * Assignment, due date and eligibility of Corrective Actions (#587, slice 2 of #547). Fixtures only (CI's database is
 * migrated, not seeded): every name and code carries this run's suffix.
 */

const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe("Corrective Action assignment (#587)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let systemPool: typeof s.checkUps;
  let organizationPool: typeof s.checkUps;
  const auditor = () => s.roleUser.INTERNAL_AUDITOR;
  /** Holds the System through its Business System Owner field only: a VIEWER, so no other path gives access. */
  let bso: string;
  let secondBso: string;
  let deactivated: string;
  const created: string[] = [];

  const patch = (actionId: string, body: unknown, userId: string | null = auditor()) =>
    PATCH(requestAs(`/api/corrective-actions/${actionId}`, userId, "PATCH", body), ctx(actionId));
  const read = (actionId: string) => prisma.correctiveAction.findUniqueOrThrow({ where: { id: actionId } });

  /** A new action on the next unused Check-up of a scope: answered, evaluated as Nonconformity, then cleared to a known state. */
  async function freshAction(scope: "system" | "organization", state: { assigneeId?: string | null; dueDate?: string | null } = {}) {
    const checkUp = (scope === "system" ? systemPool : organizationPool).pop()!;
    await s.answer(checkUp.id, scope === "system" ? s.systemOwner : s.controlOwner);
    const response = await postEvaluation(
      requestAs(`/api/check-ups/${checkUp.id}/evaluation`, auditor(), "POST", { outcome: "NONCONFORMITY", comment: "The control does not work" }),
      ctx(checkUp.id),
    );
    expect(response.status).toBe(201);
    const action = await prisma.correctiveAction.update({
      where: { checkUpId: checkUp.id },
      data: { assigneeId: state.assigneeId ?? null, dueDate: state.dueDate ? new Date(state.dueDate) : null },
    });
    created.push(action.id);
    return action.id;
  }

  const tasksFor = async (userId: string, role: UserRole, ids: string[]) =>
    (await getCorrectiveActionTasks({ id: userId, role })).filter((row) => ids.some((id) => row.id === `${id}:corrective-action`));

  beforeAll(async () => {
    s = await createCheckUpScenario("587", { systemControls: 24, organizationControls: 12 });
    systemPool = s.checkUps.filter((c) => c.target.kind === "system");
    organizationPool = s.checkUps.filter((c) => c.target.kind === "organization");
    const makeUser = async (label: string, role: UserRole) =>
      (await prisma.user.create({ data: { email: `test-587-${label}-${s.suffix}@example.com`, name: `Test 587 ${label}`, role } })).id;
    bso = await makeUser("bso", "VIEWER");
    secondBso = await makeUser("second-bso", "VIEWER");
    deactivated = await makeUser("deactivated", "VIEWER");
    await prisma.user.update({ where: { id: deactivated }, data: { deactivatedAt: new Date() } });
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
  });

  afterAll(async () => {
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await s.cleanup();
  });

  describe("an Internal Auditor assigns and sets the due date", () => {
    it("assigns, reassigns and unassigns a System finding, writing the action and its Change Events", async () => {
      const id = await freshAction("system");
      const events = () => prisma.changeEvent.findMany({ where: { action: "CORRECTIVE_ACTION_CHANGED", systemId: null, detail: { contains: s.suffix } }, orderBy: { createdAt: "asc" } });
      const before = (await events()).length;

      let response = await patch(id, { assigneeId: bso });
      expect(response.status).toBe(200);
      expect((await response.json()).correctiveAction).toMatchObject({ id, assigneeId: bso, dueDate: null });
      expect((await read(id)).assigneeId).toBe(bso);

      response = await patch(id, { assigneeId: s.systemOwner });
      expect(response.status).toBe(200);
      expect((await read(id)).assigneeId).toBe(s.systemOwner);

      response = await patch(id, { assigneeId: null });
      expect(response.status).toBe(200);
      expect((await read(id)).assigneeId).toBeNull();
      // PO decision 1a on #587: each change writes one System-less Change Event (#588), by the Internal Auditor, in the same transaction.
      const written = (await events()).slice(before);
      expect(written.map((event) => event.detail.split(":")[0])).toEqual(["Corrective Action assigned", "Corrective Action reassigned", "Corrective Action unassigned"]);
      expect(written.every((event) => event.actorId === auditor())).toBe(true);
      // Resending what is already there writes no event; a due date change writes one.
      expect((await patch(id, { assigneeId: null })).status).toBe(200);
      expect((await events()).length).toBe(before + 3);
      expect((await patch(id, { dueDate: day(12) })).status).toBe(200);
      expect((await patch(id, { dueDate: day(13) })).status).toBe(200);
      expect((await patch(id, { dueDate: null })).status).toBe(200);
      expect((await events()).slice(before + 3).map((event) => event.detail.split(":")[0])).toEqual([
        "Corrective Action due date set",
        "Corrective Action due date changed",
        "Corrective Action due date cleared",
      ]);
    });

    it("assigns an Organization finding to any active User who is not an Internal Auditor", async () => {
      const id = await freshAction("organization");
      expect((await patch(id, { assigneeId: s.roleUser.VIEWER })).status).toBe(200);
      expect((await read(id)).assigneeId).toBe(s.roleUser.VIEWER);
      expect((await patch(id, { assigneeId: s.roleUser.SYSTEM_OWNER })).status).toBe(200);
      expect((await read(id)).assigneeId).toBe(s.roleUser.SYSTEM_OWNER);
    });

    it("sets, changes and clears the due date, leaving the assignee alone", async () => {
      const id = await freshAction("system", { assigneeId: bso });
      let response = await patch(id, { dueDate: day(10) });
      expect(response.status).toBe(200);
      expect((await response.json()).correctiveAction).toMatchObject({ assigneeId: bso, dueDate: day(10) });
      expect((await patch(id, { dueDate: day(20) })).status).toBe(200);
      expect((await read(id)).dueDate?.toISOString().slice(0, 10)).toBe(day(20));
      response = await patch(id, { dueDate: null });
      expect(response.status).toBe(200);
      expect(await read(id)).toMatchObject({ assigneeId: bso, dueDate: null });
    });

    it("sets both in one write, and saving a date that has since passed unchanged is allowed", async () => {
      const id = await freshAction("system", { dueDate: day(-3) });
      expect((await patch(id, { assigneeId: bso, dueDate: day(-3) })).status).toBe(200);
      expect(await read(id)).toMatchObject({ assigneeId: bso });
      expect((await read(id)).dueDate?.toISOString().slice(0, 10)).toBe(day(-3));
    });
  });

  it("leaves a stale assignee alone: a due-date-only change and a resend of the same assignee both succeed", async () => {
    const id = await freshAction("organization", { assigneeId: deactivated });
    expect((await patch(id, { dueDate: day(8) })).status).toBe(200);
    expect((await patch(id, { assigneeId: deactivated, dueDate: day(9) })).status).toBe(200);
    expect(await read(id)).toMatchObject({ assigneeId: deactivated });
    expect((await read(id)).dueDate?.toISOString().slice(0, 10)).toBe(day(9));
    expect((await getCorrectiveActionDetail(id))!.needsReassignment).toBe(true);
    // Changing to a different ineligible assignee is still refused.
    expect((await patch(id, { assigneeId: s.secondAuditor })).status).toBe(400);
  });

  describe("refused writes change nothing", () => {
    it("refuses every role but the Internal Auditor with 403, and a request with no acting user with 401", async () => {
      const id = await freshAction("system", { assigneeId: bso, dueDate: day(5) });
      const before = await read(id);
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) {
        const response = await patch(id, { assigneeId: s.systemOwner, dueDate: day(9) }, s.roleUser[role]);
        expect(response.status, role).toBe(403);
      }
      expect((await patch(id, { assigneeId: s.systemOwner }, null)).status).toBe(401);
      expect(await read(id)).toEqual(before);
    });

    it("refuses a System finding's assignee who is deactivated, an Internal Auditor, without access or unknown, with 400", async () => {
      const id = await freshAction("system", { assigneeId: bso, dueDate: day(5) });
      const before = await read(id);
      for (const assigneeId of [deactivated, s.secondAuditor, auditor(), s.roleUser.VIEWER, s.roleUser.SYSTEM_OWNER, "no-such-user"]) {
        const response = await patch(id, { assigneeId, dueDate: day(9) });
        expect(response.status, assigneeId).toBe(400);
      }
      // The valid due date sent with the refused assignee was not written either.
      expect(await read(id)).toEqual(before);
    });

    it("refuses an Organization finding's assignee who is deactivated or an Internal Auditor", async () => {
      const id = await freshAction("organization", { assigneeId: s.roleUser.VIEWER });
      const before = await read(id);
      for (const assigneeId of [deactivated, s.secondAuditor]) expect((await patch(id, { assigneeId })).status).toBe(400);
      expect(await read(id)).toEqual(before);
    });

    it("refuses a malformed body, a past or impossible date, and an unknown action", async () => {
      const id = await freshAction("system", { assigneeId: bso });
      const before = await read(id);
      for (const body of [{}, { other: 1 }, { assigneeId: "" }, { assigneeId: 5 }, { dueDate: "tomorrow" }, { dueDate: "2026-02-30" }, { dueDate: 20261231 }, { dueDate: day(-1) }]) {
        expect((await patch(id, body)).status, JSON.stringify(body)).toBe(400);
      }
      expect((await patch(id, { assigneeId: bso })).status).toBe(200);
      expect((await patch("no-such-action", { assigneeId: bso })).status).toBe(404);
      expect(await read(id)).toMatchObject({ assigneeId: bso, dueDate: before.dueDate });
    });
  });

  describe("eligibility is computed from current state", () => {
    /** The assignee's queue and the audit team's flag for `id`. */
    async function state(id: string, assignee: { id: string; role: UserRole }) {
      const own = await tasksFor(assignee.id, assignee.role, [id]);
      const team = await tasksFor(auditor(), "INTERNAL_AUDITOR", [id]);
      const detail = (await getCorrectiveActionDetail(id))!;
      return { own, team, detail };
    }

    it("keeps an eligible assignee's action in their queue and out of the audit team's", async () => {
      const id = await freshAction("system", { assigneeId: bso, dueDate: day(10) });
      const { own, team, detail } = await state(id, { id: bso, role: "VIEWER" });
      expect(own).toHaveLength(1);
      expect(own[0]).toMatchObject({ kind: "Corrective Action", status: "Open", tone: "accent", href: `/corrective-actions?action=${id}` });
      expect(team).toHaveLength(0);
      expect(detail.needsReassignment).toBe(false);
    });

    it("drops the action from a deactivated assignee's queue, flags it, keeps the assignee, and restores it on reactivation", async () => {
      const assignee = await prisma.user.create({ data: { email: `test-587-leaver-${s.suffix}@example.com`, name: "Test 587 leaver", role: "VIEWER" } });
      const id = await freshAction("organization", { assigneeId: assignee.id, dueDate: day(10) });
      expect((await state(id, assignee)).own).toHaveLength(1);

      await prisma.user.update({ where: { id: assignee.id }, data: { deactivatedAt: new Date() } });
      let now = await state(id, assignee);
      expect(now.own).toHaveLength(0);
      expect(now.team).toHaveLength(1);
      expect(now.team[0]).toMatchObject({ status: "Needs reassignment", tone: "danger" });
      expect(now.detail).toMatchObject({ needsReassignment: true, assignee: { id: assignee.id } });
      expect((await read(id)).assigneeId).toBe(assignee.id);

      await prisma.user.update({ where: { id: assignee.id }, data: { deactivatedAt: null } });
      now = await state(id, assignee);
      expect(now.own).toHaveLength(1);
      expect(now.team).toHaveLength(0);
      expect(now.detail.needsReassignment).toBe(false);
    });

    it("drops and flags the action when the assignee becomes an Internal Auditor", async () => {
      const assignee = await prisma.user.create({ data: { email: `test-587-promoted-${s.suffix}@example.com`, name: "Test 587 promoted", role: "VIEWER" } });
      for (const scope of ["system", "organization"] as const) {
        // A System finding assigned to a User who sees the System through the Business System Owner field.
        const holder = scope === "system" ? bso : assignee.id;
        const id = await freshAction(scope, { assigneeId: holder, dueDate: day(10) });
        await prisma.user.update({ where: { id: holder }, data: { role: "INTERNAL_AUDITOR" } });
        const now = await state(id, { id: holder, role: "INTERNAL_AUDITOR" });
        // An Internal Auditor has the audit team's rows, never the assignee's: the flag is the proof.
        expect(now.team.map((row) => row.status)).toEqual(["Needs reassignment"]);
        expect(now.detail.needsReassignment).toBe(true);
        await prisma.user.update({ where: { id: holder }, data: { role: "VIEWER" } });
        expect((await state(id, { id: holder, role: "VIEWER" })).own).toHaveLength(1);
      }
    });

    it("drops and flags a System finding when the assignee loses access to the System", async () => {
      const id = await freshAction("system", { assigneeId: secondBso, dueDate: day(10) });
      // Not yet able to see the draft System.
      expect((await state(id, { id: secondBso, role: "VIEWER" })).detail.needsReassignment).toBe(true);
      await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: secondBso } });
      let now = await state(id, { id: secondBso, role: "VIEWER" });
      expect(now.own).toHaveLength(1);
      expect(now.detail.needsReassignment).toBe(false);

      await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
      now = await state(id, { id: secondBso, role: "VIEWER" });
      expect(now.own).toHaveLength(0);
      expect(now.team[0]).toMatchObject({ status: "Needs reassignment" });
      expect(now.detail.needsReassignment).toBe(true);
      expect((await read(id)).assigneeId).toBe(secondBso);
    });

    it("keeps an assignee who is still eligible when the System owner or the Control Owner changes, writing nothing", async () => {
      const systemAction = await freshAction("system", { assigneeId: bso, dueDate: day(10) });
      const organizationAction = await freshAction("organization", { assigneeId: s.roleUser.VIEWER, dueDate: day(10) });
      const before = [await read(systemAction), await read(organizationAction)];

      await prisma.system.update({ where: { id: s.systemId }, data: { ownerId: s.roleUser.ADMIN } });
      const checkUp = await prisma.checkUp.findFirstOrThrow({ where: { correctiveAction: { id: organizationAction } }, select: { control: { select: { id: true } } } });
      await prisma.control.update({ where: { id: checkUp.control.id }, data: { ownerId: s.roleUser.COMPLIANCE_MANAGER } });

      expect([await read(systemAction), await read(organizationAction)]).toEqual(before);
      expect((await state(systemAction, { id: bso, role: "VIEWER" })).own).toHaveLength(1);
      expect((await state(organizationAction, { id: s.roleUser.VIEWER, role: "VIEWER" })).own).toHaveLength(1);

      await prisma.system.update({ where: { id: s.systemId }, data: { ownerId: s.systemOwner } });
      await prisma.control.update({ where: { id: checkUp.control.id }, data: { ownerId: s.controlOwner } });
    });

    it("lists as assignable only the Users the write would accept", async () => {
      const forSystem = (await listEligibleAssignees(s.systemId)).map((user) => user.id);
      expect(forSystem).toContain(bso);
      expect(forSystem).toContain(s.systemOwner);
      expect(forSystem).toContain(s.roleUser.ADMIN);
      for (const excluded of [deactivated, s.secondAuditor, auditor(), s.roleUser.VIEWER, s.roleUser.SYSTEM_OWNER]) expect(forSystem).not.toContain(excluded);
      const forOrganization = (await listEligibleAssignees(null)).map((user) => user.id);
      expect(forOrganization).toContain(s.roleUser.VIEWER);
      for (const excluded of [deactivated, s.secondAuditor, auditor()]) expect(forOrganization).not.toContain(excluded);
    });
  });

  describe("My tasks", () => {
    it("shows the assignee their open action with the due date, and Overdue once it has passed", async () => {
      const dated = await freshAction("system", { assigneeId: bso, dueDate: day(7) });
      const overdue = await freshAction("system", { assigneeId: bso, dueDate: day(-2) });
      const undated = await freshAction("system", { assigneeId: bso });
      const rows = await tasksFor(bso, "VIEWER", [dated, overdue, undated]);
      const byId = (id: string) => rows.find((row) => row.id === `${id}:corrective-action`)!;
      expect(byId(dated)).toMatchObject({ status: "Open", tone: "accent" });
      expect(byId(dated).subtitle).toContain("due ");
      expect(byId(dated).subtitle).not.toContain("Overdue");
      expect(byId(overdue)).toMatchObject({ status: "Overdue", tone: "danger" });
      expect(byId(overdue).subtitle).toContain("Overdue");
      expect(byId(undated)).toMatchObject({ status: "Open" });
      expect(byId(undated).subtitle).toContain("no due date");
      // Nothing for a User it isn't assigned to.
      expect(await tasksFor(s.roleUser.ADMIN, "ADMIN", [dated, overdue, undated])).toHaveLength(0);
    });

    it("flags unassigned, undated and needs-reassignment actions to Internal Auditors, and nothing else", async () => {
      const unassigned = await freshAction("system", { dueDate: day(7) });
      const undated = await freshAction("system", { assigneeId: bso });
      const complete = await freshAction("organization", { assigneeId: s.roleUser.VIEWER, dueDate: day(7) });
      const stale = await freshAction("organization", { assigneeId: deactivated, dueDate: day(7) });
      const rows = await tasksFor(auditor(), "INTERNAL_AUDITOR", [unassigned, undated, complete, stale]);
      const status = (id: string) => rows.find((row) => row.id === `${id}:corrective-action`)?.status;
      expect(status(unassigned)).toBe("Unassigned");
      expect(status(undated)).toBe("No due date");
      expect(status(complete)).toBeUndefined();
      expect(status(stale)).toBe("Needs reassignment");
      // Every Internal Auditor sees the shared queue; another role never does.
      expect(await tasksFor(s.secondAuditor, "INTERNAL_AUDITOR", [unassigned, undated, stale])).toHaveLength(3);
      expect(await tasksFor(s.roleUser.COMPLIANCE_MANAGER, "COMPLIANCE_MANAGER", [unassigned, undated, stale])).toHaveLength(0);
    });

    it("clears the flags when the auditor assigns and dates the action through the route", async () => {
      const id = await freshAction("system");
      expect((await tasksFor(auditor(), "INTERNAL_AUDITOR", [id]))[0]?.status).toBe("Unassigned");
      expect((await patch(id, { assigneeId: bso })).status).toBe(200);
      expect((await tasksFor(auditor(), "INTERNAL_AUDITOR", [id]))[0]?.status).toBe("No due date");
      expect((await patch(id, { dueDate: day(14) })).status).toBe(200);
      expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", [id])).toHaveLength(0);
      expect(await tasksFor(bso, "VIEWER", [id])).toHaveLength(1);
    });
  });
});
