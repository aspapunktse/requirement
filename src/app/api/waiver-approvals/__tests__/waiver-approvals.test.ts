import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs, setupProviderFixtures } from "@/test/provider-fixtures";
import { createFixtureFramework, mapControlsToFramework } from "@/test/framework-fixtures";
import { getComplianceForSystems } from "@/lib/compliance";
import { getVisibleSystem } from "@/lib/system-visibility";
import { requestWaiverApproval } from "@/lib/waiver-approvals";
import { getWaiverApprovalTasks } from "@/lib/waiver-approval-tasks";
import { GET as listApprovals, POST as requestApproval } from "@/app/api/systems/[id]/waiver-approvals/route";
import { GET as getApproval } from "../[id]/route";
import { POST as decide } from "../[id]/decision/route";

/**
 * Waiver Approvals (#603, slice 1 of #550): the request, the decision, the shared My tasks queue, the ownership handover, and that
 * neither write moves an Assessment status or Framework scoring. Fixtures only (CI's database is migrated, not seeded).
 */

const f = setupProviderFixtures("603");
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const extraUsers: string[] = [];
let secondRiskOwner = "";
let secondAdmin = "";
let strictFrameworkId = "";

async function makeUser(label: string, role: UserRole) {
  const user = await prisma.user.create({ data: { email: `test-603-${label}-${f.suffix}@example.com`, name: `Test 603 ${label}`, role } });
  extraUsers.push(user.id);
  return user.id;
}

beforeAll(async () => {
  secondRiskOwner = await makeUser("second-risk-owner", "RISK_OWNER");
  secondAdmin = await makeUser("second-admin", "ADMIN");
  strictFrameworkId = (await createFixtureFramework("603-strict", { strict: true })).id;
  await mapControlsToFramework(strictFrameworkId, [f.controls.perSystem.id, f.controls.both.id]);
});

afterAll(async () => {
  await prisma.waiverApproval.deleteMany({ where: { systemId: { in: f.systemIds } } });
  await prisma.risk.deleteMany({ where: { systemId: { in: f.systemIds } } });
  await prisma.user.deleteMany({ where: { id: { in: extraUsers } } });
});

const validBody = (overrides: Record<string, unknown> = {}) => ({
  controlId: f.controls.perSystem.id,
  rationale: "The vendor patch ships next quarter",
  residualExposure: "Unpatched service reachable from the office network",
  requestedExpiry: day(30),
  compensatingControlIds: [f.controls.both.id],
  ...overrides,
});

const post = (systemId: string, userId: string | null, body: unknown) => requestApproval(requestAs(`/api/systems/${systemId}/waiver-approvals`, userId, "POST", body), ctx(systemId));
const decideAs = (approvalId: string, userId: string | null, body: unknown) => decide(requestAs(`/api/waiver-approvals/${approvalId}/decision`, userId, "POST", body), ctx(approvalId));
const rows = (systemId: string) => prisma.waiverApproval.findMany({ where: { systemId }, orderBy: { createdAt: "asc" } });

async function request(systemId: string, overrides: Record<string, unknown> = {}, userId = f.users.owner) {
  const response = await post(systemId, userId, validBody(overrides));
  expect(response.status).toBe(201);
  return (await response.json()).waiverApproval.id as string;
}

