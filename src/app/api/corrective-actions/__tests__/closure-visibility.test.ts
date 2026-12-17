import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CorrectiveActionStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { closedRefusalText } from "@/lib/system-closed";
import { canReadCorrectiveActionAs } from "@/lib/corrective-action-rules";
import { getCorrectiveActionDetail } from "@/lib/corrective-actions";
import { getCorrectiveActionTasks } from "@/lib/corrective-action-tasks";
import { classifyLane, taskAction } from "@/app/home/role-view";
import { POST as postEvaluation } from "@/app/api/check-ups/[id]/evaluation/route";
import { POST as postClose } from "@/app/api/internal-audits/[id]/close/route";
import { PATCH } from "../[id]/route";
import { POST as postRevision } from "../[id]/revisions/route";
import { POST as postDecision } from "../[id]/revisions/[revisionId]/decision/route";

/**
 * Audit close, System pause and resume, and visibility of Corrective Actions (#589, slice 4 of #547). Fixtures only (CI's database is
 * migrated, not seeded): every name and code carries this run's suffix, and a System is closed and reopened only on fixture Systems.
 */

const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const GOOD = { description: "Rotated the credentials and enabled the control", references: [{ url: "https://example.com/evidence/1", note: "v1.2" }] };
type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;
type Scope = "system" | "organization";

const submit = (actionId: string, userId: string | null, body: unknown = GOOD) =>
  postRevision(requestAs(`/api/corrective-actions/${actionId}/revisions`, userId, "POST", body), ctx({ id: actionId }));
const decide = (actionId: string, revisionId: string, userId: string | null, body: unknown) =>
  postDecision(requestAs(`/api/corrective-actions/${actionId}/revisions/${revisionId}/decision`, userId, "POST", body), ctx({ id: actionId, revisionId }));
const patch = (actionId: string, userId: string | null, body: unknown) => PATCH(requestAs(`/api/corrective-actions/${actionId}`, userId, "PATCH", body), ctx({ id: actionId }));
const read = (actionId: string) => prisma.correctiveAction.findUniqueOrThrow({ where: { id: actionId } });
const revisions = (actionId: string) =>
  prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: actionId }, orderBy: { number: "asc" }, include: { references: { orderBy: { position: "asc" } } } });
/** Everything the action's own tables and the Change Events hold, to prove a refusal changed nothing. */
const snapshot = async (actionId: string, suffix: string) => ({
  action: await read(actionId),
  revisions: await revisions(actionId),
  changeEvents: await prisma.changeEvent.count({ where: { systemId: null, detail: { contains: suffix } } }),
});

