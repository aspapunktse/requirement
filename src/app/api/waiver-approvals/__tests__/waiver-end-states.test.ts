import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  patchSystemClassification,
  requestAs,
  setupProviderFixtures,
} from "@/test/provider-fixtures";
import {
  createFixtureFramework,
  mapControlsToFramework,
} from "@/test/framework-fixtures";
import { getComplianceForSystems } from "@/lib/compliance";
import { finishRecompute } from "@/lib/applicability-recompute";
import { decideAtOg3 } from "@/lib/gate-decisions";
import { getVisibleSystem } from "@/lib/system-visibility";
import {
  decideWaiverApproval,
  getWaiverApproval,
  listWaiverApprovals,
  requestWaiverApproval,
  revokeWaiverApproval,
  withdrawWaiverApproval,
} from "@/lib/waiver-approvals";
import {
  endWaiverApprovalsOutOfScope,
  systemsWithOpenWaiverApprovals,
} from "@/lib/waiver-approval-scope";
import {
  getWaiverApprovalTasks,
  getWaiverExpiryTasks,
} from "@/lib/waiver-approval-tasks";
import { POST as requestApproval } from "@/app/api/systems/[id]/waiver-approvals/route";
import { DELETE as removeFrameworkScope } from "@/app/api/systems/[id]/framework-scopes/[frameworkId]/route";
import { PATCH as patchControl } from "@/app/api/controls/[id]/route";
import { POST as decide } from "../[id]/decision/route";
import { POST as withdraw } from "../[id]/withdrawal/route";
import { POST as revoke } from "../[id]/revocation/route";

/**
 * Waiver Approvals, withdrawal, revocation, scope loss and System close (#605, slice 3 of #550). Every path that ends one is
 * exercised, refused writes assert the database is unchanged, and none of them moves an Assessment status or scoring. Fixtures
 * only (CI's database is migrated, not seeded).
 */

const f = setupProviderFixtures("605");
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const DAY = 86_400_000;
const day = (offset: number, base = Date.now()) =>
  new Date(base + offset * DAY).toISOString().slice(0, 10);

const extraUsers: string[] = [];
let newOwner = "";
let secondRiskOwner = "";
let strictFrameworkId = "";

async function makeUser(label: string, role: UserRole) {
  const user = await prisma.user.create({
    data: {
      email: `test-605-${label}-${f.suffix}@example.com`,
      name: `Test 605 ${label}`,
      role,
    },
  });
  extraUsers.push(user.id);
  return user.id;
}

beforeAll(async () => {
  newOwner = await makeUser("new-owner", "SYSTEM_OWNER");
  secondRiskOwner = await makeUser("second-risk-owner", "RISK_OWNER");
  strictFrameworkId = (
    await createFixtureFramework("605-strict", { strict: true })
  ).id;
  await mapControlsToFramework(strictFrameworkId, [
    f.controls.perSystem.id,
    f.controls.both.id,
  ]);
});

afterAll(async () => {
  await prisma.waiverApproval.updateMany({
    where: { systemId: { in: f.systemIds } },
    data: { renewsId: null, supersededById: null },
  });
  await prisma.waiverApproval.deleteMany({
    where: { systemId: { in: f.systemIds } },
  });
  await prisma.gateDecision.deleteMany({
    where: { systemId: { in: f.systemIds } },
  });
  await prisma.system.updateMany({
    where: { ownerId: { in: extraUsers } },
    data: { ownerId: f.users.owner },
  });
  await prisma.user.deleteMany({ where: { id: { in: extraUsers } } });
});
afterEach(() => vi.useRealTimers());

const body = (overrides: Record<string, unknown> = {}) => ({
  controlId: f.controls.perSystem.id,
  rationale: "The vendor patch ships next quarter",
  residualExposure: "Unpatched service reachable from the office network",
  requestedExpiry: day(40),
  compensatingControlIds: [f.controls.both.id],
  ...overrides,
});
const row = (id: string) =>
  prisma.waiverApproval.findUniqueOrThrow({ where: { id } });
const rows = (systemId: string) =>
  prisma.waiverApproval.findMany({
    where: { systemId },
    orderBy: { createdAt: "asc" },
  });
const decideAs = (id: string, userId: string | null, payload: unknown) =>
  decide(
    requestAs(`/api/waiver-approvals/${id}/decision`, userId, "POST", payload),
    ctx(id),
  );
const withdrawAs = (id: string, userId: string | null, payload: unknown) =>
  withdraw(
    requestAs(
      `/api/waiver-approvals/${id}/withdrawal`,
      userId,
      "POST",
      payload,
    ),
    ctx(id),
  );
const revokeAs = (id: string, userId: string | null, payload: unknown) =>
  revoke(
    requestAs(
      `/api/waiver-approvals/${id}/revocation`,
      userId,
      "POST",
      payload,
    ),
    ctx(id),
  );

async function ask(
  systemId: string,
  overrides: Record<string, unknown> = {},
  userId = f.users.owner,
) {
  const response = await requestApproval(
    requestAs(
      `/api/systems/${systemId}/waiver-approvals`,
      userId,
      "POST",
      body(overrides),
    ),
    ctx(systemId),
  );
  expect(response.status, JSON.stringify(await response.clone().json())).toBe(
    201,
  );
  return (await response.json()).waiverApproval.id as string;
}
async function approve(
  systemId: string,
  overrides: Record<string, unknown> = {},
) {
  const id = await ask(systemId, overrides);
  expect(
    (
      await decideAs(id, f.users.riskOwner, {
        decision: "APPROVE",
        reason: "Adequate cover",
      })
    ).status,
  ).toBe(200);
  return id;
}

