import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { evaluateCheckUp, sideEffects } from "@/lib/check-up-evaluations";
import { isEligibleAssignee } from "@/lib/corrective-actions";
import { requestAs } from "@/test/provider-fixtures";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";
import { POST as postEvaluation } from "../[id]/evaluation/route";
import { POST as postAction } from "../[id]/corrective-action/route";

/**
 * The Corrective Action record and its creation (#586, slice 1 of #547). Fixtures only (CI's
 * database is migrated, not seeded): every name and code carries this run's suffix.
 */

const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

describe("Corrective Actions (#586)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let systemPool: typeof s.checkUps;
  let organizationPool: typeof s.checkUps;
  const auditor = () => s.roleUser.INTERNAL_AUDITOR;

  const evaluate = (checkUpId: string, outcome: string, userId: string | null = auditor()) =>
    postEvaluation(requestAs(`/api/check-ups/${checkUpId}/evaluation`, userId, "POST", { outcome, comment: "The control does not work" }), ctx(checkUpId));
  const createAction = (checkUpId: string, userId: string | null = auditor()) =>
    postAction(requestAs(`/api/check-ups/${checkUpId}/corrective-action`, userId, "POST"), ctx(checkUpId));
  const actionOf = (checkUpId: string) => prisma.correctiveAction.findUnique({ where: { checkUpId } });
  const countActions = () => prisma.correctiveAction.count({ where: { checkUp: { internalAuditId: s.auditId } } });

  /** The next unused Check-up of a scope, answered by its recipient. */
  async function fresh(scope: "system" | "organization") {
    const pool = scope === "system" ? systemPool : organizationPool;
    const checkUp = pool.pop()!;
    await s.answer(checkUp.id, scope === "system" ? s.systemOwner : s.controlOwner);
    return checkUp;
  }

  /** A Nonconformity from before Corrective Actions existed: evaluated, with no action. */
  async function legacyNonconformity(scope: "system" | "organization" = "system") {
    const checkUp = await fresh(scope);
    expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);
    await prisma.correctiveAction.delete({ where: { checkUpId: checkUp.id } });
    return checkUp;
  }

  /** Everything creating an action must leave alone, as plain JSON. */
  async function elsewhere(checkUpId: string) {
    return JSON.parse(
      JSON.stringify({
        audit: await prisma.internalAudit.findUnique({ where: { id: s.auditId } }),
        checkUp: await prisma.checkUp.findUnique({
          where: { id: checkUpId },
          include: { evaluation: true, response: { include: { answers: { orderBy: { id: "asc" } } } }, withdrawal: true, risk: { include: { milestones: true } } },
        }),
        assessments: await prisma.controlAssessment.findMany({ where: { systemId: s.systemId }, orderBy: { id: "asc" } }),
        events: await prisma.changeEvent.findMany({ where: { OR: [{ systemId: s.systemId }, { systemId: null, detail: { contains: s.suffix } }] }, orderBy: { id: "asc" } }),
      }),
    );
  }

  beforeAll(async () => {
    s = await createCheckUpScenario("586", { systemControls: 14, organizationControls: 8 });
    systemPool = s.checkUps.filter((c) => c.target.kind === "system");
    organizationPool = s.checkUps.filter((c) => c.target.kind === "organization");
  });

  afterAll(async () => {
    await prisma.correctiveAction.deleteMany({ where: { checkUp: { internalAuditId: s.auditId } } });
    await s.cleanup();
  });

  describe("a new Nonconformity", () => {
    it("creates exactly one Open action with the Risk, for a System Check-up, assigned to the System's owner", async () => {
      const checkUp = await fresh("system");
      expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);

      const action = await actionOf(checkUp.id);
      expect(action).toMatchObject({ status: "OPEN", assigneeId: s.systemOwner, dueDate: null, createdById: auditor() });
      expect(await prisma.correctiveAction.count({ where: { checkUpId: checkUp.id } })).toBe(1);
      const risk = await prisma.risk.findUnique({ where: { checkUpId: checkUp.id } });
      expect(risk).toMatchObject({ systemId: s.systemId, status: "OPEN" });
      expect(risk!.mitigationPlan).toBeNull();
      expect(risk!.deadline).toBeNull();
    });

    it("does the same for an Organization Check-up, assigned to the Control Owner", async () => {
      const checkUp = await fresh("organization");
      expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);
      expect(await actionOf(checkUp.id)).toMatchObject({ status: "OPEN", assigneeId: s.controlOwner, createdById: auditor() });
      expect(await prisma.risk.findUnique({ where: { checkUpId: checkUp.id } })).toMatchObject({ systemId: null });
    });

    it.each(["CONFORMING", "OBSERVATION"])("creates no action for %s", async (outcome) => {
      const checkUp = await fresh("system");
      expect((await evaluate(checkUp.id, outcome)).status).toBe(201);
      expect(await actionOf(checkUp.id)).toBeNull();
    });

    it("leaves the action unassigned when the System's owner is deactivated", async () => {
      const checkUp = await fresh("system");
      await prisma.user.update({ where: { id: s.systemOwner }, data: { deactivatedAt: new Date() } });
      try {
        expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);
      } finally {
        await prisma.user.update({ where: { id: s.systemOwner }, data: { deactivatedAt: null } });
      }
      expect(await actionOf(checkUp.id)).toMatchObject({ assigneeId: null, status: "OPEN" });
    });

    it("leaves the action unassigned when the recipient is an Internal Auditor", async () => {
      const checkUp = await fresh("organization");
      await prisma.control.update({ where: { id: checkUp.control.id }, data: { ownerId: s.secondAuditor } });
      try {
        expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);
      } finally {
        await prisma.control.update({ where: { id: checkUp.control.id }, data: { ownerId: s.controlOwner } });
      }
      expect(await actionOf(checkUp.id)).toMatchObject({ assigneeId: null });
    });

    it("leaves the action unassigned when the Control has no Control Owner", async () => {
      const checkUp = await fresh("organization");
      await prisma.control.update({ where: { id: checkUp.control.id }, data: { ownerId: null } });
      try {
        expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);
      } finally {
        await prisma.control.update({ where: { id: checkUp.control.id }, data: { ownerId: s.controlOwner } });
      }
      expect(await actionOf(checkUp.id)).toMatchObject({ assigneeId: null });
    });

    it("follows the owner at evaluation time, not at launch", async () => {
      const checkUp = await fresh("system");
      await prisma.system.update({ where: { id: s.systemId }, data: { ownerId: s.roleUser.ADMIN } });
      try {
        expect((await evaluate(checkUp.id, "NONCONFORMITY")).status).toBe(201);
      } finally {
        await prisma.system.update({ where: { id: s.systemId }, data: { ownerId: s.systemOwner } });
      }
      expect(await actionOf(checkUp.id)).toMatchObject({ assigneeId: s.roleUser.ADMIN });
    });

    it("rolls the action back with the evaluation and the Risk when a later side effect fails", async () => {
      const checkUp = await fresh("system");
      const original = sideEffects.onEvaluated;
      const spy = vi.spyOn(sideEffects, "onEvaluated").mockImplementation(async (evaluated) => {
        await original(evaluated);
        throw new Error("boom");
      });
      try {
        await expect(evaluateCheckUp(checkUp.id, { id: auditor(), role: "INTERNAL_AUDITOR" }, { outcome: "NONCONFORMITY", comment: "x" })).rejects.toThrow("boom");
      } finally {
        spy.mockRestore();
      }
      expect(await actionOf(checkUp.id)).toBeNull();
      expect(await prisma.risk.count({ where: { checkUpId: checkUp.id } })).toBe(0);
      expect(await prisma.checkUpEvaluation.count({ where: { checkUpId: checkUp.id } })).toBe(0);
    });

    it("creates one action when two evaluations run at once, and the loser changes nothing", async () => {
      const checkUp = await fresh("system");
      const responses = await Promise.all([evaluate(checkUp.id, "NONCONFORMITY"), evaluate(checkUp.id, "NONCONFORMITY", s.secondAuditor)]);
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await prisma.correctiveAction.count({ where: { checkUpId: checkUp.id } })).toBe(1);
      expect(await prisma.risk.count({ where: { checkUpId: checkUp.id } })).toBe(1);
    });
  });

  describe("eligibility", () => {
    const eligible = (userId: string, systemId: string | null) => prisma.$transaction((tx) => isEligibleAssignee(tx, userId, systemId));

    it("accepts an active User who can see the System and is not an Internal Auditor", async () => {
      expect(await eligible(s.systemOwner, s.systemId)).toBe(true);
      expect(await eligible(s.roleUser.ADMIN, s.systemId)).toBe(true);
      expect(await eligible(s.controlOwner, null)).toBe(true);
    });

    it("refuses an Internal Auditor, a deactivated User, a User who can't see the System and an unknown id", async () => {
      expect(await eligible(auditor(), s.systemId)).toBe(false);
      expect(await eligible(auditor(), null)).toBe(false);
      // A Viewer who doesn't own the System sees only Onboarded Systems, and the fixture System is not.
      expect(await eligible(s.roleUser.VIEWER, s.systemId)).toBe(false);
      expect(await eligible(s.roleUser.VIEWER, null)).toBe(true);
      expect(await eligible("no-such-user", null)).toBe(false);
      await prisma.user.update({ where: { id: s.controlOwner }, data: { deactivatedAt: new Date() } });
      try {
        expect(await eligible(s.controlOwner, null)).toBe(false);
      } finally {
        await prisma.user.update({ where: { id: s.controlOwner }, data: { deactivatedAt: null } });
      }
    });
  });

  describe("creating one for an existing Nonconformity", () => {
    it("creates it, with the recipient as assignee, and writes nothing else", async () => {
      const checkUp = await legacyNonconformity();
      const before = await elsewhere(checkUp.id);
      const response = await createAction(checkUp.id);
      expect(response.status).toBe(201);
      expect(await actionOf(checkUp.id)).toMatchObject({ status: "OPEN", assigneeId: s.systemOwner, createdById: auditor() });
      expect((await response.json()).correctiveAction.id).toBe((await actionOf(checkUp.id))!.id);
      expect(await elsewhere(checkUp.id)).toEqual(before);
    });

    it("works for an Organization Check-up", async () => {
      const checkUp = await legacyNonconformity("organization");
      expect((await createAction(checkUp.id, s.secondAuditor)).status).toBe(201);
      expect(await actionOf(checkUp.id)).toMatchObject({ assigneeId: s.controlOwner, createdById: s.secondAuditor });
    });

    it("works after the Internal Audit has closed, leaving the evaluation and every audit record untouched", async () => {
      const checkUp = await legacyNonconformity();
      await prisma.internalAudit.update({ where: { id: s.auditId }, data: { status: "CLOSED" } });
      try {
        const before = await elsewhere(checkUp.id);
        expect((await createAction(checkUp.id)).status).toBe(201);
        expect(await actionOf(checkUp.id)).toMatchObject({ status: "OPEN" });
        expect(await elsewhere(checkUp.id)).toEqual(before);
      } finally {
        await prisma.internalAudit.update({ where: { id: s.auditId }, data: { status: "LAUNCHED" } });
      }
    });

    it("refuses a second attempt with a 409 and changes nothing", async () => {
      const checkUp = await legacyNonconformity();
      expect((await createAction(checkUp.id)).status).toBe(201);
      const before = JSON.parse(JSON.stringify({ action: await actionOf(checkUp.id), rest: await elsewhere(checkUp.id) }));
      const response = await createAction(checkUp.id, s.secondAuditor);
      expect(response.status).toBe(409);
      expect((await response.json()).error).toMatch(/already has/);
      expect(JSON.parse(JSON.stringify({ action: await actionOf(checkUp.id), rest: await elsewhere(checkUp.id) }))).toEqual(before);
    });

    it("creates exactly one when attempts run at once", async () => {
      const checkUp = await legacyNonconformity();
      const responses = await Promise.all([1, 2, 3, 4].map((i) => createAction(checkUp.id, i % 2 ? auditor() : s.secondAuditor)));
      expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
      expect(await prisma.correctiveAction.count({ where: { checkUpId: checkUp.id } })).toBe(1);
    });

    it("refuses a Check-up that isn't a Nonconformity (unevaluated, Conforming, Observation)", async () => {
      const unevaluated = await fresh("system");
      const conforming = await fresh("system");
      const observation = await fresh("organization");
      await evaluate(conforming.id, "CONFORMING");
      await evaluate(observation.id, "OBSERVATION");
      const before = await countActions();
      for (const checkUp of [unevaluated, conforming, observation]) {
        const response = await createAction(checkUp.id);
        expect(response.status).toBe(409);
        expect((await response.json()).error).toMatch(/Nonconformity/);
        expect(await actionOf(checkUp.id)).toBeNull();
      }
      expect(await countActions()).toBe(before);
    });

    it("refuses every role but the Internal Auditor (403), a missing user (401) and an unknown Check-up (404), changing nothing", async () => {
      const checkUp = await legacyNonconformity();
      const before = await elsewhere(checkUp.id);
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) {
        expect((await createAction(checkUp.id, s.roleUser[role])).status, role).toBe(403);
      }
      for (const userId of [s.systemOwner, s.controlOwner]) expect((await createAction(checkUp.id, userId)).status).toBe(403);
      expect((await createAction(checkUp.id, null)).status).toBe(401);
      expect((await createAction("no-such-check-up")).status).toBe(404);
      expect(await actionOf(checkUp.id)).toBeNull();
      expect(await elsewhere(checkUp.id)).toEqual(before);
    });
  });
});