describe("requesting a Waiver Approval", () => {
  it("lets the current owner file one, keeping every field and writing nothing else", async () => {
    const systemId = await f.makeSystem();
    const risk = await prisma.risk.create({ data: { systemId, title: "Test 603 Risk", description: "d", severity: "HIGH", likelihood: "LOW" } });
    const assessment = await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    const response = await post(systemId, f.users.owner, validBody({ riskId: risk.id, controlAssessmentId: assessment.id, compensatingExplanation: "Monitored by the SOC" }));
    expect(response.status).toBe(201);
    const id = (await response.json()).waiverApproval.id;

    const row = await prisma.waiverApproval.findUniqueOrThrow({ where: { id }, include: { compensatingControls: true } });
    expect(row).toMatchObject({
      systemId,
      controlId: f.controls.perSystem.id,
      status: "PENDING",
      requestedById: f.users.owner,
      rationale: "The vendor patch ships next quarter",
      riskId: risk.id,
      controlAssessmentId: assessment.id,
      compensatingExplanation: "Monitored by the SOC",
      decidedById: null,
      expiresOn: null,
    });
    expect(row.requestedExpiry.toISOString().slice(0, 10)).toBe(day(30));
    expect(row.compensatingControls.map((link) => link.controlId)).toEqual([f.controls.both.id]);
    const after = await prisma.controlAssessment.findUniqueOrThrow({ where: { id: assessment.id } });
    expect(after.status).toBe("WAIVED");
  });

  it("accepts an explanation instead of compensating Controls, and today or exactly 90 days ahead", async () => {
    const systemId = await f.makeSystem();
    await request(systemId, { compensatingControlIds: [], compensatingExplanation: "None applies", requestedExpiry: day(0) });
    const other = await f.makeSystem();
    await request(other, { requestedExpiry: day(90) });
  });

  it("refuses everyone but the System's current owner, changing nothing", async () => {
    const systemId = await f.makeSystem();
    for (const [label, userId, status] of [
      ["an Admin who isn't the owner", f.users.admin, 403],
      ["a Risk Owner who isn't the owner", f.users.riskOwner, 403],
      ["another System Owner", f.users.otherOwner, 403],
      ["a Reviewer", f.users.reviewer, 403],
      ["a Business Risk Owner", f.users.businessRiskOwner, 403],
      ["nobody", null, 401],
    ] as const) {
      const response = await post(systemId, userId, validBody());
      expect(response.status, label).toBe(status);
    }
    const readOnlyOwned = await f.makeSystem({ ownerId: f.users.complianceManagerOwner });
    expect((await post(readOnlyOwned, f.users.complianceManagerOwner, validBody())).status).toBe(403);
    expect(await rows(systemId)).toHaveLength(0);
    expect(await rows(readOnlyOwned)).toHaveLength(0);
  });

  it("answers 404 for a System the user can't see", async () => {
    const draft = await f.makeSystem({ status: "DRAFT" });
    expect((await post(draft, f.users.otherOwner, validBody())).status).toBe(404);
    expect(await rows(draft)).toHaveLength(0);
  });

  it("validates the body with zod: required fields, the date, the 90-day window and compensating Controls or an explanation", async () => {
    const systemId = await f.makeSystem();
    for (const [label, overrides] of [
      ["no rationale", { rationale: "  " }],
      ["no residual exposure", { residualExposure: "" }],
      ["no expiry", { requestedExpiry: undefined }],
      ["not a date", { requestedExpiry: "next week" }],
      ["not a real date", { requestedExpiry: "2027-02-30" }],
      ["yesterday", { requestedExpiry: day(-1) }],
      ["91 days ahead", { requestedExpiry: day(91) }],
      ["neither compensating Controls nor an explanation", { compensatingControlIds: [], compensatingExplanation: " " }],
      ["no Control", { controlId: undefined }],
      ["an unknown field", { status: "APPROVED" }],
    ] as const) {
      const response = await post(systemId, f.users.owner, validBody(overrides));
      expect(response.status, label).toBe(400);
    }
    expect((await requestApproval(requestAs(`/api/systems/${systemId}/waiver-approvals`, f.users.owner, "POST"), ctx(systemId))).status).toBe(400);
    expect(await rows(systemId)).toHaveLength(0);
  });

  it("scopes the Control, the compensating Controls, the Risk and the Assessment to this System", async () => {
    const systemId = await f.makeSystem();
    const otherSystem = await f.makeSystem();
    const foreignRisk = await prisma.risk.create({ data: { systemId: otherSystem, title: "Test 603 foreign Risk", description: "d", severity: "LOW", likelihood: "LOW" } });
    const foreignAssessment = await f.assess(otherSystem, f.controls.perSystem.id, "WAIVED");
    const otherControlAssessment = await f.assess(systemId, f.controls.both.id, "WAIVED");
    const notWaived = await f.assess(systemId, f.controls.perSystem.id, "IN_PROGRESS");
    for (const [label, overrides] of [
      ["a Control that doesn't apply", { controlId: f.controls.elsewhere.id }],
      ["an Organizational Control", { controlId: f.controls.organizational.id }],
      ["a compensating Control that doesn't apply", { compensatingControlIds: [f.controls.elsewhere.id] }],
      ["an Organizational compensating Control", { compensatingControlIds: [f.controls.organizational.id] }],
      ["the Control compensating for itself", { compensatingControlIds: [f.controls.perSystem.id] }],
      ["an unknown compensating Control", { compensatingControlIds: ["nope"] }],
      ["a Risk of another System", { riskId: foreignRisk.id }],
      ["an unknown Risk", { riskId: "nope" }],
      ["an Assessment of another System", { controlAssessmentId: foreignAssessment.id }],
      ["an Assessment of another Control", { controlAssessmentId: otherControlAssessment.id }],
      ["an Assessment that isn't Waived", { controlAssessmentId: notWaived.id }],
    ] as const) {
      const response = await post(systemId, f.users.owner, validBody(overrides));
      expect(response.status, label).toBe(400);
    }
    expect(await rows(systemId)).toHaveLength(0);
  });

  it("refuses a closed System (Rejected, or Not selected) with 409", async () => {
    for (const status of ["REJECTED", "NOT_SELECTED"] as const) {
      const systemId = await f.makeSystem();
      await prisma.system.update({ where: { id: systemId }, data: { status, evaluationClosedAt: new Date() } });
      expect((await post(systemId, f.users.owner, validBody())).status, status).toBe(409);
      expect(await rows(systemId)).toHaveLength(0);
    }
  });

  it("allows one pending request per System and Control: a second is refused, another Control is not", async () => {
    const systemId = await f.makeSystem();
    await request(systemId);
    expect((await post(systemId, f.users.owner, validBody())).status).toBe(409);
    await request(systemId, { controlId: f.controls.both.id, compensatingControlIds: [f.controls.perSystem.id] });
    expect(await rows(systemId)).toHaveLength(2);
  });

  it("allows one pending request under concurrent requests", async () => {
    const systemId = await f.makeSystem();
    const responses = await Promise.all(Array.from({ length: 6 }, () => post(systemId, f.users.owner, validBody())));
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);
    expect(await rows(systemId)).toHaveLength(1);
  });

  it("is backed by the database: a second PENDING or APPROVED row for one System and Control can't be inserted", async () => {
    const systemId = await f.makeSystem();
    const base = { systemId, controlId: f.controls.perSystem.id, requestedById: f.users.owner, rationale: "r", residualExposure: "e", requestedExpiry: new Date(day(10)) };
    await prisma.waiverApproval.create({ data: { ...base, status: "PENDING" } });
    await expect(prisma.waiverApproval.create({ data: { ...base, status: "PENDING" } })).rejects.toMatchObject({ code: "P2002" });
    await prisma.waiverApproval.create({ data: { ...base, status: "APPROVED", decidedById: f.users.riskOwner, decidedAt: new Date(), decisionReason: "ok", expiresOn: new Date(day(10)) } });
    await expect(prisma.waiverApproval.create({ data: { ...base, status: "APPROVED", decidedById: f.users.riskOwner, decidedAt: new Date(), decisionReason: "ok", expiresOn: new Date(day(10)) } })).rejects.toMatchObject({ code: "P2002" });
    // Rejected and superseded rows may be many.
    await prisma.waiverApproval.create({ data: { ...base, status: "REJECTED" } });
    await prisma.waiverApproval.create({ data: { ...base, status: "REJECTED" } });
    expect(await rows(systemId)).toHaveLength(4);
  });

  it("refuses a new request while a current approval stands, and allows one once it has expired", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    expect((await decideAs(id, f.users.riskOwner, { decision: "APPROVE", reason: "Fine for now" })).status).toBe(200);
    expect((await post(systemId, f.users.owner, validBody())).status).toBe(409);
    expect(await rows(systemId)).toHaveLength(1);

    // The day after its last valid UTC day, it is no longer current (derived, nothing is stored).
    await prisma.waiverApproval.update({ where: { id }, data: { expiresOn: new Date(day(-1)) } });
    const next = await request(systemId);
    expect((await decideAs(next, f.users.admin, { decision: "APPROVE", reason: "Renewed" })).status).toBe(200);
    const all = await rows(systemId);
    expect(all.find((row) => row.id === id)).toMatchObject({ status: "SUPERSEDED", supersededById: next });
    expect(all.find((row) => row.id === next)?.status).toBe("APPROVED");
  });
});