describe("Corrective Action: audit close, System pause and resume, visibility (#589)", () => {
  let s: Scenario;
  let pool: Record<Scope, Scenario["checkUps"]>;
  let bso: string;
  let ghost: string;
  let newSystemOwner: string;
  let newControlOwner: string;
  const created: string[] = [];
  const auditor = () => s.roleUser.INTERNAL_AUDITOR;
  const assigneeOf = (scope: Scope) => (scope === "system" ? bso : s.roleUser.VIEWER);
  const ownerOf = (scope: Scope) => (scope === "system" ? s.systemOwner : s.controlOwner);
  const tasksFor = async (userId: string, role: UserRole, id: string) => (await getCorrectiveActionTasks({ id: userId, role })).filter((row) => row.id.startsWith(`${id}:corrective-action`));

  async function evaluate(sc: Scenario, checkUp: Scenario["checkUps"][number], outcome = "NONCONFORMITY") {
    await sc.answer(checkUp.id, checkUp.target.kind === "system" ? sc.systemOwner : sc.controlOwner);
    const response = await postEvaluation(
      requestAs(`/api/check-ups/${checkUp.id}/evaluation`, sc.roleUser.INTERNAL_AUDITOR, "POST", { outcome, comment: "The control does not work" }),
      ctx({ id: checkUp.id }),
    );
    expect(response.status).toBe(201);
  }
  /** A Nonconformity's action: assigned (to a User with access to the target) and due in `dueIn` days, unless told otherwise. */
  async function freshAction(scope: Scope, options: { assigneeId?: string | null; dueIn?: number | null } = {}) {
    const checkUp = pool[scope].pop()!;
    await evaluate(s, checkUp);
    const action = await prisma.correctiveAction.update({
      where: { checkUpId: checkUp.id },
      data: {
        assigneeId: options.assigneeId === undefined ? assigneeOf(scope) : options.assigneeId,
        dueDate: options.dueIn === null ? null : new Date(day(options.dueIn ?? 10)),
      },
    });
    created.push(action.id);
    return action.id;
  }
  /** An action in `status`, through the real routes. */
  async function actionIn(scope: Scope, status: CorrectiveActionStatus, assigneeId?: string | null) {
    const id = await freshAction(scope, { assigneeId });
    const assignee = assigneeId ?? assigneeOf(scope);
    if (status === "OPEN") return id;
    expect((await submit(id, assignee)).status).toBe(201);
    if (status === "SUBMITTED") return id;
    const [first] = await revisions(id);
    expect((await decide(id, first.id, auditor(), status === "RETURNED" ? { decision: "RETURNED", reason: "Not enough" } : { decision: "VERIFIED" })).status).toBe(200);
    return id;
  }
  const closeSystem = (systemId: string, status: "REJECTED" | "NOT_SELECTED") => prisma.system.update({ where: { id: systemId }, data: { status, evaluationClosedAt: new Date() } });
  const reopenSystem = (systemId: string) => prisma.system.update({ where: { id: systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
  const makeUser = async (label: string, role: UserRole) =>
    (await prisma.user.create({ data: { email: `test-589-${label}-${s.suffix}@example.com`, name: `Test 589 ${label}`, role } })).id;

  beforeAll(async () => {
    s = await createCheckUpScenario("589", { systemControls: 40, organizationControls: 24 });
    pool = {
      system: s.checkUps.filter((c) => c.target.kind === "system"),
      organization: s.checkUps.filter((c) => c.target.kind === "organization"),
    };
    bso = await makeUser("bso", "VIEWER");
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
    ghost = await makeUser("ghost", "REVIEWER");
    newSystemOwner = await makeUser("new-system-owner", "SYSTEM_OWNER");
    newControlOwner = await makeUser("new-control-owner", "RISK_OWNER");
  });

  afterAll(async () => {
    await reopenSystem(s.systemId);
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await s.cleanup();
    await prisma.user.deleteMany({ where: { email: { startsWith: "test-589-" } } });
  });

  describe("an audit that closes", () => {
    it("lets the action be assigned, dated, submitted and verified afterwards, with the audit's records untouched", async () => {
      const c = await createCheckUpScenario("589-close", { systemControls: 1, organizationControls: 1 });
      const closeBso = (await prisma.user.create({ data: { email: `test-589-close-bso-${c.suffix}@example.com`, name: "Test 589 close bso", role: "VIEWER" } })).id;
      const closeCreated: string[] = [];
      try {
        await prisma.system.update({ where: { id: c.systemId }, data: { businessSystemOwnerId: closeBso } });
        for (const checkUp of c.checkUps) await evaluate(c, checkUp);
        const actions = await prisma.correctiveAction.findMany({ where: { checkUp: { internalAuditId: c.auditId } }, include: { checkUp: { select: { systemId: true } } } });
        expect(actions).toHaveLength(2);
        closeCreated.push(...actions.map((a) => a.id));
        // Unassign them so assignment itself is what happens after the close.
        await prisma.correctiveAction.updateMany({ where: { id: { in: closeCreated } }, data: { assigneeId: null } });

        const closed = await postClose(requestAs(`/api/internal-audits/${c.auditId}/close`, c.roleUser.INTERNAL_AUDITOR, "POST"), ctx({ id: c.auditId }));
        expect(closed.status).toBe(200);
        expect((await prisma.internalAudit.findUniqueOrThrow({ where: { id: c.auditId } })).status).toBe("CLOSED");

        const fingerprint = async () =>
          JSON.stringify({
            audit: await prisma.internalAudit.findUniqueOrThrow({ where: { id: c.auditId } }),
            checkUps: await prisma.checkUp.findMany({
              where: { internalAuditId: c.auditId },
              orderBy: { id: "asc" },
              include: { questions: { orderBy: { id: "asc" } }, response: { include: { answers: { orderBy: { id: "asc" } } } }, evaluation: true, withdrawal: true },
            }),
            risks: await prisma.risk.findMany({ where: { checkUp: { internalAuditId: c.auditId } }, orderBy: { id: "asc" }, include: { milestones: { orderBy: { id: "asc" } } } }),
            releases: await prisma.oscalRelease.findMany({ where: { systemId: c.systemId }, orderBy: { id: "asc" }, select: { id: true, number: true, sha256: true, createdAt: true } }),
          });
        const before = await fingerprint();
        expect(JSON.parse(before).releases.length).toBeGreaterThan(0);

        const auditorId = c.roleUser.INTERNAL_AUDITOR;
        for (const action of actions) {
          const assignee = action.checkUp.systemId ? closeBso : c.roleUser.VIEWER;
          expect((await patch(action.id, auditorId, { assigneeId: assignee })).status).toBe(200);
          expect((await patch(action.id, auditorId, { dueDate: day(7) })).status).toBe(200);
          expect((await submit(action.id, assignee)).status).toBe(201);
          const [revision] = await revisions(action.id);
          expect((await decide(action.id, revision.id, c.secondAuditor, { decision: "VERIFIED" })).status).toBe(200);
          expect((await read(action.id)).status).toBe("VERIFIED");
        }
        expect(await fingerprint()).toBe(before);
      } finally {
        await prisma.correctiveActionRevision.deleteMany({ where: { correctiveActionId: { in: closeCreated } } });
        await prisma.correctiveAction.deleteMany({ where: { id: { in: closeCreated } } });
        await c.cleanup();
        await prisma.user.deleteMany({ where: { id: closeBso } });
      }
    });
  });

  describe("a closed System pauses its actions", () => {
    const KINDS = ["REJECTED", "NOT_SELECTED"] as const;
    const STATUSES: CorrectiveActionStatus[] = ["OPEN", "SUBMITTED", "RETURNED"];

    for (const kind of KINDS) {
      for (const status of STATUSES) {
        it(`refuses every write on a ${status} action of a ${kind} System with nothing changed, and keeps it out of every queue`, async () => {
          const id = await actionIn("system", status);
          const refusal = closedRefusalText(kind);
          await closeSystem(s.systemId, kind);
          try {
            const before = await snapshot(id, s.suffix);
            const [latest] = (await revisions(id)).slice(-1);
            const responses = [
              await patch(id, auditor(), { assigneeId: s.roleUser.REVIEWER }),
              await patch(id, auditor(), { dueDate: day(20) }),
              await patch(id, auditor(), { assigneeId: null }),
              await submit(id, bso),
              ...(latest ? [await decide(id, latest.id, s.secondAuditor, { decision: "VERIFIED" }), await decide(id, latest.id, s.secondAuditor, { decision: "RETURNED", reason: "No" })] : []),
            ];
            for (const response of responses) {
              expect(response.status).toBe(409);
              expect((await response.json()).error).toBe(refusal);
            }
            expect(await snapshot(id, s.suffix)).toEqual(before);

            // Out of every active queue: the assignee's, both Internal Auditors' and the target owner's.
            expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
            expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).toHaveLength(0);
            expect(await tasksFor(s.secondAuditor, "INTERNAL_AUDITOR", id)).toHaveLength(0);
            expect(await tasksFor(s.systemOwner, "SYSTEM_OWNER", id)).toHaveLength(0);

            // Still readable, by the same people, as paused with the stored status and the history kept.
            const detail = (await getCorrectiveActionDetail(id))!;
            expect(detail.pausedReason).toBe(refusal);
            expect(detail.status).toBe(status);
            expect(detail.revisions).toHaveLength(before.revisions.length);
            for (const reader of [{ id: auditor(), role: "INTERNAL_AUDITOR" as const }, { id: bso, role: "VIEWER" as const }, { id: s.systemOwner, role: "SYSTEM_OWNER" as const }]) {
              expect(canReadCorrectiveActionAs(reader, detail)).toBe(true);
            }
            expect(canReadCorrectiveActionAs({ id: s.roleUser.ADMIN, role: "ADMIN" }, detail)).toBe(false);
          } finally {
            await reopenSystem(s.systemId);
          }
        });
      }
    }

    it("takes the unassigned, undated and needs-reassignment rows of the audit team's queue away too, and brings them back on reopen", async () => {
      const unassigned = await freshAction("system", { assigneeId: null });
      const undated = await freshAction("system", { dueIn: null });
      const stale = await freshAction("system", { assigneeId: ghost });
      await prisma.user.update({ where: { id: ghost }, data: { deactivatedAt: new Date() } });
      const rows = async (id: string) => (await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).map((row) => row.status);
      try {
        expect(await rows(unassigned)).toEqual(["Unassigned"]);
        expect(await rows(undated)).toEqual(["No due date"]);
        expect(await rows(stale)).toEqual(["Needs reassignment"]);
        await closeSystem(s.systemId, "NOT_SELECTED");
        for (const id of [unassigned, undated, stale]) expect(await rows(id)).toEqual([]);
        await reopenSystem(s.systemId);
        expect(await rows(unassigned)).toEqual(["Unassigned"]);
        expect(await rows(undated)).toEqual(["No due date"]);
        expect(await rows(stale)).toEqual(["Needs reassignment"]);
      } finally {
        await reopenSystem(s.systemId);
        await prisma.user.update({ where: { id: ghost }, data: { deactivatedAt: null } });
      }
    });

    it("resumes the same action when a Not selected System is reopened, with its due date and overdue shown from it", async () => {
      const id = await actionIn("system", "RETURNED");
      const dueDate = new Date(day(-3));
      await prisma.correctiveAction.update({ where: { id }, data: { dueDate } });
      const before = await snapshot(id, s.suffix);
      await closeSystem(s.systemId, "NOT_SELECTED");
      expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
      await reopenSystem(s.systemId);
      // Nothing was written by the pause or the resume.
      expect(await snapshot(id, s.suffix)).toEqual(before);
      expect((await read(id)).dueDate?.getTime()).toBe(dueDate.getTime());
      const [row] = await tasksFor(bso, "VIEWER", id);
      expect(row).toMatchObject({ status: "Returned" });
      expect(row.subtitle).toContain("Overdue");
      // And it can be worked again: the assignee resubmits, another Internal Auditor verifies.
      expect((await submit(id, bso)).status).toBe(201);
      const [, second] = await revisions(id);
      expect((await decide(id, second.id, s.secondAuditor, { decision: "VERIFIED" })).status).toBe(200);
      expect((await read(id)).status).toBe("VERIFIED");
    });

    it("shows an open overdue assignee row as Overdue after the reopen", async () => {
      const id = await freshAction("system");
      await prisma.correctiveAction.update({ where: { id }, data: { dueDate: new Date(day(-1)) } });
      await closeSystem(s.systemId, "NOT_SELECTED");
      expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
      await reopenSystem(s.systemId);
      expect(await tasksFor(bso, "VIEWER", id)).toMatchObject([{ status: "Overdue" }]);
    });

    it("leaves a Verified action Verified, not paused, and a Rejected System stays closed for good", async () => {
      const id = await actionIn("system", "VERIFIED");
      await closeSystem(s.systemId, "REJECTED");
      try {
        const detail = (await getCorrectiveActionDetail(id))!;
        expect(detail.status).toBe("VERIFIED");
        expect(detail.pausedReason).toBeNull();
        expect((await read(id)).status).toBe("VERIFIED");
        const response = await patch(id, auditor(), { dueDate: day(9) });
        expect(response.status).toBe(409);
        expect((await response.json()).error).toContain("verified");
      } finally {
        await reopenSystem(s.systemId);
      }
    });

    it("never pauses an Organization action, whichever System is closed", async () => {
      const id = await actionIn("organization", "OPEN");
      await closeSystem(s.systemId, "REJECTED");
      try {
        expect((await getCorrectiveActionDetail(id))!.pausedReason).toBeNull();
        expect(await tasksFor(s.roleUser.VIEWER, "VIEWER", id)).toMatchObject([{ status: "Open" }]);
        expect((await patch(id, auditor(), { dueDate: day(12) })).status).toBe(200);
        expect((await submit(id, s.roleUser.VIEWER)).status).toBe(201);
        const [revision] = await revisions(id);
        expect((await decide(id, revision.id, s.secondAuditor, { decision: "VERIFIED" })).status).toBe(200);
      } finally {
        await reopenSystem(s.systemId);
      }
    });

    it("refuses a stranger before the closed wording: they still learn nothing about the action", async () => {
      const id = await actionIn("system", "SUBMITTED");
      await closeSystem(s.systemId, "REJECTED");
      try {
        expect((await submit(id, s.roleUser.ADMIN)).status).toBe(404);
        const [revision] = await revisions(id);
        expect((await decide(id, revision.id, s.roleUser.ADMIN, { decision: "VERIFIED" })).status).toBe(404);
        expect((await patch(id, s.roleUser.ADMIN, { dueDate: day(3) })).status).toBe(403);
      } finally {
        await reopenSystem(s.systemId);
      }
    });
  });

  describe("who can read and follow an action", () => {
    const SCOPES: Scope[] = ["system", "organization"];

    for (const scope of SCOPES) {
      it(`gives the Internal Auditors, the eligible assignee and the target owner access to a ${scope} action, and nobody else`, async () => {
        const id = await actionIn(scope, "SUBMITTED");
        const assignee = assigneeOf(scope);
        const owner = ownerOf(scope);
        // A former assignee: assigned, then replaced.
        const former = s.roleUser.COMPLIANCE_MANAGER;
        await prisma.correctiveAction.update({ where: { id }, data: { assigneeId: former } });
        await prisma.correctiveAction.update({ where: { id }, data: { assigneeId: assignee } });
        const [revision] = await revisions(id);
        const detail = (await getCorrectiveActionDetail(id))!;
        expect(detail.targetOwnerId).toBe(owner);

        const roleOf = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } })).role;
        const expectedReaders = new Set([auditor(), s.secondAuditor, assignee, owner]);
        const everyone = [auditor(), s.secondAuditor, assignee, owner, former, s.roleUser.ADMIN, s.roleUser.REVIEWER, s.roleUser.RISK_OWNER, s.roleUser.SYSTEM_OWNER, s.roleUser.BUSINESS_RISK_OWNER];
        for (const userId of new Set(everyone)) {
          const role = await roleOf(userId);
          const readable = canReadCorrectiveActionAs({ id: userId, role }, detail);
          expect(readable, `${role} ${userId}`).toBe(expectedReaders.has(userId));
          // Direct links (the routes), probed with a Return that has no reason, which changes nothing: a reader gets the answer to their
          // own request (an Internal Auditor 400, anyone else 403 as they may not decide), anyone else 404 as if there were no such action.
          const response = await decide(id, revision.id, userId, { decision: "RETURNED" });
          expect(response.status, `${role}`).toBe(!readable ? 404 : role === "INTERNAL_AUDITOR" ? 400 : 403);
        }
        expect((await read(id)).status).toBe("SUBMITTED");
      });

      it(`makes My tasks agree with the page and the links for a ${scope} action`, async () => {
        const id = await actionIn(scope, "OPEN");
        const assignee = assigneeOf(scope);
        const owner = ownerOf(scope);
        const detail = (await getCorrectiveActionDetail(id))!;
        const audience: { userId: string; role: UserRole; row: string | null }[] = [
          { userId: assignee, role: await rolOf(assignee), row: "Open" },
          { userId: owner, role: await rolOf(owner), row: "Following" },
          { userId: s.roleUser.ADMIN, role: "ADMIN", row: null },
          { userId: s.roleUser.COMPLIANCE_MANAGER, role: "COMPLIANCE_MANAGER", row: null },
          { userId: s.roleUser.REVIEWER, role: "REVIEWER", row: null },
        ];
        for (const { userId, role, row } of audience) {
          const rows = await tasksFor(userId, role, id);
          expect(rows.map((r) => r.status), `${role}`).toEqual(row ? [row] : []);
          expect(canReadCorrectiveActionAs({ id: userId, role }, detail), `${role}`).toBe(row !== null);
          for (const r of rows) expect(r.href).toBe(`/corrective-actions?action=${id}`);
        }
        // An assigned, dated, eligible action has no row for the audit team, which still reads it.
        expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).toHaveLength(0);
        expect(canReadCorrectiveActionAs({ id: auditor(), role: "INTERNAL_AUDITOR" }, detail)).toBe(true);
      });
    }

    async function rolOf(userId: string) {
      return (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } })).role;
    }

    it("gives the target owner a read-only follow row and a refusal, not a 404, on every write", async () => {
      const id = await actionIn("system", "SUBMITTED");
      const [revision] = await revisions(id);
      const before = await snapshot(id, s.suffix);
      expect(await tasksFor(s.systemOwner, "SYSTEM_OWNER", id)).toMatchObject([{ status: "Following", tone: "neutral" }]);
      expect((await submit(id, s.systemOwner)).status).toBe(403);
      expect((await decide(id, revision.id, s.systemOwner, { decision: "VERIFIED" })).status).toBe(403);
      expect((await patch(id, s.systemOwner, { dueDate: day(4) })).status).toBe(403);
      expect(await snapshot(id, s.suffix)).toEqual(before);
    });

    it("puts the target owner's Following row in Waiting on others, in every state it can show", async () => {
      for (const status of ["OPEN", "SUBMITTED", "RETURNED"] as const) {
        const id = await actionIn("system", status);
        const [row] = await tasksFor(s.systemOwner, "SYSTEM_OWNER", id);
        expect(row.status, status).toBe("Following");
        expect(row.subtitle).toContain(status === "SUBMITTED" ? "Awaiting verification" : status === "OPEN" ? "Open" : "Returned");
        expect(classifyLane(row), status).toBe("waiting");
        expect(taskAction(row, "SYSTEM_OWNER")).toBe("Open");
      }
      // The assignee's own rows keep their lanes: Open is soon, Returned is their move, Awaiting verification waits.
      const open = await freshAction("system");
      expect(classifyLane((await tasksFor(bso, "VIEWER", open))[0])).toBe("soon");
      const returned = await actionIn("system", "RETURNED");
      expect(classifyLane((await tasksFor(bso, "VIEWER", returned))[0])).toBe("you");
    });

    it("gives an assignee who is also the target owner one row, as the assignee, and the right to submit", async () => {
      const id = await freshAction("system", { assigneeId: s.systemOwner });
      expect(await tasksFor(s.systemOwner, "SYSTEM_OWNER", id)).toMatchObject([{ status: "Open" }]);
      expect((await submit(id, s.systemOwner)).status).toBe(201);
    });

    it("follows the current owner: a change of System or Control owner moves the read access, not the assignment", async () => {
      const systemAction = await freshAction("system");
      const orgAction = await freshAction("organization");
      const control = await prisma.checkUp.findFirstOrThrow({ where: { correctiveAction: { id: orgAction } }, select: { controlId: true } });
      try {
        await prisma.system.update({ where: { id: s.systemId }, data: { ownerId: newSystemOwner } });
        await prisma.control.update({ where: { id: control.controlId }, data: { ownerId: newControlOwner } });
        expect((await getCorrectiveActionDetail(systemAction))!.targetOwnerId).toBe(newSystemOwner);
        expect((await getCorrectiveActionDetail(orgAction))!.targetOwnerId).toBe(newControlOwner);
        expect(await tasksFor(newSystemOwner, "SYSTEM_OWNER", systemAction)).toMatchObject([{ status: "Following" }]);
        expect(await tasksFor(newControlOwner, "RISK_OWNER", orgAction)).toMatchObject([{ status: "Following" }]);
        // The former owners are strangers now (the assignees are other Users), on the routes too.
        expect(await tasksFor(s.systemOwner, "SYSTEM_OWNER", systemAction)).toHaveLength(0);
        expect(await tasksFor(s.controlOwner, "RISK_OWNER", orgAction)).toHaveLength(0);
        expect((await submit(systemAction, s.systemOwner)).status).toBe(404);
        expect((await submit(orgAction, s.controlOwner)).status).toBe(404);
        expect((await submit(systemAction, newSystemOwner)).status).toBe(403);
        // The assignees stay assigned and keep working.
        expect((await read(systemAction)).assigneeId).toBe(bso);
        expect((await submit(systemAction, bso)).status).toBe(201);
      } finally {
        await prisma.system.update({ where: { id: s.systemId }, data: { ownerId: s.systemOwner } });
        await prisma.control.update({ where: { id: control.controlId }, data: { ownerId: s.controlOwner } });
      }
    });

    it("refuses an assignee who is no longer eligible and is not the target owner, and a former assignee, with no row", async () => {
      const id = await freshAction("system", { assigneeId: ghost });
      expect(await tasksFor(ghost, "REVIEWER", id)).toMatchObject([{ status: "Open" }]);
      await prisma.user.update({ where: { id: ghost }, data: { role: "INTERNAL_AUDITOR" } });
      try {
        // A role change to Internal Auditor: now they read it as an auditor, never as its assignee.
        expect(await tasksFor(ghost, "INTERNAL_AUDITOR", id)).toMatchObject([{ status: "Needs reassignment" }]);
      } finally {
        await prisma.user.update({ where: { id: ghost }, data: { role: "REVIEWER" } });
      }
      await prisma.user.update({ where: { id: ghost }, data: { deactivatedAt: new Date() } });
      try {
        expect(await tasksFor(ghost, "REVIEWER", id)).toHaveLength(0);
        const detail = (await getCorrectiveActionDetail(id))!;
        expect(detail.needsReassignment).toBe(true);
        expect(canReadCorrectiveActionAs({ id: ghost, role: "REVIEWER" }, detail)).toBe(false);
      } finally {
        await prisma.user.update({ where: { id: ghost }, data: { deactivatedAt: null } });
      }
      // Reassigned away: a former assignee has nothing.
      expect((await patch(id, auditor(), { assigneeId: bso })).status).toBe(200);
      expect(await tasksFor(ghost, "REVIEWER", id)).toHaveLength(0);
      expect(canReadCorrectiveActionAs({ id: ghost, role: "REVIEWER" }, (await getCorrectiveActionDetail(id))!)).toBe(false);
      expect((await submit(id, ghost)).status).toBe(404);
    });
  });
});