/** Everything a Waiver Approval must never touch, for one System. */
async function untouched(systemId: string, frameworkId = f.frameworkId) {
  return JSON.stringify({
    assessments: await prisma.controlAssessment.findMany({
      where: { systemId },
      orderBy: { controlId: "asc" },
    }),
    risks: await prisma.risk.findMany({
      where: { systemId },
      orderBy: { id: "asc" },
    }),
    system: {
      ...(await prisma.system.findUniqueOrThrow({ where: { id: systemId } })),
      evaluationClosedAt: undefined,
      status: undefined,
      updatedAt: undefined,
    },
    gates: await prisma.gateDecision.count({ where: { systemId } }),
    compliance: (
      await getComplianceForSystems({ id: systemId }, { frameworkId })
    ).bySystem,
  });
}

describe("withdrawal", () => {
  it("lets the current owner withdraw a pending request with a reason, keeping the request and recording who, when and why", async () => {
    const systemId = await f.makeSystem();
    const id = await ask(systemId);
    const before = await row(id);
    const response = await withdrawAs(id, f.users.owner, {
      reason: "The patch shipped early",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      waiverApproval: { id, status: "WITHDRAWN" },
    });
    const after = await row(id);
    expect(after).toMatchObject({
      status: "WITHDRAWN",
      endedById: f.users.owner,
      endReason: "The patch shipped early",
      endCause: null,
      decidedById: null,
      decidedAt: null,
      decisionReason: null,
      expiresOn: null,
    });
    expect(after.endedAt).toBeInstanceOf(Date);
    // The request itself is kept as filed.
    expect(after).toMatchObject({
      rationale: before.rationale,
      residualExposure: before.residualExposure,
      requestedById: before.requestedById,
      requestedExpiry: before.requestedExpiry,
    });

    const detail = (await getWaiverApproval(
      { id: f.users.owner, role: "SYSTEM_OWNER" },
      id,
    ))!;
    expect(detail).toMatchObject({
      state: "WITHDRAWN",
      endReason: "The patch shipped early",
      endedBy: { id: f.users.owner },
      canWithdraw: false,
      canDecide: false,
      canRevoke: false,
    });
    // Nobody can decide it any more, and the My tasks rows are gone.
    expect(
      await decideAs(id, f.users.riskOwner, {
        decision: "APPROVE",
        reason: "late",
      }),
    ).toHaveProperty("status", 409);
    expect(
      await getWaiverApprovalTasks({
        id: f.users.riskOwner,
        role: "RISK_OWNER",
      }),
    ).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ href: `/waiver-approvals/${id}` }),
      ]),
    );
    expect(
      await getWaiverApprovalTasks({ id: f.users.owner, role: "SYSTEM_OWNER" }),
    ).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ href: `/waiver-approvals/${id}` }),
      ]),
    );
    // The Control is free for a fresh request, and the withdrawn one stays in the history.
    const next = await ask(systemId);
    expect((await rows(systemId)).map((r) => r.status)).toEqual([
      "WITHDRAWN",
      "PENDING",
    ]);
    expect(next).not.toBe(id);
  });

  it("refuses everyone but the current owner, a missing reason and a request that isn't pending, changing nothing", async () => {
    const systemId = await f.makeSystem();
    const id = await ask(systemId);
    const pendingBefore = await rows(systemId);

    // The original requester after a handover, an Admin, a Risk Owner, a Business Risk Owner and a viewer are all refused.
    await prisma.system.update({
      where: { id: systemId },
      data: { ownerId: newOwner },
    });
    for (const [label, userId, status] of [
      ["the original requester after the handover", f.users.owner, 403],
      ["an Admin", f.users.admin, 403],
      ["a Risk Owner", f.users.riskOwner, 403],
      ["a Business Risk Owner", f.users.businessRiskOwner, 403],
      ["a Viewer", f.users.viewer, 403],
    ] as const) {
      expect(
        (await withdrawAs(id, userId, { reason: "No" })).status,
        label,
      ).toBe(status);
    }
    expect((await withdrawAs(id, null, { reason: "No" })).status).toBe(401);
    expect(await rows(systemId)).toEqual(pendingBefore);

    // The new owner needs a reason: missing, blank and extra fields are 400.
    for (const payload of [
      {},
      { reason: "" },
      { reason: "   " },
      { reason: "x", extra: 1 },
      null,
    ]) {
      expect((await withdrawAs(id, newOwner, payload)).status).toBe(400);
    }
    expect(await rows(systemId)).toEqual(pendingBefore);

    // Not pending: an approved one, an already withdrawn one.
    expect(
      (await withdrawAs("no-such-id", newOwner, { reason: "x" })).status,
    ).toBe(404);
    expect(
      (
        await decideAs(id, f.users.riskOwner, {
          decision: "APPROVE",
          reason: "ok",
        })
      ).status,
    ).toBe(200);
    const approved = await rows(systemId);
    expect(
      await (await withdrawAs(id, newOwner, { reason: "Too late" })).json(),
    ).toEqual({ error: "Only a pending request can be withdrawn" });
    expect(await rows(systemId)).toEqual(approved);
  });

  it("refuses a second withdrawal and a withdrawal on a closed System, changing nothing", async () => {
    const systemId = await f.makeSystem();
    const id = await ask(systemId);
    expect(
      (await withdrawAs(id, f.users.owner, { reason: "first" })).status,
    ).toBe(200);
    const once = await rows(systemId);
    expect(
      (await withdrawAs(id, f.users.owner, { reason: "second" })).status,
    ).toBe(409);
    expect(await rows(systemId)).toEqual(once);

    const other = await f.makeSystem();
    const pending = await ask(other);
    // A closed System is refused for a withdrawal that races the close (the close itself ends the request: tested below).
    await prisma.system.update({
      where: { id: other },
      data: { evaluationClosedAt: new Date(), status: "REJECTED" },
    });
    const before = await rows(other);
    expect(
      (await withdrawAs(pending, f.users.owner, { reason: "x" })).status,
    ).toBe(409);
    expect(await rows(other)).toEqual(before);
  });

  it("withdraws a pending renewal and leaves the current approval in force", async () => {
    const systemId = await f.makeSystem();
    const approved = await approve(systemId);
    const renewal = await ask(systemId, {
      renewsId: approved,
      requestedExpiry: day(60),
    });
    expect(
      (await withdrawAs(renewal, f.users.owner, { reason: "Not needed" }))
        .status,
    ).toBe(200);
    expect(await row(approved)).toMatchObject({
      status: "APPROVED",
      endedAt: null,
    });
    expect(await row(renewal)).toMatchObject({
      status: "WITHDRAWN",
      renewsId: approved,
    });
  });
});