describe("requesting against a classification that changes meanwhile", () => {
  it("decides applicability on the System as re-read under its lock, not on the caller's earlier read", async () => {
    const systemId = await f.makeSystem();
    const stale = await getVisibleSystem({ id: f.users.owner, role: "SYSTEM_OWNER" }, systemId);
    expect(stale).not.toBeNull();
    // A classification change commits after the caller's read and before the request: the System leaves the Framework Scope.
    await prisma.system.update({ where: { id: systemId }, data: { frameworkScopes: { set: [] } } });
    const result = await requestWaiverApproval({ id: f.users.owner, role: "SYSTEM_OWNER" }, stale!, validBody() as never);
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(await rows(systemId)).toHaveLength(0);
    // And the other way round: a Control that applies now is accepted although the earlier read says it doesn't.
    await prisma.system.update({ where: { id: systemId }, data: { frameworkScopes: { connect: [{ id: f.frameworkId }] } } });
    const ok = await requestWaiverApproval({ id: f.users.owner, role: "SYSTEM_OWNER" }, stale!, validBody() as never);
    expect(ok.ok).toBe(true);
  });
});

describe("deciding a Waiver Approval", () => {
  it("approves with a reason: effective at once, expiring on the requested date, decider and time recorded", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId, { requestedExpiry: day(45) });
    const response = await decideAs(id, f.users.riskOwner, { decision: "APPROVE", reason: "Compensating Control is adequate" });
    expect(response.status).toBe(200);
    const row = await prisma.waiverApproval.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: "APPROVED", decidedById: f.users.riskOwner, decisionReason: "Compensating Control is adequate" });
    expect(row.decidedAt).not.toBeNull();
    expect(row.expiresOn?.toISOString().slice(0, 10)).toBe(day(45));
  });

  it("rejects with a reason, leaving no expiry; an Admin may decide", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    expect((await decideAs(id, f.users.admin, { decision: "REJECT", reason: "Exposure too high" })).status).toBe(200);
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "REJECTED", decidedById: f.users.admin, decisionReason: "Exposure too high", expiresOn: null });
    // A rejected request frees the pair for a new one.
    await request(systemId);
  });

  it("requires a written reason for approving and for rejecting, changing nothing otherwise", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    for (const body of [{ decision: "APPROVE" }, { decision: "REJECT", reason: "" }, { decision: "APPROVE", reason: "   " }, { decision: "MAYBE", reason: "x" }, { decision: "APPROVE", reason: "x", extra: 1 }]) {
      expect((await decideAs(id, f.users.riskOwner, body)).status).toBe(400);
    }
    expect((await decide(requestAs(`/api/waiver-approvals/${id}/decision`, f.users.riskOwner, "POST"), ctx(id))).status).toBe(400);
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "PENDING", decidedById: null, decisionReason: null });
  });

  it("refuses the requester, the current owner, a Business Risk Owner and every other role, changing nothing", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    const body = { decision: "APPROVE", reason: "ok" };
    for (const [label, userId, status] of [
      ["the requester, who is also the owner", f.users.owner, 403],
      ["a Business Risk Owner", f.users.businessRiskOwner, 403],
      ["a Reviewer", f.users.reviewer, 403],
      ["a Viewer", f.users.viewer, 403],
      ["a Compliance Manager", f.users.complianceManager, 403],
      ["another System Owner", f.users.otherOwner, 403],
      ["nobody", null, 401],
    ] as const) {
      expect((await decideAs(id, userId, body)).status, label).toBe(status);
    }
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "PENDING", decidedById: null });
  });

  it("refuses a Risk Owner or Admin who owns the System, and the original requester after a handover", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    // The System passes to a Risk Owner: the new owner can't decide, and neither can the old owner, who still is the requester.
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: f.users.riskOwnerOwner } });
    expect((await decideAs(id, f.users.riskOwnerOwner, { decision: "APPROVE", reason: "ok" })).status).toBe(403);
    expect((await decideAs(id, f.users.owner, { decision: "APPROVE", reason: "ok" })).status).toBe(403);
    // A requester who is now a Risk Owner (their role changed) is barred too.
    await prisma.user.update({ where: { id: f.users.owner }, data: { role: "RISK_OWNER" } });
    try {
      expect((await decideAs(id, f.users.owner, { decision: "APPROVE", reason: "ok" })).status).toBe(403);
    } finally {
      await prisma.user.update({ where: { id: f.users.owner }, data: { role: "SYSTEM_OWNER" } });
    }
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "PENDING" });
    expect((await decideAs(id, f.users.riskOwner, { decision: "APPROVE", reason: "ok" })).status).toBe(200);
  });

  it("answers 404 for an unknown request", async () => {
    expect((await decideAs("nope", f.users.riskOwner, { decision: "APPROVE", reason: "ok" })).status).toBe(404);
  });

  it("refuses a second decision with 409, the first one standing", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    expect((await decideAs(id, f.users.riskOwner, { decision: "REJECT", reason: "no" })).status).toBe(200);
    expect((await decideAs(id, f.users.admin, { decision: "APPROVE", reason: "yes" })).status).toBe(409);
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "REJECTED", decidedById: f.users.riskOwner, decisionReason: "no" });
  });

  it("yields exactly one decision under concurrent decisions, whoever wins", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    const attempts = [
      decideAs(id, f.users.riskOwner, { decision: "APPROVE", reason: "approve A" }),
      decideAs(id, secondRiskOwner, { decision: "REJECT", reason: "reject B" }),
      decideAs(id, f.users.admin, { decision: "APPROVE", reason: "approve C" }),
      decideAs(id, secondAdmin, { decision: "REJECT", reason: "reject D" }),
    ];
    const statuses = (await Promise.all(attempts)).map((response) => response.status).sort();
    expect(statuses).toEqual([200, 409, 409, 409]);
    const row = await prisma.waiverApproval.findUniqueOrThrow({ where: { id } });
    expect(["APPROVED", "REJECTED"]).toContain(row.status);
    expect(row.decisionReason).toMatch(row.status === "APPROVED" ? /^approve / : /^reject /);
    expect(row.status === "APPROVED" ? row.expiresOn : null).toEqual(row.status === "APPROVED" ? row.requestedExpiry : null);
  });

  it("refuses a decision on a closed System, and an approval whose requested expiry has passed, changing nothing", async () => {
    const closed = await f.makeSystem();
    const closedId = await request(closed);
    await prisma.system.update({ where: { id: closed }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    expect((await decideAs(closedId, f.users.riskOwner, { decision: "APPROVE", reason: "ok" })).status).toBe(409);
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id: closedId } })).toMatchObject({ status: "PENDING", decidedById: null });

    const lapsed = await f.makeSystem();
    const lapsedId = await request(lapsed);
    await prisma.waiverApproval.update({ where: { id: lapsedId }, data: { requestedExpiry: new Date(day(-1)) } });
    expect((await decideAs(lapsedId, f.users.riskOwner, { decision: "APPROVE", reason: "ok" })).status).toBe(409);
    expect(await prisma.waiverApproval.findUniqueOrThrow({ where: { id: lapsedId } })).toMatchObject({ status: "PENDING" });
    // It can still be rejected.
    expect((await decideAs(lapsedId, f.users.riskOwner, { decision: "REJECT", reason: "lapsed" })).status).toBe(200);
  });
});

