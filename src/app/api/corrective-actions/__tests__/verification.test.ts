import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ControlAssessmentStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";
import { submitRevision } from "@/lib/corrective-action-revisions";
import { getCorrectiveActionDetail } from "@/lib/corrective-actions";
import { getCorrectiveActionTasks } from "@/lib/corrective-action-tasks";
import { loadEffectiveStatus, toOwnAssessment } from "@/lib/effective-status-data";
import { POST as postEvaluation } from "@/app/api/check-ups/[id]/evaluation/route";
import { PATCH } from "../[id]/route";
import { POST as postRevision } from "../[id]/revisions/route";
import { POST as postDecision } from "../[id]/revisions/[revisionId]/decision/route";

/**
 * Submission, revisions and verification of Corrective Actions (#588, slice 3 of #547). Fixtures only (CI's database is
 * migrated, not seeded): every name and code carries this run's suffix.
 */

const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const GOOD = { description: "Rotated the credentials and enabled the control", references: [{ url: "https://example.com/evidence/1", note: "v1.2" }, { url: "https://example.com/evidence/2" }] };

describe("Corrective Action submission and verification (#588)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let systemPool: typeof s.checkUps;
  let organizationPool: typeof s.checkUps;
  const auditor = () => s.roleUser.INTERNAL_AUDITOR;
  /** Holds the System through its Business System Owner field only, so a VIEWER can be the assignee of a System finding. */
  let bso: string;
  const created: string[] = [];

  const submit = (actionId: string, userId: string | null, body: unknown = GOOD) =>
    postRevision(requestAs(`/api/corrective-actions/${actionId}/revisions`, userId, "POST", body), ctx({ id: actionId }));
  const decide = (actionId: string, revisionId: string, userId: string | null, body: unknown) =>
    postDecision(requestAs(`/api/corrective-actions/${actionId}/revisions/${revisionId}/decision`, userId, "POST", body), ctx({ id: actionId, revisionId }));
  const patch = (actionId: string, body: unknown) => PATCH(requestAs(`/api/corrective-actions/${actionId}`, auditor(), "PATCH", body), ctx({ id: actionId }));
  const read = (actionId: string) => prisma.correctiveAction.findUniqueOrThrow({ where: { id: actionId } });
  const revisions = (actionId: string) => prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: actionId }, orderBy: { number: "asc" }, include: { references: { orderBy: { position: "asc" } } } });
  const events = (action: "CORRECTIVE_ACTION_SUBMITTED" | "CORRECTIVE_ACTION_DECIDED" | "CORRECTIVE_ACTION_CHANGED") =>
    prisma.changeEvent.findMany({ where: { action, systemId: null, detail: { contains: s.suffix } }, orderBy: { createdAt: "asc" } });
  /** Everything the action's own tables hold, to prove a refusal changed nothing. */
  const snapshot = async (actionId: string) => ({ action: await read(actionId), revisions: await revisions(actionId), changeEvents: await prisma.changeEvent.count({ where: { systemId: null, detail: { contains: s.suffix } } }) });

  /** A Nonconformity's action, as the next unused Check-up of a scope, given an assignee and a due date. */
  async function freshAction(scope: "system" | "organization", assigneeId: string | null = scope === "system" ? bso : s.roleUser.VIEWER, checkUp = (scope === "system" ? systemPool : organizationPool).pop()!) {
    await s.answer(checkUp.id, scope === "system" ? s.systemOwner : s.controlOwner);
    const response = await postEvaluation(
      requestAs(`/api/check-ups/${checkUp.id}/evaluation`, auditor(), "POST", { outcome: "NONCONFORMITY", comment: "The control does not work" }),
      ctx({ id: checkUp.id }),
    );
    expect(response.status).toBe(201);
    const action = await prisma.correctiveAction.update({ where: { checkUpId: checkUp.id }, data: { assigneeId, dueDate: new Date(day(10)) } });
    created.push(action.id);
    return action.id;
  }
  /** An action with one submitted revision. */
  async function submitted(scope: "system" | "organization" = "system", assigneeId?: string) {
    const id = await freshAction(scope, assigneeId);
    const response = await submit(id, assigneeId ?? (scope === "system" ? bso : s.roleUser.VIEWER));
    expect(response.status).toBe(201);
    const [revision] = await revisions(id);
    return { id, revisionId: revision.id };
  }
  const tasksFor = async (userId: string, role: UserRole, id: string) =>
    (await getCorrectiveActionTasks({ id: userId, role })).filter((row) => row.id.startsWith(`${id}:corrective-action`));

  beforeAll(async () => {
    s = await createCheckUpScenario("588", { systemControls: 24, organizationControls: 12, bothControls: 2, extraSystems: 1 });
    systemPool = s.checkUps.filter((c) => c.target.kind === "system" && !s.bothControls.some((b) => b.code === c.control.code));
    organizationPool = s.checkUps.filter((c) => c.target.kind === "organization" && !s.bothControls.some((b) => b.code === c.control.code));
    bso = (await prisma.user.create({ data: { email: `test-588-bso-${s.suffix}@example.com`, name: "Test 588 bso", role: "VIEWER" } })).id;
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
  });

  afterAll(async () => {
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await s.cleanup();
    await prisma.user.deleteMany({ where: { email: { contains: `test-588-` } } });
  });

  describe("submission", () => {
    it("lets the current assignee submit a revision with its references, in the action's transaction", async () => {
      const id = await freshAction("system");
      const response = await submit(id, bso);
      expect(response.status).toBe(201);
      expect((await response.json()).revision).toMatchObject({ number: 1, status: "SUBMITTED" });
      expect((await read(id)).status).toBe("SUBMITTED");
      const [revision] = await revisions(id);
      expect(revision).toMatchObject({ number: 1, description: GOOD.description, submittedById: bso, decision: null, decidedById: null });
      expect(revision.references.map((r) => [r.position, r.url, r.note])).toEqual([[0, "https://example.com/evidence/1", "v1.2"], [1, "https://example.com/evidence/2", null]]);
      const [event] = (await events("CORRECTIVE_ACTION_SUBMITTED")).filter((e) => e.detail.includes(s.systemName));
      expect(event).toMatchObject({ actorId: bso, systemId: null });
      expect(event.detail).toContain("revision 1 submitted");
      // Free text never goes into the feed.
      expect(event.detail).not.toContain("credentials");
    });

    it("lets an Organization finding's assignee submit too", async () => {
      const id = await freshAction("organization");
      expect((await submit(id, s.roleUser.VIEWER)).status).toBe(201);
      expect((await read(id)).status).toBe("SUBMITTED");
    });

    it("requires a description and at least one valid reference, and changes nothing otherwise", async () => {
      const id = await freshAction("system");
      const before = await snapshot(id);
      const bad: unknown[] = [
        null,
        {},
        { description: GOOD.description },
        { description: "  ", references: GOOD.references },
        { description: GOOD.description, references: [] },
        { description: GOOD.description, references: [{ url: "  " }] },
        { description: GOOD.description, references: [{ url: "javascript:alert(1)" }] },
        { description: GOOD.description, references: [{ url: "/relative/path" }] },
        { description: GOOD.description, references: [{ url: "https://example.com/a", note: "x".repeat(501) }] },
        { description: GOOD.description, references: Array.from({ length: 11 }, (_, i) => ({ url: `https://example.com/${i}` })) },
        { description: GOOD.description, references: GOOD.references, extra: 1 },
        { description: "x".repeat(4001), references: GOOD.references },
      ];
      for (const body of bad) expect((await submit(id, bso, body)).status, JSON.stringify(body)?.slice(0, 80)).toBe(400);
      expect(await snapshot(id)).toEqual(before);
    });

    it("drops blank reference rows and trims the text", async () => {
      const id = await freshAction("system");
      const response = await submit(id, bso, { description: "  fixed  ", references: [{ url: "" }, { url: " https://example.com/a ", note: "  v2 " }, { url: "", note: "" }] });
      expect(response.status).toBe(201);
      const [revision] = await revisions(id);
      expect(revision.description).toBe("fixed");
      expect(revision.references.map((r) => [r.url, r.note])).toEqual([["https://example.com/a", "v2"]]);
    });

    it("refuses everyone but the current assignee, with nothing changed", async () => {
      const id = await freshAction("system");
      const before = await snapshot(id);
      // An Internal Auditor can read the action, so is refused (403); anyone else can't, and gets the 404 of a missing id.
      for (const role of ALL_ROLES) expect((await submit(id, s.roleUser[role])).status, role).toBe(role === "INTERNAL_AUDITOR" ? 403 : 404);
      expect((await submit(id, s.secondAuditor)).status).toBe(403);
      expect((await submit(id, null)).status).toBe(401);
      expect((await submit("no-such-action", bso)).status).toBe(404);
      expect(await snapshot(id)).toEqual(before);
    });

    it("refuses an assignee who is no longer eligible: deactivated, an Internal Auditor, or without access", async () => {
      const id = await freshAction("system");
      const before = await snapshot(id);
      await prisma.user.update({ where: { id: bso }, data: { deactivatedAt: new Date() } });
      try {
        // A deactivated User has no session at all (401); the function itself refuses them too (403).
        expect((await submit(id, bso)).status).toBe(401);
        await expect(submitRevision(id, { id: bso, role: "VIEWER" }, GOOD)).rejects.toMatchObject({ status: 404 });
      } finally {
        await prisma.user.update({ where: { id: bso }, data: { deactivatedAt: null } });
      }
      await prisma.user.update({ where: { id: bso }, data: { role: "INTERNAL_AUDITOR" } });
      try {
        // An Internal Auditor can read every action, so this is a refusal, not a missing action.
        expect((await submit(id, bso)).status).toBe(403);
      } finally {
        await prisma.user.update({ where: { id: bso }, data: { role: "VIEWER" } });
      }
      await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: null } });
      try {
        expect((await submit(id, bso)).status).toBe(404);
      } finally {
        await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
      }
      expect(await snapshot(id)).toEqual(before);
    });

    it("refuses a submission while a revision awaits a decision, and on an unassigned action", async () => {
      const { id } = await submitted();
      const before = await snapshot(id);
      expect((await submit(id, bso)).status).toBe(409);
      expect(await snapshot(id)).toEqual(before);

      const unassigned = await freshAction("system", null);
      expect((await submit(unassigned, bso)).status).toBe(404);
      expect(await revisions(unassigned)).toHaveLength(0);
    });
  });

  describe("verification", () => {
    it("lets an Internal Auditor verify a revision, the original evaluator included, with an optional reason", async () => {
      const { id, revisionId } = await submitted();
      const response = await decide(id, revisionId, auditor(), { decision: "VERIFIED" });
      expect(response.status).toBe(200);
      expect(await read(id)).toMatchObject({ status: "VERIFIED", assigneeId: bso });
      const [revision] = await revisions(id);
      expect(revision).toMatchObject({ decision: "VERIFIED", decidedById: auditor(), decisionReason: null });
      expect(revision.decidedAt).not.toBeNull();
      const [event] = (await events("CORRECTIVE_ACTION_DECIDED")).filter((e) => e.detail.includes("revision 1 verified"));
      expect(event).toMatchObject({ actorId: auditor(), systemId: null });
    });

    it("lets any other Internal Auditor decide, and records the reason", async () => {
      const { id, revisionId } = await submitted("organization");
      expect((await decide(id, revisionId, s.secondAuditor, { decision: "VERIFIED", reason: "Evidence checked" })).status).toBe(200);
      expect((await revisions(id))[0]).toMatchObject({ decision: "VERIFIED", decidedById: s.secondAuditor, decisionReason: "Evidence checked" });
    });

    it("requires a reason to return, keeps the action open to the same assignee, and writes the Change Event", async () => {
      const { id, revisionId } = await submitted();
      const before = await snapshot(id);
      for (const body of [{ decision: "RETURNED" }, { decision: "RETURNED", reason: "   " }]) expect((await decide(id, revisionId, auditor(), body)).status).toBe(400);
      expect(await snapshot(id)).toEqual(before);

      expect((await decide(id, revisionId, auditor(), { decision: "RETURNED", reason: "The link is private" })).status).toBe(200);
      expect(await read(id)).toMatchObject({ status: "RETURNED", assigneeId: bso });
      expect((await revisions(id))[0]).toMatchObject({ decision: "RETURNED", decisionReason: "The link is private" });
      expect((await events("CORRECTIVE_ACTION_DECIDED")).some((e) => e.detail.includes("revision 1 returned"))).toBe(true);
    });

    it("lets a returned action be resubmitted as a new revision, keeping the first one", async () => {
      const { id, revisionId } = await submitted();
      await decide(id, revisionId, auditor(), { decision: "RETURNED", reason: "Add the screenshot" });
      expect((await submit(id, bso, { description: "Added the screenshot", references: [{ url: "https://example.com/shot.png" }] })).status).toBe(201);
      const list = await revisions(id);
      expect(list.map((r) => [r.number, r.decision])).toEqual([[1, "RETURNED"], [2, null]]);
      expect(list[0].references).toHaveLength(2);
      expect((await read(id)).status).toBe("SUBMITTED");
      expect((await decide(id, list[1].id, s.secondAuditor, { decision: "VERIFIED" })).status).toBe(200);
      expect((await revisions(id)).map((r) => r.decision)).toEqual(["RETURNED", "VERIFIED"]);
    });

    it("refuses every role but the Internal Auditor and a request with no acting user, with nothing changed", async () => {
      const { id, revisionId } = await submitted();
      const before = await snapshot(id);
      // Non-readers get the 404 of a missing id; the eligible assignee can read the action, so is refused (403).
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) expect((await decide(id, revisionId, s.roleUser[role], { decision: "VERIFIED" })).status, role).toBe(404);
      expect((await decide(id, revisionId, bso, { decision: "VERIFIED" })).status).toBe(403);
      expect((await decide(id, "no-such-revision", s.roleUser.ADMIN, { decision: "VERIFIED" })).status).toBe(404);
      expect((await decide(id, revisionId, null, { decision: "VERIFIED" })).status).toBe(401);
      expect(await snapshot(id)).toEqual(before);
    });

    it("refuses a malformed body, an unknown action and a revision of another action", async () => {
      const { id, revisionId } = await submitted();
      const other = await submitted("organization");
      const before = await snapshot(id);
      for (const body of [null, {}, { decision: "OPEN" }, { decision: "verified" }, { decision: "VERIFIED", reason: 5 }, { decision: "VERIFIED", extra: 1 }]) {
        expect((await decide(id, revisionId, auditor(), body)).status, JSON.stringify(body)).toBe(400);
      }
      expect((await decide("no-such-action", revisionId, auditor(), { decision: "VERIFIED" })).status).toBe(404);
      expect((await decide(id, "no-such-revision", auditor(), { decision: "VERIFIED" })).status).toBe(404);
      expect((await decide(id, other.revisionId, auditor(), { decision: "VERIFIED" })).status).toBe(404);
      expect(await snapshot(id)).toEqual(before);
      expect((await read(other.id)).status).toBe("SUBMITTED");
    });

    it("lets only one of two concurrent decisions on a revision succeed, and the loser changes nothing", async () => {
      for (const [first, second] of [
        [{ decision: "VERIFIED" }, { decision: "RETURNED", reason: "No" }],
        [{ decision: "VERIFIED" }, { decision: "VERIFIED" }],
        [{ decision: "RETURNED", reason: "A" }, { decision: "RETURNED", reason: "B" }],
      ]) {
        const { id, revisionId } = await submitted();
        const [a, b] = await Promise.all([decide(id, revisionId, auditor(), first), decide(id, revisionId, s.secondAuditor, second)]);
        expect([a.status, b.status].sort()).toEqual([200, 409]);
        const [revision] = await revisions(id);
        const winner = a.status === 200 ? { body: first, by: auditor() } : { body: second, by: s.secondAuditor };
        expect(revision).toMatchObject({ decision: winner.body.decision, decidedById: winner.by });
        expect((await read(id)).status).toBe(winner.body.decision);
        const decided = (await events("CORRECTIVE_ACTION_DECIDED")).filter((e) => e.actorId === winner.by && e.createdAt >= revision.submittedAt);
        expect(decided.length).toBeGreaterThan(0);
        // The same decision a second time, afterwards, is refused too.
        expect((await decide(id, revisionId, s.secondAuditor, { decision: "VERIFIED" })).status).toBe(409);
      }
    });

    it("counts one event per decision under a race", async () => {
      const { id, revisionId } = await submitted();
      const total = (await events("CORRECTIVE_ACTION_DECIDED")).length;
      await Promise.all([decide(id, revisionId, auditor(), { decision: "VERIFIED" }), decide(id, revisionId, s.secondAuditor, { decision: "VERIFIED" })]);
      expect((await events("CORRECTIVE_ACTION_DECIDED")).length).toBe(total + 1);
    });
  });

  describe("the submitter can't decide their own revision", () => {
    it("refuses a submitter who has since become an Internal Auditor, and leaves it for another auditor", async () => {
      const assignee = (await prisma.user.create({ data: { email: `test-588-promoted-${s.suffix}@example.com`, name: "Test 588 promoted", role: "VIEWER" } })).id;
      const { id, revisionId } = await submitted("organization", assignee);
      await prisma.user.update({ where: { id: assignee }, data: { role: "INTERNAL_AUDITOR" } });
      const before = await snapshot(id);
      for (const body of [{ decision: "VERIFIED" }, { decision: "RETURNED", reason: "no" }]) expect((await decide(id, revisionId, assignee, body)).status).toBe(403);
      expect(await snapshot(id)).toEqual(before);
      // The queue keeps it for the rest of the audit team, and marks it as theirs for them.
      const own = await tasksFor(assignee, "INTERNAL_AUDITOR", id);
      expect(own.find((row) => row.status === "To verify")?.subtitle).toContain("your own revision");
      expect((await tasksFor(s.secondAuditor, "INTERNAL_AUDITOR", id)).find((row) => row.status === "To verify")?.subtitle).not.toContain("your own");
      expect((await decide(id, revisionId, s.secondAuditor, { decision: "VERIFIED" })).status).toBe(200);
    });
  });

  describe("a submitted revision stays in the queue when its submitter loses eligibility", () => {
    it("keeps the To verify row and lets the audit team decide", async () => {
      const { id, revisionId } = await submitted();
      await prisma.user.update({ where: { id: bso }, data: { deactivatedAt: new Date() } });
      try {
        const rows = (await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).map((row) => row.status);
        expect(rows).toEqual(["To verify", "Needs reassignment"]);
        expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
        expect((await decide(id, revisionId, auditor(), { decision: "RETURNED", reason: "Reassigning" })).status).toBe(200);
      } finally {
        await prisma.user.update({ where: { id: bso }, data: { deactivatedAt: null } });
      }
    });

    it("keeps the submitted revision when the action is reassigned, and the return goes to the new assignee", async () => {
      const { id, revisionId } = await submitted();
      expect((await patch(id, { assigneeId: s.systemOwner })).status).toBe(200);
      expect((await revisions(id)).map((r) => r.decision)).toEqual([null]);
      expect((await read(id)).status).toBe("SUBMITTED");
      expect((await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).map((row) => row.status)).toContain("To verify");
      expect((await decide(id, revisionId, auditor(), { decision: "RETURNED", reason: "Please check again" })).status).toBe(200);
      expect((await tasksFor(s.systemOwner, "SYSTEM_OWNER", id)).map((row) => row.status)).toEqual(["Returned"]);
      expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
    });
  });

  describe("Verified is final", () => {
    it("refuses another revision, another decision, a reassignment and a due-date change, with nothing changed", async () => {
      const { id, revisionId } = await submitted();
      expect((await decide(id, revisionId, auditor(), { decision: "VERIFIED" })).status).toBe(200);
      const before = await snapshot(id);
      expect((await submit(id, bso)).status).toBe(409);
      expect((await decide(id, revisionId, s.secondAuditor, { decision: "RETURNED", reason: "reopen it" })).status).toBe(409);
      expect((await patch(id, { assigneeId: s.systemOwner })).status).toBe(409);
      expect((await patch(id, { assigneeId: null })).status).toBe(409);
      expect((await patch(id, { dueDate: day(30) })).status).toBe(409);
      expect((await patch(id, { dueDate: null })).status).toBe(409);
      expect(await snapshot(id)).toEqual(before);
    });

    it("leaves no task row for the assignee or the audit team", async () => {
      const { id, revisionId } = await submitted();
      expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(1);
      await decide(id, revisionId, auditor(), { decision: "VERIFIED" });
      expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
      expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).toHaveLength(0);
      // Not even a verified action without a due date, or whose assignee has gone, comes back as a flagged row.
      await prisma.correctiveAction.update({ where: { id }, data: { dueDate: null } });
      await prisma.user.update({ where: { id: bso }, data: { deactivatedAt: new Date() } });
      try {
        expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).toHaveLength(0);
      } finally {
        await prisma.user.update({ where: { id: bso }, data: { deactivatedAt: null } });
      }
    });
  });

  describe("My tasks follow the state", () => {
    it("shows the assignee Open, then Awaiting verification, then Returned with the reason, then nothing once Verified", async () => {
      const id = await freshAction("system");
      expect((await tasksFor(bso, "VIEWER", id)).map((row) => row.status)).toEqual(["Open"]);
      expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).toHaveLength(0);

      await submit(id, bso);
      expect(await tasksFor(bso, "VIEWER", id)).toMatchObject([{ status: "Awaiting verification", href: `/corrective-actions?action=${id}` }]);
      const queue = await tasksFor(auditor(), "INTERNAL_AUDITOR", id);
      expect(queue).toMatchObject([{ status: "To verify", tone: "accent" }]);
      expect((await tasksFor(s.secondAuditor, "INTERNAL_AUDITOR", id)).map((row) => row.status)).toEqual(["To verify"]);
      // Other roles have no row for it.
      expect(await tasksFor(s.roleUser.ADMIN, "ADMIN", id)).toHaveLength(0);
      // The System's owner is the target owner and only follows (#589).
      expect((await tasksFor(s.systemOwner, "SYSTEM_OWNER", id)).map((row) => row.status)).toEqual(["Following"]);

      const [revision] = await revisions(id);
      await decide(id, revision.id, auditor(), { decision: "RETURNED", reason: "The link is private" });
      const returned = await tasksFor(bso, "VIEWER", id);
      expect(returned).toMatchObject([{ status: "Returned", tone: "danger" }]);
      expect(returned[0].subtitle).toContain("The link is private");
      expect(await tasksFor(auditor(), "INTERNAL_AUDITOR", id)).toHaveLength(0);

      await submit(id, bso, GOOD);
      const [, second] = await revisions(id);
      await decide(id, second.id, s.secondAuditor, { decision: "VERIFIED" });
      expect(await tasksFor(bso, "VIEWER", id)).toHaveLength(0);
    });
  });

  describe("history", () => {
    it("lists every revision with its references, decision, actor and time", async () => {
      const { id, revisionId } = await submitted();
      await decide(id, revisionId, auditor(), { decision: "RETURNED", reason: "More detail please" });
      await submit(id, bso, { description: "More detail", references: [{ url: "https://example.com/detail", note: "v3" }] });
      const detail = (await getCorrectiveActionDetail(id))!;
      expect(detail.status).toBe("SUBMITTED");
      expect(detail.revisions.map((r) => [r.number, r.decision, r.decidedBy?.id ?? null])).toEqual([[1, "RETURNED", auditor()], [2, null, null]]);
      expect(detail.revisions[0]).toMatchObject({ description: GOOD.description, decisionReason: "More detail please", submittedBy: { id: bso } });
      expect(detail.revisions[0].references.map((r) => r.url)).toEqual(GOOD.references.map((r) => r.url));
      expect(detail.revisions[0].decidedAt).not.toBeNull();
      expect(detail.revisions[1].references).toEqual([{ url: "https://example.com/detail", note: "v3" }]);
    });
  });

  describe("verifying changes nothing else", () => {
    it("leaves the Risk, the Control Assessment, the Organization Control Implementation, inheritance, Evidence and OSCAL Releases as they were", async () => {
      const bothCode = s.bothControls[0];
      const checkUp = s.find(bothCode.code);
      const orgImplementation = await prisma.organizationControlImplementation.upsert({
        where: { controlId: bothCode.id },
        create: { controlId: bothCode.id, status: "FULFILLED" as ControlAssessmentStatus, description: "d", updatedById: s.controlOwner },
        update: { status: "FULFILLED" as ControlAssessmentStatus },
      });
      const id = await freshAction("system", bso, checkUp);
      const { id: revisionId } = await prisma.correctiveActionRevision.create({
        data: { correctiveActionId: id, number: 1, description: "Fixed", submittedById: bso, references: { create: [{ position: 0, url: "https://example.com/e" }] } },
      });
      await prisma.correctiveAction.update({ where: { id }, data: { status: "SUBMITTED" } });

      const systemIds = [s.systemId, ...s.extraSystemIds];
      const controlIds = [bothCode.id];
      const snap = async () => ({
        risks: await prisma.risk.findMany({ where: { OR: [{ systemId: { in: systemIds } }, { checkUp: { internalAuditId: s.auditId } }] }, orderBy: { id: "asc" } }),
        assessments: await prisma.controlAssessment.findMany({ where: { systemId: { in: systemIds } }, orderBy: { id: "asc" } }),
        implementations: await prisma.organizationControlImplementation.findMany({ where: { controlId: { in: controlIds } }, orderBy: { id: "asc" } }),
        evidence: await prisma.evidenceItem.findMany({ where: { controlAssessment: { systemId: { in: systemIds } } }, orderBy: { id: "asc" } }),
        organizationEvidence: await prisma.organizationEvidenceItem.findMany({ where: { organizationControlImplementationId: orgImplementation.id }, orderBy: { id: "asc" } }),
        releases: await prisma.oscalRelease.count({ where: { systemId: { in: systemIds } } }),
        checkUp: await prisma.checkUp.findUniqueOrThrow({ where: { id: checkUp.id }, include: { evaluation: true, response: true } }),
        inherited: await Promise.all(
          systemIds.map(async (systemId) => {
            const own = await prisma.controlAssessment.findUnique({ where: { systemId_controlId: { systemId, controlId: bothCode.id } } });
            return loadEffectiveStatus(systemId, { id: bothCode.id, applicability: "BOTH" }, own ? toOwnAssessment(own) : null, prisma);
          }),
        ),
        events: await prisma.changeEvent.findMany({
          where: { action: { in: ["RISK_STATUS_CHANGED", "ASSESSMENT_STATUS_CHANGED", "ORGANIZATION_IMPLEMENTATION_CHANGED", "OSCAL_RELEASE_MADE", "RISK_LOGGED"] }, OR: [{ systemId: { in: systemIds } }, { systemId: null, detail: { contains: s.suffix } }] },
          orderBy: { id: "asc" },
        }),
      });
      const before = await snap();
      expect(before.risks.length).toBeGreaterThan(0);
      expect(orgImplementation.status).toBe("FULFILLED");

      expect((await decide(id, revisionId, auditor(), { decision: "VERIFIED" })).status).toBe(200);
      expect(await snap()).toEqual(before);
      expect((await read(id)).status).toBe("VERIFIED");

      // A return and a resubmission change none of it either.
      const again = await submitted();
      expect((await decide(again.id, again.revisionId, auditor(), { decision: "RETURNED", reason: "no" })).status).toBe(200);
      const afterReturn = await snap();
      expect(afterReturn.assessments).toEqual(before.assessments);
      expect(afterReturn.implementations).toEqual(before.implementations);
      expect(afterReturn.inherited).toEqual(before.inherited);
    });
  });
});