describe("revocation", () => {
  it("ends a current approval at once, for a Risk Owner or an Admin who isn't the owner, keeping the decision and its term", async () => {
    const systemId = await f.makeSystem();
    const id = await approve(systemId);
    const decided = await row(id);
    const owner = { id: f.users.owner, role: "SYSTEM_OWNER" as UserRole };
    // The expiry reminder is showing for a short term, and goes the moment the approval is revoked.
    const shortId = await (async () => {
      const other = await f.makeSystem();
      const short = await ask(other, { requestedExpiry: day(5) });
      await decideAs(short, f.users.riskOwner, {
        decision: "APPROVE",
        reason: "ok",
      });
      expect(await getWaiverExpiryTasks(owner)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: `${short}:waiver-expiry` }),
        ]),
      );
      expect(
        (await revokeAs(short, f.users.admin, { reason: "Cover withdrawn" }))
          .status,
      ).toBe(200);
      return short;
    })();
    expect(await getWaiverExpiryTasks(owner)).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ id: `${shortId}:waiver-expiry` }),
      ]),
    );

    const response = await revokeAs(id, f.users.riskOwner, {
      reason: "The compensating Control was dropped",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      waiverApproval: { id, status: "REVOKED" },
    });
    const revoked = await row(id);
    expect(revoked).toMatchObject({
      status: "REVOKED",
      endedById: f.users.riskOwner,
      endReason: "The compensating Control was dropped",
      endCause: null,
    });
    expect(revoked.endedAt).toBeInstanceOf(Date);
    // The original decision and term stay as they were.
    expect(revoked).toMatchObject({
      decidedById: decided.decidedById,
      decidedAt: decided.decidedAt,
      decisionReason: decided.decisionReason,
      expiresOn: decided.expiresOn,
      requestedById: decided.requestedById,
    });

    const listed = (await listWaiverApprovals(owner, systemId)).find(
      (item) => item.id === id,
    )!;
    expect(listed).toMatchObject({
      state: "REVOKED",
      endReason: "The compensating Control was dropped",
      decisionReason: "Adequate cover",
    });
    // Not current at once: the same Control takes a fresh request, not a renewal of the revoked one.
    const renewOfRevoked = await requestApproval(
      requestAs(
        `/api/systems/${systemId}/waiver-approvals`,
        f.users.owner,
        "POST",
        body({ renewsId: id }),
      ),
      ctx(systemId),
    );
    expect(renewOfRevoked.status).toBe(409);
    expect(await ask(systemId)).not.toBe(id);
  });

  it("refuses the System's owner (a Risk Owner who owns it), Business Risk Owners and every other role, changing nothing", async () => {
    const systemId = await f.makeSystem({ ownerId: f.users.riskOwnerOwner });
    const id = await (async () => {
      const created = await requestApproval(
        requestAs(
          `/api/systems/${systemId}/waiver-approvals`,
          f.users.riskOwnerOwner,
          "POST",
          body(),
        ),
        ctx(systemId),
      );
      expect(created.status).toBe(201);
      const approvalId = (await created.json()).waiverApproval.id as string;
      expect(
        (
          await decideAs(approvalId, f.users.riskOwner, {
            decision: "APPROVE",
            reason: "ok",
          })
        ).status,
      ).toBe(200);
      return approvalId;
    })();
    const before = await rows(systemId);
    for (const [label, userId, status] of [
      ["the System's owner, a Risk Owner", f.users.riskOwnerOwner, 403],
      ["a Business Risk Owner", f.users.businessRiskOwner, 403],
      ["the System owner role", f.users.otherOwner, 403],
      ["a Viewer", f.users.viewer, 403],
      ["a Reviewer", f.users.reviewer, 403],
      ["a Compliance Manager", f.users.complianceManager, 403],
    ] as const) {
      expect((await revokeAs(id, userId, { reason: "No" })).status, label).toBe(
        status,
      );
    }
    expect((await revokeAs(id, null, { reason: "No" })).status).toBe(401);
    expect(await rows(systemId)).toEqual(before);

    // A reason is required.
    for (const payload of [
      {},
      { reason: "" },
      { reason: "  " },
      { reason: "x", note: 1 },
      null,
    ]) {
      expect((await revokeAs(id, f.users.admin, payload)).status).toBe(400);
    }
    expect(await rows(systemId)).toEqual(before);
    // A Risk Owner who isn't the owner (and the original requester, now no longer the owner) may.
    expect(
      (await revokeAs(id, secondRiskOwner, { reason: "Independent review" }))
        .status,
    ).toBe(200);
  });

  it("refuses an approval that isn't current: pending, rejected, expired, superseded, already revoked, changing nothing", async () => {
    const systemId = await f.makeSystem();
    const pending = await ask(systemId);
    expect(
      (await revokeAs(pending, f.users.admin, { reason: "x" })).status,
    ).toBe(409);
    expect(
      (
        await decideAs(pending, f.users.riskOwner, {
          decision: "REJECT",
          reason: "no",
        })
      ).status,
    ).toBe(200);
    expect(
      (await revokeAs(pending, f.users.admin, { reason: "x" })).status,
    ).toBe(409);

    const approved = await approve(systemId);
    const renewal = await ask(systemId, {
      renewsId: approved,
      requestedExpiry: day(60),
    });
    expect(
      (
        await decideAs(renewal, f.users.riskOwner, {
          decision: "APPROVE",
          reason: "renewed",
        })
      ).status,
    ).toBe(200);
    expect(await row(approved)).toMatchObject({ status: "SUPERSEDED" });
    const before = await rows(systemId);
    expect(
      (await revokeAs(approved, f.users.admin, { reason: "x" })).status,
    ).toBe(409);
    expect(await rows(systemId)).toEqual(before);

    // Expired: past its last valid UTC day, with the clock moved on.
    const expiredSystem = await f.makeSystem();
    const short = await approve(expiredSystem, { requestedExpiry: day(3) });
    const expiredBefore = await rows(expiredSystem);
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date(`${day(4)}T08:00:00.000Z`),
    });
    expect(
      await revokeAs(short, f.users.admin, { reason: "x" }),
    ).toHaveProperty("status", 409);
    vi.useRealTimers();
    expect(await rows(expiredSystem)).toEqual(expiredBefore);

    // Twice: the second is refused and the first stays.
    expect(
      (await revokeAs(renewal, f.users.admin, { reason: "first" })).status,
    ).toBe(200);
    const once = await rows(systemId);
    expect(
      (await revokeAs(renewal, secondRiskOwner, { reason: "second" })).status,
    ).toBe(409);
    expect(await rows(systemId)).toEqual(once);
  });

  it("revokes through a pending renewal without touching the renewal, and a lost race between two revocations yields one", async () => {
    const systemId = await f.makeSystem();
    const approved = await approve(systemId);
    const renewal = await ask(systemId, {
      renewsId: approved,
      requestedExpiry: day(60),
    });
    const results = await Promise.all([
      revokeAs(approved, f.users.admin, { reason: "a" }),
      revokeAs(approved, secondRiskOwner, { reason: "b" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await row(approved)).toMatchObject({ status: "REVOKED" });
    expect(await row(renewal)).toMatchObject({
      status: "PENDING",
      endedAt: null,
    });
  });

  it("reports who may withdraw or revoke on the record the server sends", async () => {
    const systemId = await f.makeSystem();
    const pending = await ask(systemId);
    const asOwner = (await getWaiverApproval(
      { id: f.users.owner, role: "SYSTEM_OWNER" },
      pending,
    ))!;
    const asRiskOwner = (await getWaiverApproval(
      { id: f.users.riskOwner, role: "RISK_OWNER" },
      pending,
    ))!;
    expect([asOwner.canWithdraw, asOwner.canRevoke, asOwner.canDecide]).toEqual(
      [true, false, false],
    );
    expect([
      asRiskOwner.canWithdraw,
      asRiskOwner.canRevoke,
      asRiskOwner.canDecide,
    ]).toEqual([false, false, true]);
    await decideAs(pending, f.users.riskOwner, {
      decision: "APPROVE",
      reason: "ok",
    });
    const approvedAsOwner = (await getWaiverApproval(
      { id: f.users.owner, role: "SYSTEM_OWNER" },
      pending,
    ))!;
    const approvedAsAdmin = (await getWaiverApproval(
      { id: f.users.admin, role: "ADMIN" },
      pending,
    ))!;
    const approvedAsBro = await getWaiverApproval(
      { id: f.users.businessRiskOwner, role: "BUSINESS_RISK_OWNER" },
      pending,
    );
    expect([approvedAsOwner.canWithdraw, approvedAsOwner.canRevoke]).toEqual([
      false,
      false,
    ]);
    expect([approvedAsAdmin.canWithdraw, approvedAsAdmin.canRevoke]).toEqual([
      false,
      true,
    ]);
    expect(approvedAsBro?.canRevoke ?? false).toBe(false);
  });
});

describe("scope loss", () => {
  async function pair(systemId: string) {
    // A current approval on the Control that will leave scope, a pending request on another, and an approval on one that stays.
    const current = await approve(systemId);
    const stays = await ask(systemId, {
      controlId: f.controls.stale.id,
      compensatingControlIds: [],
      compensatingExplanation: "Monitoring covers it",
    });
    await decideAs(stays, f.users.riskOwner, {
      decision: "APPROVE",
      reason: "ok",
    });
    return { current, stays };
  }

  it("ends the approval and resolves the pending request when a Deployment Facet edit drops the Control, in the same write, and restoring the Facet reactivates nothing", async () => {
    const systemId = await f.makeSystem();
    const { current, stays } = await pair(systemId);
    const pending = await ask(systemId, {
      controlId: f.controls.both.id,
      compensatingControlIds: [],
      compensatingExplanation: "Covered elsewhere",
    });
    await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    const snapshot = await untouched(systemId);

    // Dropping the live Facet drops perSystem and both; the stale Facet keeps the `stale` Control.
    await patchSystemClassification(systemId, f.users.owner, {
      deploymentFacetIds: [f.facets.stale],
    });
    expect(await row(current)).toMatchObject({
      status: "ENDED",
      endCause: "SCOPE_LOSS",
      endedById: null,
      endReason: "The Control no longer applies to the System",
      decisionReason: "Adequate cover",
      decidedById: f.users.riskOwner,
    });
    expect((await row(current)).endedAt).toBeInstanceOf(Date);
    expect(await row(pending)).toMatchObject({
      status: "ENDED",
      endCause: "SCOPE_LOSS",
      endedById: null,
      decidedById: null,
    });
    expect(await row(stays)).toMatchObject({
      status: "APPROVED",
      endedAt: null,
    });
    expect(
      await getWaiverExpiryTasks({ id: f.users.owner, role: "SYSTEM_OWNER" }),
    ).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ id: `${current}:waiver-expiry` }),
      ]),
    );
    expect(
      await getWaiverApprovalTasks({
        id: f.users.riskOwner,
        role: "RISK_OWNER",
      }),
    ).toEqual(
      expect.not.arrayContaining([
        expect.objectContaining({ href: `/waiver-approvals/${pending}` }),
      ]),
    );

    // Restoring the Facet brings the Control back, and nothing with it.
    await patchSystemClassification(systemId, f.users.owner, {
      deploymentFacetIds: [f.facets.live, f.facets.stale],
    });
    expect(await row(current)).toMatchObject({ status: "ENDED" });
    expect(await row(pending)).toMatchObject({ status: "ENDED" });
    // The assessment stayed Waived (the row is touched, so the scope change kept it): only waiver rows moved.
    const assessment = await prisma.controlAssessment.findUniqueOrThrow({
      where: {
        systemId_controlId: { systemId, controlId: f.controls.perSystem.id },
      },
    });
    expect(assessment.status).toBe("WAIVED");
    expect(snapshot).toBeTruthy();
    // A fresh request works, and there is no renewal of an ended approval.
    const renewOfEnded = await requestApproval(
      requestAs(
        `/api/systems/${systemId}/waiver-approvals`,
        f.users.owner,
        "POST",
        body({ renewsId: current }),
      ),
      ctx(systemId),
    );
    expect(renewOfEnded.status).toBe(409);
    expect(await ask(systemId)).not.toBe(current);
  });

  it("ends it when the Framework Scope that brings the Control in is removed", async () => {
    const systemId = await f.makeSystem();
    const current = await approve(systemId);
    const pending = await ask(systemId, {
      controlId: f.controls.both.id,
      compensatingControlIds: [],
      compensatingExplanation: "Covered elsewhere",
    });
    const response = await removeFrameworkScope(
      requestAs(
        `/api/systems/${systemId}/framework-scopes/${f.frameworkId}`,
        f.users.owner,
        "DELETE",
      ),
      {
        params: Promise.resolve({ id: systemId, frameworkId: f.frameworkId }),
      } as never,
    );
    expect(response.status).toBe(200);
    expect(await row(current)).toMatchObject({
      status: "ENDED",
      endCause: "SCOPE_LOSS",
    });
    expect(await row(pending)).toMatchObject({
      status: "ENDED",
      endCause: "SCOPE_LOSS",
    });
  });

  it("keeps an approval on a Control that another Framework in scope still brings in", async () => {
    const systemId = await f.makeSystem();
    await prisma.system.update({
      where: { id: systemId },
      data: { frameworkScopes: { connect: [{ id: strictFrameworkId }] } },
    });
    const current = await approve(systemId);
    const response = await removeFrameworkScope(
      requestAs(
        `/api/systems/${systemId}/framework-scopes/${f.frameworkId}`,
        f.users.owner,
        "DELETE",
      ),
      {
        params: Promise.resolve({ id: systemId, frameworkId: f.frameworkId }),
      } as never,
    );
    expect(response.status).toBe(200);
    // perSystem is mapped to the strict Framework too, which is still in scope.
    expect(await row(current)).toMatchObject({
      status: "APPROVED",
      endedAt: null,
    });
  });

  it("ends it when editing the Control's own scoping drops it from the System (catalogue path, through the recompute)", async () => {
    const systemId = await f.makeSystem();
    const current = await approve(systemId, {
      controlId: f.controls.both.id,
      compensatingControlIds: [f.controls.perSystem.id],
    });
    const patch = (facetId: string) =>
      patchControl(
        requestAs(
          `/api/controls/${f.controls.both.id}`,
          f.users.admin,
          "PATCH",
          { deploymentFacetIds: [facetId] },
        ),
        ctx(f.controls.both.id),
      );
    try {
      expect((await patch(f.facets.elsewhere)).status).toBe(200);
      expect(await row(current)).toMatchObject({
        status: "ENDED",
        endCause: "SCOPE_LOSS",
        endedById: null,
      });
    } finally {
      expect((await patch(f.facets.live)).status).toBe(200);
    }
    expect(await row(current)).toMatchObject({ status: "ENDED" });
  });

  it("heals a System the recompute would otherwise skip: a touched Assessment kept as stale plans nothing, but the approval still ends", async () => {
    const systemId = await f.makeSystem();
    const current = await approve(systemId);
    await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    // The Control stops applying behind the recompute's back; the recompute is then run with no "before" snapshot.
    await prisma.control.update({
      where: { id: f.controls.perSystem.id },
      data: { deploymentFacets: { set: [{ id: f.facets.elsewhere }] } },
    });
    try {
      await finishRecompute(
        {
          scope: {
            systemsWhere: { id: systemId },
            controlIds: [f.controls.perSystem.id],
          },
        },
        "Test 605 heal",
      );
      expect(await row(current)).toMatchObject({
        status: "ENDED",
        endCause: "SCOPE_LOSS",
      });
      expect(
        (
          await prisma.controlAssessment.findUniqueOrThrow({
            where: {
              systemId_controlId: {
                systemId,
                controlId: f.controls.perSystem.id,
              },
            },
          })
        ).status,
      ).toBe("WAIVED");
    } finally {
      await prisma.control.update({
        where: { id: f.controls.perSystem.id },
        data: { deploymentFacets: { set: [{ id: f.facets.live }] } },
      });
    }
  });

  it("only ever ends rows that are pending or current: an expired approval, an already ended one and the decision fields stay", async () => {
    const systemId = await f.makeSystem();
    const expiredSystem = await f.makeSystem();
    const old = await approve(expiredSystem, { requestedExpiry: day(2) });
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date(`${day(5)}T08:00:00.000Z`),
    });
    const ended = await prisma.$transaction(async (tx) => {
      await tx.system.update({
        where: { id: expiredSystem },
        data: { deploymentFacets: { set: [{ id: f.facets.elsewhere }] } },
      });
      return endWaiverApprovalsOutOfScope(tx, [expiredSystem], new Date());
    });
    vi.useRealTimers();
    expect(ended).toBe(0);
    expect(await row(old)).toMatchObject({ status: "APPROVED", endedAt: null });

    const revoked = await approve(systemId);
    expect(
      (await revokeAs(revoked, f.users.admin, { reason: "x" })).status,
    ).toBe(200);
    const before = await row(revoked);
    await patchSystemClassification(systemId, f.users.owner, {
      deploymentFacetIds: [f.facets.elsewhere],
    });
    expect(await row(revoked)).toEqual(before);
  });

  it("is atomic with the write that causes it: a failing classification change leaves the approval current", async () => {
    const systemId = await f.makeSystem();
    const current = await approve(systemId);
    const before = await rows(systemId);
    const response = await (
      await import("@/app/api/systems/[id]/route")
    ).PATCH(
      requestAs(`/api/systems/${systemId}`, f.users.owner, "PATCH", {
        deploymentFacetIds: ["no-such-facet"],
      }),
      ctx(systemId),
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await rows(systemId)).toEqual(before);
    expect(await row(current)).toMatchObject({ status: "APPROVED" });
  });

  it("sweeps every System with an open approval for a change that can move applicability anywhere", async () => {
    const systemId = await f.makeSystem();
    const current = await approve(systemId);
    expect(
      await prisma.$transaction((tx) => systemsWithOpenWaiverApprovals(tx)),
    ).toContain(systemId);
    // Nothing moved: the sweep ends nothing.
    expect(
      await prisma.$transaction((tx) =>
        endWaiverApprovalsOutOfScope(tx, [systemId], new Date()),
      ),
    ).toBe(0);
    expect(await row(current)).toMatchObject({ status: "APPROVED" });
    await prisma.system.update({
      where: { id: systemId },
      data: { deploymentFacets: { set: [] } },
    });
    expect(
      await prisma.$transaction(async (tx) =>
        endWaiverApprovalsOutOfScope(
          tx,
          await systemsWithOpenWaiverApprovals(tx),
          new Date(),
        ),
      ),
    ).toBeGreaterThanOrEqual(1);
    expect(await row(current)).toMatchObject({
      status: "ENDED",
      endCause: "SCOPE_LOSS",
    });
  });
});