describe("the shared My tasks queue and the ownership handover", () => {
  it("shows a pending request to Risk Owners and Admins who may decide, and to nobody else, the current owner following it", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    const rowFor = async (userId: string, role: UserRole) => (await getWaiverApprovalTasks({ id: userId, role })).filter((row) => row.id.startsWith(`${id}:`));

    for (const [userId, role] of [[f.users.riskOwner, "RISK_OWNER"], [secondRiskOwner, "RISK_OWNER"], [f.users.admin, "ADMIN"]] as const) {
      const found = await rowFor(userId, role);
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ kind: "Waiver Approval", status: "To decide", href: `/waiver-approvals/${id}` });
    }
    expect(await rowFor(f.users.businessRiskOwner, "BUSINESS_RISK_OWNER")).toHaveLength(0);
    expect(await rowFor(f.users.reviewer, "REVIEWER")).toHaveLength(0);
    expect(await rowFor(f.users.otherOwner, "SYSTEM_OWNER")).toHaveLength(0);
    // The owner, who is also the requester, only follows.
    const ownerRows = await rowFor(f.users.owner, "SYSTEM_OWNER");
    expect(ownerRows.map((row) => row.status)).toEqual(["Waiting for a decision"]);

    // A decided request leaves the queue.
    await decideAs(id, f.users.riskOwner, { decision: "APPROVE", reason: "ok" });
    expect(await rowFor(f.users.riskOwner, "RISK_OWNER")).toHaveLength(0);
    expect(await rowFor(f.users.owner, "SYSTEM_OWNER")).toHaveLength(0);
  });

  it("drops the request from the queue of a Risk Owner or Admin who becomes the owner, and from everyone while the System is closed", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    const has = async (userId: string, role: UserRole, status?: string) => (await getWaiverApprovalTasks({ id: userId, role })).some((row) => row.id.startsWith(`${id}:`) && (!status || row.status === status));
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: f.users.riskOwnerOwner } });
    expect(await has(f.users.riskOwnerOwner, "RISK_OWNER", "To decide")).toBe(false);
    expect(await has(f.users.riskOwnerOwner, "RISK_OWNER", "Waiting for a decision")).toBe(true);
    expect(await has(f.users.riskOwner, "RISK_OWNER", "To decide")).toBe(true);
    await prisma.system.update({ where: { id: systemId }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    expect(await has(f.users.riskOwner, "RISK_OWNER")).toBe(false);
    expect(await has(f.users.riskOwnerOwner, "RISK_OWNER")).toBe(false);
  });

  it("keeps the original requester on the record after a handover, and moves owner work to the new owner", async () => {
    const systemId = await f.makeSystem();
    const id = await request(systemId);
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: f.users.otherOwner } });
    const record = await getApproval(requestAs(`/api/waiver-approvals/${id}`, f.users.admin, "GET"), ctx(id));
    expect(record.status).toBe(200);
    expect((await record.json()).waiverApproval).toMatchObject({ requestedBy: { id: f.users.owner }, system: { ownerName: expect.stringContaining("otherOwner") } });
    expect((await prisma.waiverApproval.findUniqueOrThrow({ where: { id } })).requestedById).toBe(f.users.owner);

    const owner = (userId: string) => getWaiverApprovalTasks({ id: userId, role: "SYSTEM_OWNER" });
    expect((await owner(f.users.otherOwner)).filter((row) => row.id.startsWith(`${id}:`)).map((row) => row.status)).toEqual(["Waiting for a decision"]);
    expect((await owner(f.users.owner)).filter((row) => row.id.startsWith(`${id}:`))).toHaveLength(0);
    // The new owner may now request; the former owner may not.
    expect((await post(systemId, f.users.owner, validBody({ controlId: f.controls.both.id, compensatingControlIds: [f.controls.perSystem.id] }))).status).toBe(403);
    expect((await post(systemId, f.users.otherOwner, validBody({ controlId: f.controls.both.id, compensatingControlIds: [f.controls.perSystem.id] }))).status).toBe(201);
  });
});

