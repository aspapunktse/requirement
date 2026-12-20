import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { getBaseFramework } from "@/test/framework-fixtures";
import { getLeadershipReportTasks } from "@/lib/leadership-report-tasks";
import { GET as listReports, POST as createReport } from "../route";
import { GET as getReport, PATCH as patchReport } from "../[id]/route";
import { PATCH as patchCommentary } from "../[id]/measures/[key]/route";
import { POST as approve } from "../[id]/approve/route";
import { POST as share } from "../[id]/shares/route";
import { DELETE as unshare } from "../[id]/shares/[userId]/route";
import { GET as getSystemRisks, POST as postSystemRisk } from "../../systems/[id]/risks/route";

/**
 * Leadership Reports, slice 2 (#643): approval, immutability after it, sharing and reader access, against real Postgres with
 * `Test 643 …` fixtures only (CI's database is migrated, not seeded). Reporting date 2026-10-31.
 */

type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;
const suffix = `${process.pid}-${Date.now()}`;
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const MONTH = "2026-10";
const DATE = "2026-10-31";
const OTHER_ROLES: UserRole[] = ["VIEWER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "COMPLIANCE_MANAGER", "INTERNAL_AUDITOR", "RISK_FACILITATOR"];

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;

describe("Leadership Reports: approval, freeze and sharing (#643)", () => {
  let s: Scenario;
  let adminId: string;
  let broId: string; // owns the Business Unit directly
  let areaBroId: string; // owns it through a Business Area
  let otherBroId: string;
  let boundaryOwnerId: string;
  let otherBoundaryOwnerId: string;
  let readerId: string; // a VIEWER on no scope
  let reader2Id: string;
  const roleUserIds: Record<string, string> = {};
  let unitId: string;
  let areaId: string;
  let otherUnitId: string;
  let boundaryId: string;
  let draftSystemId: string;
  let riskId: string;
  const userIds: string[] = [];

  const events = () => prisma.changeEvent.count({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
  const shareCount = () => prisma.leadershipReportShare.count({ where: { report: { OR: [{ businessUnitId: unitId }, { boundaryId }] } } });
  const approvedCount = () => prisma.leadershipReport.count({ where: { OR: [{ businessUnitId: unitId }, { boundaryId }], frozenAt: { not: null } } });

  async function draft(scope: { businessUnitId: string } | { boundaryId: string }, month: string, ownerId: string) {
    const response = await createReport(requestAs(ownerId, "/api/leadership-reports", { method: "POST", body: { ...scope, month, reportingDate: lastDay(month) } }));
    expect(response.status).toBe(201);
    return (await response.json()).report.id as string;
  }
  const lastDay = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  const approveAs = async (userId: string | null, id: string) => {
    const response = await approve(requestAs(userId, `/api/leadership-reports/${id}/approve`, { method: "POST" }), ctx({ id }));
    return { status: response.status, json: await response.json() };
  };
  const read = async (userId: string | null, id: string) => {
    const response = await getReport(requestAs(userId, `/api/leadership-reports/${id}`), ctx({ id }));
    return { status: response.status, json: await response.json() };
  };
  const shareAs = async (userId: string | null, id: string, body: unknown) => {
    const response = await share(requestAs(userId, `/api/leadership-reports/${id}/shares`, { method: "POST", body }), ctx({ id }));
    return { status: response.status, json: await response.json() };
  };
  const unshareAs = async (userId: string | null, id: string, target: string) => {
    const response = await unshare(requestAs(userId, `/api/leadership-reports/${id}/shares/${target}`, { method: "DELETE" }), ctx({ id, userId: target }));
    return { status: response.status, json: await response.json() };
  };
  const listIds = async (userId: string) => ((await (await listReports(requestAs(userId, "/api/leadership-reports"))).json()).reports as { id: string }[]).map((r) => r.id);

  beforeAll(async () => {
    s = await createCheckUpScenario("643", { systemControls: 3, organizationControls: 0 });
    const user = async (n: string, role: UserRole) => {
      const id = (await prisma.user.create({ data: { email: `test-643-${n}-${suffix}@example.com`, name: `Test 643 ${n}`, role } })).id;
      userIds.push(id);
      return id;
    };
    adminId = await user("admin", "ADMIN");
    broId = await user("bro", "BUSINESS_RISK_OWNER");
    areaBroId = await user("area-bro", "BUSINESS_RISK_OWNER");
    otherBroId = await user("other-bro", "BUSINESS_RISK_OWNER");
    boundaryOwnerId = await user("boundary-owner", "SYSTEM_OWNER");
    otherBoundaryOwnerId = await user("other-boundary-owner", "SYSTEM_OWNER");
    readerId = await user("reader", "VIEWER");
    reader2Id = await user("reader-two", "VIEWER");
    for (const role of OTHER_ROLES) roleUserIds[role] = await user(role.toLowerCase(), role);

    areaId = (await prisma.businessArea.create({ data: { name: `Test 643 Area ${suffix}` } })).id;
    unitId = (await prisma.businessUnit.create({ data: { name: `Test 643 Unit ${suffix}`, businessAreaId: areaId } })).id;
    otherUnitId = (await prisma.businessUnit.create({ data: { name: `Test 643 Other Unit ${suffix}` } })).id;
    await prisma.user.update({ where: { id: broId }, data: { businessUnitScopes: { connect: [{ id: unitId }] } } });
    await prisma.user.update({ where: { id: areaBroId }, data: { businessAreaScopes: { connect: [{ id: areaId }] } } });
    await prisma.user.update({ where: { id: otherBroId }, data: { businessUnitScopes: { connect: [{ id: otherUnitId }] } } });
    boundaryId = (await prisma.complianceBoundary.create({ data: { name: `Test 643 Boundary ${suffix}`, boundaryOwnerId } })).id;

    // S1 (the scenario's System) is onboarded, in the Business Unit and the Boundary. A Draft System is in the Business Unit too: a reader can't see it.
    await prisma.system.update({ where: { id: s.systemId }, data: { status: "ONBOARDED", businessUnits: { connect: [{ id: unitId }] } } });
    await prisma.complianceBoundarySystem.create({ data: { boundaryId, systemId: s.systemId } });
    draftSystemId = (await prisma.system.create({ data: { name: `Test 643 Draft System ${suffix}`, vendor: "v", ownerId: s.systemOwner, status: "DRAFT", businessUnits: { connect: [{ id: unitId }] } } })).id;

    const base = await getBaseFramework();
    await prisma.complianceSnapshot.create({ data: { systemId: s.systemId, frameworkId: base.id, day: d(DATE), met: 6, partiallyMet: 2, notMet: 2, notApplicable: 0, percentage: 0 } });
    riskId = (await prisma.risk.create({ data: { systemId: s.systemId, title: "Test 643 R1", description: "d", severity: "MEDIUM", likelihood: "MEDIUM", status: "OPEN", deadline: d("2026-10-10"), createdAt: d("2026-09-01") } })).id;
    await prisma.risk.create({ data: { systemId: s.systemId, title: "Test 643 R2", description: "d", severity: "MEDIUM", likelihood: "MEDIUM", status: "OPEN", deadline: d("2026-12-10"), createdAt: d("2026-09-01") } });
    const checkUp = s.checkUps.find((c) => c.target.kind === "system")!;
    await prisma.correctiveAction.create({ data: { checkUpId: checkUp.id, status: "OPEN", createdAt: d("2026-09-01") } });
    await prisma.waiverApproval.create({
      data: { systemId: s.systemId, controlId: s.systemControls[0].id, status: "APPROVED", requestedById: s.systemOwner, rationale: "Test 643", residualExposure: "Test 643", requestedExpiry: d("2026-12-31"), compensatingExplanation: "Test 643", decidedById: adminId, decidedAt: new Date("2026-10-01T09:00:00.000Z"), decisionReason: "ok", expiresOn: d("2026-12-31") },
    });
  });

  afterAll(async () => {
    await prisma.leadershipReport.deleteMany({ where: { OR: [{ businessUnitId: { in: [unitId, otherUnitId] } }, { boundaryId }] } });
    await prisma.changeEvent.deleteMany({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
    await prisma.waiverApproval.deleteMany({ where: { systemId: s.systemId } });
    await prisma.complianceSnapshot.deleteMany({ where: { systemId: s.systemId } });
    await prisma.risk.deleteMany({ where: { systemId: { in: [s.systemId, draftSystemId] } } });
    await prisma.complianceBoundary.deleteMany({ where: { id: boundaryId } });
    await prisma.system.deleteMany({ where: { id: draftSystemId } });
    await s.cleanup();
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: { in: [unitId, otherUnitId] } } });
    await prisma.businessArea.deleteMany({ where: { id: areaId } });
  });

  describe("approval", () => {
    let reportId: string;
    it("refuses nobody-signed-in with 401, every other role and other scopes' owners with 403, and a missing report with 404, changing nothing", async () => {
      reportId = await draft({ businessUnitId: unitId }, "2026-08", broId);
      const before = { events: await events(), approved: await approvedCount() };
      expect((await approveAs(null, reportId)).status).toBe(401);
      for (const role of OTHER_ROLES) expect((await approveAs(roleUserIds[role], reportId)).status, role).toBe(403);
      expect((await approveAs(otherBroId, reportId)).status).toBe(403);
      expect((await approveAs(boundaryOwnerId, reportId)).status).toBe(403); // a Boundary Owner is not the owner of a Business Unit
      expect((await approveAs(readerId, reportId)).status).toBe(403);
      expect((await approveAs(adminId, "missing")).status).toBe(404);
      expect({ events: await events(), approved: await approvedCount() }).toEqual({ events: before.events, approved: before.approved });
      expect((await prisma.leadershipReport.findUniqueOrThrow({ where: { id: reportId } })).frozenAt).toBeNull();
    });

    it("lets the Business Risk Owner approve, records who and when and one Change Event, and answers 409 the second time", async () => {
      const before = await events();
      const first = await approveAs(broId, reportId);
      expect(first.status).toBe(200);
      expect(first.json.report.frozenAt).not.toBeNull();
      expect(first.json.report.approvedByName).toBe("Test 643 bro");
      expect(await events()).toBe(before + 1);
      const row = await prisma.leadershipReport.findUniqueOrThrow({ where: { id: reportId }, include: { measures: true } });
      expect(row.frozenById).toBe(broId);
      expect(row.measures.every((m) => m.frozen !== null)).toBe(true);
      expect((await approveAs(broId, reportId)).status).toBe(409);
      expect((await approveAs(adminId, reportId)).status).toBe(409);
      expect((await approveAs(otherBroId, reportId)).status).toBe(403); // permission first, even for an approved report
      expect(await events()).toBe(before + 1);
      expect((await prisma.leadershipReport.findUniqueOrThrow({ where: { id: reportId } })).frozenAt).toEqual(row.frozenAt);
    });

    it("lets the Business Risk Owner of the Business Area, an Admin and the Boundary Owner approve their reports", async () => {
      const a = await draft({ businessUnitId: unitId }, "2026-07", broId);
      expect((await approveAs(areaBroId, a)).status).toBe(200);
      const b = await draft({ businessUnitId: unitId }, "2026-06", broId);
      expect((await approveAs(adminId, b)).status).toBe(200);
      const c = await draft({ boundaryId }, "2026-06", boundaryOwnerId);
      expect((await approveAs(otherBoundaryOwnerId, c)).status).toBe(403);
      expect((await approveAs(broId, c)).status).toBe(403);
      expect((await approveAs(boundaryOwnerId, c)).status).toBe(200);
      expect((await prisma.leadershipReport.findUniqueOrThrow({ where: { id: c } })).frozenById).toBe(boundaryOwnerId);
    });

    it("gives one approval and one Change Event when approvals race", async () => {
      const id = await draft({ businessUnitId: unitId }, "2026-05", broId);
      const before = await events();
      const results = await Promise.all([broId, adminId, areaBroId, broId].map((userId) => approveAs(userId, id)));
      expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
      expect(await events()).toBe(before + 1);
      const row = await prisma.leadershipReport.findUniqueOrThrow({ where: { id }, include: { measures: true } });
      expect(row.frozenAt).not.toBeNull();
      expect(row.measures.every((m) => m.frozen !== null)).toBe(true);
    });

    it("shows a draft the owner may approve in My tasks, and removes it once approved", async () => {
      const id = await draft({ businessUnitId: unitId }, "2026-04", broId);
      const rows = await getLeadershipReportTasks({ id: broId, role: "BUSINESS_RISK_OWNER" });
      const row = rows.find((r) => r.href === `/leadership-reports/${id}`);
      expect(row?.subtitle).toContain("ready to approve");
      expect((await getLeadershipReportTasks({ id: otherBroId, role: "BUSINESS_RISK_OWNER" })).some((r) => r.href === `/leadership-reports/${id}`)).toBe(false);
      await approveAs(broId, id);
      expect((await getLeadershipReportTasks({ id: broId, role: "BUSINESS_RISK_OWNER" })).some((r) => r.href === `/leadership-reports/${id}`)).toBe(false);
    });
  });

  describe("immutable after approval", () => {
    it("refuses every write with 409 and keeps the report identical when the underlying records change", async () => {
      const id = await draft({ businessUnitId: unitId }, MONTH, broId);
      await patchCommentary(requestAs(broId, `/api/leadership-reports/${id}/measures/OVERDUE_RISKS`, { method: "PATCH", body: { commentary: "One overdue risk, owned by the platform team." } }), ctx({ id, key: "OVERDUE_RISKS" }));
      const draftRead = await read(broId, id);
      expect(draftRead.json.report.measures.find((m: { key: string }) => m.key === "OVERDUE_RISKS").lines[0]).toMatchObject({ numerator: 1, denominator: 2 });
      expect((await approveAs(broId, id)).status).toBe(200);
      const approved = await read(broId, id);
      expect(approved.json.report.measures).toEqual(draftRead.json.report.measures);

      // Change what the figures are made of: a Risk's status and deadline, a Corrective Action, a Waiver Approval, a snapshot, the Business Unit's name.
      await prisma.risk.update({ where: { id: riskId }, data: { status: "CLOSED", deadline: d("2027-01-01") } });
      await prisma.risk.create({ data: { systemId: s.systemId, title: "Test 643 R3 later", description: "d", severity: "LOW", likelihood: "LOW", deadline: d("2026-01-01"), createdAt: d("2026-09-01") } });
      await prisma.correctiveAction.updateMany({ where: { checkUp: { id: { in: s.checkUps.map((c) => c.id) } } }, data: { status: "VERIFIED" } });
      await prisma.waiverApproval.updateMany({ where: { systemId: s.systemId }, data: { status: "REVOKED", endedAt: new Date("2026-10-02T09:00:00.000Z"), endedById: adminId, endReason: "ended" } });
      await prisma.complianceSnapshot.updateMany({ where: { systemId: s.systemId }, data: { met: 0, notMet: 10 } });
      await prisma.businessUnit.update({ where: { id: unitId }, data: { name: `Test 643 Unit renamed ${suffix}` } });
      const after = await read(broId, id);
      expect(after.json).toEqual(approved.json);
      expect(after.json.report.measures.find((m: { key: string }) => m.key === "OVERDUE_RISKS").commentary).toBe("One overdue risk, owned by the platform team.");
      await prisma.businessUnit.update({ where: { id: unitId }, data: { name: `Test 643 Unit ${suffix}` } });
      await prisma.risk.update({ where: { id: riskId }, data: { status: "OPEN", deadline: d("2026-10-10") } });

      // Every write answers 409, whoever writes, and changes nothing.
      const before = { events: await events(), row: JSON.stringify(await prisma.leadershipReport.findUniqueOrThrow({ where: { id }, include: { measures: true } })) };
      for (const userId of [broId, adminId]) {
        const comment = await patchCommentary(requestAs(userId, `/api/leadership-reports/${id}/measures/OVERDUE_RISKS`, { method: "PATCH", body: { commentary: "too late" } }), ctx({ id, key: "OVERDUE_RISKS" }));
        expect(comment.status).toBe(409);
        const date = await patchReport(requestAs(userId, `/api/leadership-reports/${id}`, { method: "PATCH", body: { reportingDate: "2026-10-30" } }), ctx({ id }));
        expect(date.status).toBe(409);
      }
      expect(await events()).toBe(before.events);
      expect(JSON.stringify(await prisma.leadershipReport.findUniqueOrThrow({ where: { id }, include: { measures: true } }))).toBe(before.row);
    });
  });

  describe("sharing and reader access", () => {
    let approvedId: string;
    let draftId: string;
    beforeAll(async () => {
      approvedId = await draft({ businessUnitId: unitId }, "2026-03", broId);
      draftId = await draft({ businessUnitId: unitId }, "2026-02", broId);
      await approveAs(broId, approvedId);
    });

    it("refuses sharing a draft with 409, and refuses everyone but the scope's owners and Admins, changing nothing", async () => {
      const before = { shares: await shareCount(), events: await events() };
      expect((await shareAs(broId, draftId, { userIds: [readerId] })).status).toBe(409);
      expect((await shareAs(null, approvedId, { userIds: [readerId] })).status).toBe(401);
      for (const role of OTHER_ROLES) expect((await shareAs(roleUserIds[role], approvedId, { userIds: [readerId] })).status, role).toBe(403);
      expect((await shareAs(otherBroId, approvedId, { userIds: [readerId] })).status).toBe(403);
      expect((await shareAs(boundaryOwnerId, approvedId, { userIds: [readerId] })).status).toBe(403);
      expect((await shareAs(broId, "missing", { userIds: [readerId] })).status).toBe(404);
      expect((await shareAs(broId, approvedId, { userIds: [] })).status).toBe(400);
      expect((await shareAs(broId, approvedId, { userIds: ["nobody"] })).status).toBe(400);
      expect((await shareAs(broId, approvedId, { userIds: [readerId, "nobody"] })).status).toBe(400);
      expect((await shareAs(broId, approvedId, {})).status).toBe(400);
      expect({ shares: await shareCount(), events: await events() }).toEqual(before);
    });

    it("refuses a deactivated User with 400, writing no share and no Change Event", async () => {
      const gone = await prisma.user.create({ data: { email: `test-643-gone-${suffix}@example.com`, name: "Test 643 gone", role: "VIEWER", deactivatedAt: new Date() } });
      userIds.push(gone.id);
      const before = { shares: await shareCount(), events: await events() };
      expect((await shareAs(broId, approvedId, { userIds: [gone.id] })).status).toBe(400);
      expect((await shareAs(broId, approvedId, { userIds: [readerId, gone.id] })).status).toBe(400);
      expect({ shares: await shareCount(), events: await events() }).toEqual(before);
    });

    it("keeps an unshared User out of the report, then lets the approver share it with chosen Users, one Change Event for each", async () => {
      expect((await read(readerId, approvedId)).status).toBe(403);
      expect(await listIds(readerId)).not.toContain(approvedId);
      const before = await events();
      const shared = await shareAs(broId, approvedId, { userIds: [readerId, reader2Id] });
      expect(shared.status).toBe(201);
      expect(shared.json.report.shares.map((x: { userId: string }) => x.userId).sort()).toEqual([readerId, reader2Id].sort());
      expect(await events()).toBe(before + 2);
      // Sharing again changes nothing and records nothing.
      expect((await shareAs(adminId, approvedId, { userIds: [readerId] })).status).toBe(201);
      expect(await prisma.leadershipReportShare.count({ where: { reportId: approvedId } })).toBe(2);
      expect(await events()).toBe(before + 2);
    });

    it("gives the reader the approved report (200) and a list that holds it, with no draft, no write and no share rights", async () => {
      const response = await read(readerId, approvedId);
      expect(response.status).toBe(200);
      expect(response.json.report.access).toBe("shared");
      expect(response.json.report.shares).toEqual([]);
      expect(response.json.report.measures).toEqual((await read(broId, approvedId)).json.report.measures);
      expect(await listIds(readerId)).toEqual([approvedId]);
      expect((await read(readerId, draftId)).status).toBe(403);
      const before = { shares: await shareCount(), events: await events() };
      const comment = await patchCommentary(requestAs(readerId, `/api/leadership-reports/${approvedId}/measures/OVERDUE_RISKS`, { method: "PATCH", body: { commentary: "x" } }), ctx({ id: approvedId, key: "OVERDUE_RISKS" }));
      expect(comment.status).toBe(403);
      expect((await patchReport(requestAs(readerId, `/api/leadership-reports/${approvedId}`, { method: "PATCH", body: { reportingDate: "2026-03-30" } }), ctx({ id: approvedId }))).status).toBe(403);
      expect((await shareAs(readerId, approvedId, { userIds: [adminId] })).status).toBe(403);
      expect((await unshareAs(readerId, approvedId, reader2Id)).status).toBe(403);
      expect((await approveAs(readerId, draftId)).status).toBe(403);
      expect({ shares: await shareCount(), events: await events() }).toEqual(before);
      expect((await getLeadershipReportTasks({ id: readerId, role: "VIEWER" })).length).toBe(0);
    });

    it("grants the reader nothing on the records behind the report: System and Risk routes keep their own authorization", async () => {
      expect((await read(readerId, approvedId)).status).toBe(200);
      const before = await prisma.risk.count({ where: { systemId: s.systemId } });
      // A Viewer reads an onboarded System's Risks as before, but can't log one; a Draft System stays hidden.
      expect((await postSystemRisk(requestAs(readerId, `/api/systems/${s.systemId}/risks`, { method: "POST", body: { title: "Test 643 nope", description: "d", severity: "LOW", likelihood: "LOW" } }), ctx({ id: s.systemId }))).status).toBe(403);
      expect((await getSystemRisks(requestAs(readerId, `/api/systems/${draftSystemId}/risks`), ctx({ id: draftSystemId }))).status).toBe(404);
      expect(await prisma.risk.count({ where: { systemId: s.systemId } })).toBe(before);
    });

    it("removes a share: the reader loses the report, and nothing else about the report changes", async () => {
      const before = await events();
      expect((await unshareAs(otherBroId, approvedId, reader2Id)).status).toBe(403);
      expect((await unshareAs(null, approvedId, reader2Id)).status).toBe(401);
      expect((await unshareAs(broId, approvedId, adminId)).status).toBe(404); // not shared with them
      expect((await unshareAs(broId, "missing", reader2Id)).status).toBe(404);
      expect(await events()).toBe(before);
      expect((await unshareAs(areaBroId, approvedId, reader2Id)).status).toBe(200);
      expect(await events()).toBe(before + 1);
      expect((await read(reader2Id, approvedId)).status).toBe(403);
      expect(await listIds(reader2Id)).not.toContain(approvedId);
      expect((await read(readerId, approvedId)).status).toBe(200);
      expect((await prisma.leadershipReport.findUniqueOrThrow({ where: { id: approvedId } })).frozenAt).not.toBeNull();
    });

    it("removes the shares with a deleted reader and with the report, and lists a managed report once", async () => {
      const lonely = await prisma.user.create({ data: { email: `test-643-lonely-${suffix}@example.com`, name: "Test 643 lonely", role: "VIEWER" } });
      userIds.push(lonely.id);
      await shareAs(broId, approvedId, { userIds: [lonely.id, broId] });
      expect((await listIds(broId)).filter((x) => x === approvedId)).toHaveLength(1);
      await prisma.user.delete({ where: { id: lonely.id } });
      expect(await prisma.leadershipReportShare.count({ where: { reportId: approvedId, userId: lonely.id } })).toBe(0);
      expect(await prisma.leadershipReportShare.count({ where: { reportId: approvedId } })).toBe(2); // the reader and the approver
    });
  });
});