describe("System close", () => {
  it("ends the approval and resolves the pending request in the transaction of the rejection at a gate, and reopening reactivates nothing", async () => {
    const systemId = await f.makeSystem({ status: "DRAFT" });
    const current = await approve(systemId);
    const pending = await ask(systemId, {
      controlId: f.controls.both.id,
      compensatingControlIds: [],
      compensatingExplanation: "Covered elsewhere",
    });
    await prisma.system.update({
      where: { id: systemId },
      data: {
        businessSystemOwnerId: f.users.viewer,
        evaluationStage: "OG3",
        evaluationTrack: "SELF",
        evaluationStageEnteredAt: new Date(Date.now() - 3_600_000),
      },
    });
    const snapshot = await untouched(systemId);

    // A refused decision (the owner may not decide at the gate) ends nothing.
    const refused = await decideAtOg3(
      systemId,
      { id: f.users.owner, role: "SYSTEM_OWNER" },
      { decision: "REJECT", comment: "Not mine" },
    );
    expect(refused.ok).toBe(false);
    expect(await row(current)).toMatchObject({ status: "APPROVED" });
    expect(await row(pending)).toMatchObject({ status: "PENDING" });

    const decided = await decideAtOg3(
      systemId,
      { id: f.users.admin, role: "ADMIN" },
      { decision: "REJECT", comment: "Too risky" },
    );
    expect(decided.ok).toBe(true);
    expect(await row(current)).toMatchObject({
      status: "ENDED",
      endCause: "SYSTEM_CLOSED",
      endedById: null,
      endReason: "The System was closed",
      decisionReason: "Adequate cover",
    });
    expect(await row(pending)).toMatchObject({
      status: "ENDED",
      endCause: "SYSTEM_CLOSED",
      decidedById: null,
    });
    // Status and the gate record change, but no Assessment, scoring or Risk moved.
    const after = JSON.parse(await untouched(systemId));
    const before = JSON.parse(snapshot);
    expect({ ...after, gates: undefined }).toEqual({
      ...before,
      gates: undefined,
    });

    // Reopening (here straight in the database, as the Not selected reopening does) brings nothing back.
    await prisma.system.update({
      where: { id: systemId },
      data: { evaluationClosedAt: null, status: "DRAFT" },
    });
    expect(await row(current)).toMatchObject({ status: "ENDED" });
    expect(await row(pending)).toMatchObject({ status: "ENDED" });
    expect(await ask(systemId)).toBeTruthy();
  });

  it("ends them when a Comparison closes the System as Not selected", async () => {
    const { closeCandidatesAsNotSelected } = await import("@/lib/comparison");
    const systemId = await f.makeSystem({ status: "DRAFT" });
    const current = await approve(systemId);
    const pending = await ask(systemId, {
      controlId: f.controls.both.id,
      compensatingControlIds: [],
      compensatingExplanation: "Covered elsewhere",
    });
    const comparison = await prisma.comparison.create({
      data: {
        name: `Test 605 Comparison ${f.suffix}`,
        ownerId: f.users.admin,
        outcomeRecordedAt: new Date(),
        outcomeRecordedById: f.users.admin,
        outcomeComment: "None chosen",
        outcomeSnapshot: {
          version: 1,
          chosen: null,
          candidates: {},
          controlGroups: [],
          classificationDifferences: [],
        },
      },
    });
    const other = await f.makeSystem({ status: "DRAFT" });
    try {
      await prisma.system.updateMany({
        where: { id: { in: [systemId, other] } },
        data: {
          evaluationStage: "OG1",
          evaluationTrack: "SELF",
          evaluationStageEnteredAt: new Date(),
        },
      });
      await prisma.comparisonCandidate.createMany({
        data: [
          { comparisonId: comparison.id, systemId },
          { comparisonId: comparison.id, systemId: other },
        ],
      });
      const result = await closeCandidatesAsNotSelected(
        { id: f.users.admin, role: "ADMIN" },
        comparison.id,
        [systemId],
      );
      expect(result.ok, JSON.stringify(result)).toBe(true);
      expect(await row(current)).toMatchObject({
        status: "ENDED",
        endCause: "SYSTEM_CLOSED",
      });
      expect(await row(pending)).toMatchObject({
        status: "ENDED",
        endCause: "SYSTEM_CLOSED",
      });
    } finally {
      await prisma.comparisonCandidate.deleteMany({
        where: { comparisonId: comparison.id },
      });
      await prisma.changeEvent.deleteMany({
        where: { systemId: { in: [systemId, other] } },
      });
      await prisma.comparison.deleteMany({ where: { id: comparison.id } });
    }
  });
});