describe("reading Waiver Approvals", () => {
  it("shows the record and the System's list to anyone who can see the System, and 404 to anyone who can't", async () => {
    const draft = await f.makeSystem({ status: "DRAFT" });
    const draftId = await request(draft);
    const open = await f.makeSystem();
    const openId = await request(open);

    for (const userId of [f.users.owner, f.users.admin, f.users.riskOwner, f.users.viewer]) {
      expect((await getApproval(requestAs(`/api/waiver-approvals/${openId}`, userId, "GET"), ctx(openId))).status).toBe(200);
      const list = await listApprovals(requestAs(`/api/systems/${open}/waiver-approvals`, userId, "GET"), ctx(open));
      expect((await list.json()).waiverApprovals.map((item: { id: string }) => item.id)).toEqual([openId]);
    }
    expect((await getApproval(requestAs(`/api/waiver-approvals/${draftId}`, f.users.viewer, "GET"), ctx(draftId))).status).toBe(404);
    expect((await listApprovals(requestAs(`/api/systems/${draft}/waiver-approvals`, f.users.viewer, "GET"), ctx(draft))).status).toBe(404);
    expect((await getApproval(requestAs(`/api/waiver-approvals/${openId}`, null, "GET"), ctx(openId))).status).toBe(401);
    expect((await getApproval(requestAs(`/api/waiver-approvals/nope`, f.users.admin, "GET"), ctx("nope"))).status).toBe(404);
  });

  it("reads the list and the request options in one snapshot, so a pending request shows in both or in neither", async () => {
    const systemId = await f.makeSystem();
    const url = `/api/systems/${systemId}/waiver-approvals?controlId=${f.controls.perSystem.id}`;
    const writer = request(systemId);
    const reads = await Promise.all(Array.from({ length: 8 }, async () => (await listApprovals(requestAs(url, f.users.owner, "GET"), ctx(systemId))).json()));
    await writer;
    for (const read of [...reads, await (await listApprovals(requestAs(url, f.users.owner, "GET"), ctx(systemId))).json()]) {
      expect(read.requestOptions.hasPending).toBe(read.waiverApprovals.length > 0);
    }
  });

  it("offers the request form's options to the owner only, and says whether the Assessment is Waived", async () => {
    const systemId = await f.makeSystem();
    const assessment = await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    const url = `/api/systems/${systemId}/waiver-approvals?controlId=${f.controls.perSystem.id}`;
    const asOwner = await (await listApprovals(requestAs(url, f.users.owner, "GET"), ctx(systemId))).json();
    expect(asOwner.requestOptions).toMatchObject({ waivedAssessmentId: assessment.id, hasPending: false });
    expect(asOwner.requestOptions.compensatingControls.map((control: { id: string }) => control.id)).toContain(f.controls.both.id);
    expect(asOwner.requestOptions.compensatingControls.map((control: { id: string }) => control.id)).not.toContain(f.controls.perSystem.id);
    const asAdmin = await (await listApprovals(requestAs(url, f.users.admin, "GET"), ctx(systemId))).json();
    expect(asAdmin.requestOptions).toBeNull();
  });
});