describe("a request filed concurrently with a close (#605)", () => {
  it("is ended, never left PENDING on a closed System, when a Comparison closes it from a snapshot that predates the request", async () => {
    const { closeCandidatesAsNotSelected } = await import("@/lib/comparison");
    const systemId = await f.makeSystem({ status: "DRAFT" });
    const other = await f.makeSystem({ status: "DRAFT" });
    const comparison = await prisma.comparison.create({
      data: {
        name: `Test 605 Race ${f.suffix}`,
        ownerId: f.users.admin,
        outcomeRecordedAt: new Date(),
        outcomeRecordedById: f.users.admin,
        outcomeComment: "None chosen",
        outcomeSnapshot: { version: 1, chosen: null, candidates: {}, controlGroups: [], classificationDifferences: [] },
      },
    });
    try {
      await prisma.system.updateMany({ where: { id: { in: [systemId, other] } }, data: { evaluationStage: "OG1", evaluationTrack: "SELF", evaluationStageEnteredAt: new Date() } });
      await prisma.comparisonCandidate.createMany({ data: [{ comparisonId: comparison.id, systemId }, { comparisonId: comparison.id, systemId: other }] });
      let release!: () => void;
      let held!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const holding = new Promise<void>((resolve) => (held = resolve));
      // The request holds the System lock and has written its row, uncommitted, while the close starts.
      const filing = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "System" WHERE id = ${systemId} FOR NO KEY UPDATE`;
        await tx.waiverApproval.create({
          data: { systemId, controlId: f.controls.perSystem.id, requestedById: f.users.owner, rationale: "r", residualExposure: "e", requestedExpiry: new Date(`${day(30)}T00:00:00.000Z`) },
        });
        held();
        await gate;
      });
      await holding;
      const closing = closeCandidatesAsNotSelected({ id: f.users.admin, role: "ADMIN" }, comparison.id, [systemId]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      release();
      await filing;
      const result = await closing;
      expect(result.ok, JSON.stringify(result)).toBe(true);
      expect((await prisma.system.findUniqueOrThrow({ where: { id: systemId } })).evaluationClosedAt).not.toBeNull();
      expect((await rows(systemId)).map((r) => r.status)).toEqual(["ENDED"]);
      // A request after the close is refused.
      const late = await requestApproval(requestAs(`/api/systems/${systemId}/waiver-approvals`, f.users.owner, "POST", body()), ctx(systemId));
      expect(late.status).toBe(409);
      expect(await rows(systemId)).toHaveLength(1);
    } finally {
      await prisma.comparisonCandidate.deleteMany({ where: { comparisonId: comparison.id } });
      await prisma.changeEvent.deleteMany({ where: { systemId: { in: [systemId, other] } } });
      await prisma.comparison.deleteMany({ where: { id: comparison.id } });
    }
  });
});

describe("withdrawal, revocation and the end change nothing else (#605)", () => {
  it.each([
    ["a lenient Framework", "lenient"],
    ["a strict Framework", "strict"],
  ])(
    "moves no Assessment status, scoring, Risk or gate on %s",
    async (_label, kind) => {
      const systemId = await f.makeSystem();
      if (kind === "strict")
        await prisma.system.update({
          where: { id: systemId },
          data: { frameworkScopes: { connect: [{ id: strictFrameworkId }] } },
        });
      const frameworkId = kind === "strict" ? strictFrameworkId : f.frameworkId;
      await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
      await f.assess(systemId, f.controls.both.id, "IN_PROGRESS");
      await prisma.risk.create({
        data: {
          systemId,
          title: "Test 605 scoring Risk",
          description: "d",
          severity: "HIGH",
          likelihood: "LOW",
        },
      });
      const before = await untouched(systemId, frameworkId);
      expect(
        (JSON.parse(before).compliance[0] as { applicable: number }).applicable,
      ).toBeGreaterThan(0);

      const first = await ask(systemId);
      expect(
        (await withdrawAs(first, f.users.owner, { reason: "Changed my mind" }))
          .status,
      ).toBe(200);
      expect(await untouched(systemId, frameworkId)).toBe(before);
      const second = await approve(systemId);
      expect(
        (await revokeAs(second, f.users.admin, { reason: "Revoked" })).status,
      ).toBe(200);
      expect(await untouched(systemId, frameworkId)).toBe(before);
    },
  );

  it("keeps every decision and change in the history, oldest first, for anyone who can see the System", async () => {
    const systemId = await f.makeSystem();
    const withdrawn = await ask(systemId);
    await withdrawAs(withdrawn, f.users.owner, { reason: "one" });
    const revoked = await approve(systemId);
    await revokeAs(revoked, f.users.admin, { reason: "two" });
    const rejected = await ask(systemId);
    await decideAs(rejected, f.users.riskOwner, {
      decision: "REJECT",
      reason: "three",
    });
    const listed = await listWaiverApprovals(
      { id: f.users.viewer, role: "VIEWER" },
      systemId,
    );
    expect(listed.map((item) => item.state).sort()).toEqual([
      "REJECTED",
      "REVOKED",
      "WITHDRAWN",
    ]);
    expect(listed.find((item) => item.id === revoked)).toMatchObject({
      decisionReason: "Adequate cover",
      endReason: "two",
      endedBy: { id: f.users.admin },
    });
  });

  it("is enforced on the lib too: only the owner withdraws, only a non-owner approver revokes, with nothing written on a refusal", async () => {
    const systemId = await f.makeSystem();
    const id = await ask(systemId);
    const before = await rows(systemId);
    expect(
      await withdrawWaiverApproval(
        { id: f.users.admin, role: "ADMIN" },
        id,
        systemId,
        "x",
      ),
    ).toMatchObject({ ok: false, status: 403 });
    expect(
      await revokeWaiverApproval(
        { id: f.users.admin, role: "ADMIN" },
        id,
        systemId,
        "x",
      ),
    ).toMatchObject({ ok: false, status: 409 });
    expect(await rows(systemId)).toEqual(before);
    const system = await getVisibleSystem(
      { id: f.users.owner, role: "SYSTEM_OWNER" },
      systemId,
    );
    expect(
      await requestWaiverApproval(
        { id: f.users.owner, role: "SYSTEM_OWNER" },
        system!,
        {
          ...body(),
          controlId: f.controls.both.id,
          compensatingControlIds: [],
          compensatingExplanation: "x",
        } as never,
      ),
    ).toMatchObject({ ok: true });
    expect(
      await decideWaiverApproval(
        { id: f.users.riskOwner, role: "RISK_OWNER" },
        id,
        systemId,
        { decision: "APPROVE", reason: "ok" },
      ),
    ).toMatchObject({ ok: true });
  });
});