describe("a Waiver Approval is a separate record", () => {
  it.each([
    ["a lenient Framework", "lenient"],
    ["a strict Framework", "strict"],
  ])("changes no Assessment status and no scoring on %s when requested, approved or rejected", async (_label, kind) => {
    const systemId = await f.makeSystem();
    if (kind === "strict") await prisma.system.update({ where: { id: systemId }, data: { frameworkScopes: { connect: [{ id: strictFrameworkId }] } } });
    const frameworkId = kind === "strict" ? strictFrameworkId : f.frameworkId;
    await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    await f.assess(systemId, f.controls.both.id, "IN_PROGRESS");
    const risk = await prisma.risk.create({ data: { systemId, title: "Test 603 scoring Risk", description: "d", severity: "HIGH", likelihood: "LOW" } });

    const snapshot = async () => ({
      assessments: await prisma.controlAssessment.findMany({ where: { systemId }, orderBy: { controlId: "asc" } }),
      risks: await prisma.risk.findMany({ where: { systemId }, orderBy: { id: "asc" } }),
      system: await prisma.system.findUniqueOrThrow({ where: { id: systemId } }),
      events: await prisma.changeEvent.count({ where: { systemId } }),
      compliance: (await getComplianceForSystems({ id: systemId }, { frameworkId })).bySystem,
    });
    const before = await snapshot();
    expect(before.compliance[0].applicable).toBeGreaterThan(0);

    const approved = await request(systemId, { riskId: risk.id });
    expect(await snapshot()).toEqual(before);
    expect((await decideAs(approved, f.users.riskOwner, { decision: "APPROVE", reason: "ok" })).status).toBe(200);
    expect(await snapshot()).toEqual(before);

    const rejected = await request(systemId, { controlId: f.controls.both.id, compensatingControlIds: [f.controls.perSystem.id] });
    expect((await decideAs(rejected, f.users.admin, { decision: "REJECT", reason: "no" })).status).toBe(200);
    expect(await snapshot()).toEqual(before);
  });
});
