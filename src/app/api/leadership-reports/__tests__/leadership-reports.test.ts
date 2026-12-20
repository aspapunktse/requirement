import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LeadershipMeasureKey, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { getBaseFramework } from "@/test/framework-fixtures";
import { freezeLeadershipReport } from "@/lib/leadership-reports";
import { computeLeadershipMeasures } from "@/lib/leadership-report-measures";
import { getLeadershipReportTasks } from "@/lib/leadership-report-tasks";
import { GET as listReports, POST as createReport } from "../route";
import { GET as getReport, PATCH as patchReport } from "../[id]/route";
import { PATCH as patchCommentary } from "../[id]/measures/[key]/route";
import { DELETE as deleteBusinessUnit } from "../../business-units/[id]/route";

/**
 * Leadership Reports, slice 1 (#642), against real Postgres with `Test 642 …` fixtures only (CI's database is migrated, not seeded).
 * One fixture Business Unit and one fixture Compliance Boundary, with Risks, Corrective Actions, Waiver Approvals and compliance
 * snapshots whose dates are fixed in October 2026, so every measure is hand-computed below. The reporting date is 2026-10-31.
 */

type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;
const suffix = `${process.pid}-${Date.now()}`;
const email = (n: string) => `test-642-${n}-${suffix}@example.com`;
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const MONTH = "2026-10";
const DATE = "2026-10-31";
const ROLES: UserRole[] = ["VIEWER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "COMPLIANCE_MANAGER", "INTERNAL_AUDITOR", "RISK_FACILITATOR"];

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;

describe("Leadership Reports: the record, measures and freeze (#642)", () => {
  let s: Scenario;
  let adminId: string;
  let broId: string; // owns the Business Unit directly
  let areaBroId: string; // owns it through a Business Area
  let otherBroId: string; // owns another Business Unit
  let boundaryOwnerId: string;
  let otherBoundaryOwnerId: string;
  const roleUserIds: Record<string, string> = {};
  let unitId: string;
  let otherUnitId: string;
  let areaId: string;
  let boundaryId: string;
  let otherBoundaryId: string;
  let retiredBoundaryId: string;
  let s2: string;
  let s3: string;
  let s4: string;
  const createdReportIds: string[] = [];
  const userIds: string[] = [];

  const events = () => prisma.changeEvent.count({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
  const reports = () => prisma.leadershipReport.count({ where: { OR: [{ businessUnitId: { in: [unitId, otherUnitId] } }, { boundaryId: { in: [boundaryId, otherBoundaryId, retiredBoundaryId] } }] } });
  async function create(userId: string | null, body: Record<string, unknown>) {
    const response = await createReport(requestAs(userId, "/api/leadership-reports", { method: "POST", body }));
    const json = await response.json();
    if (response.status === 201) createdReportIds.push(json.report.id);
    return { status: response.status, json };
  }
  async function read(userId: string | null, id: string) {
    const response = await getReport(requestAs(userId, `/api/leadership-reports/${id}`), ctx({ id }));
    return { status: response.status, json: await response.json() };
  }
  const measure = (json: { report: { measures: { key: string; lines: { label: string; numerator: number; denominator: number; value: number | null; trend?: { asked: string; day: string | null; numerator: number | null; denominator: number | null; value: number | null }[] }[]; commentary: string | null }[] } }, key: LeadershipMeasureKey) =>
    json.report.measures.find((m) => m.key === key)!;

  beforeAll(async () => {
    s = await createCheckUpScenario("642", { systemControls: 5, organizationControls: 1 });
    const user = async (n: string, role: UserRole) => {
      const id = (await prisma.user.create({ data: { email: email(n), name: `Test 642 ${n}`, role } })).id;
      userIds.push(id);
      return id;
    };
    adminId = await user("admin", "ADMIN");
    broId = await user("bro", "BUSINESS_RISK_OWNER");
    areaBroId = await user("area-bro", "BUSINESS_RISK_OWNER");
    otherBroId = await user("other-bro", "BUSINESS_RISK_OWNER");
    boundaryOwnerId = await user("boundary-owner", "SYSTEM_OWNER");
    otherBoundaryOwnerId = await user("other-boundary-owner", "SYSTEM_OWNER");
    for (const role of ROLES) roleUserIds[role] = await user(role.toLowerCase(), role);

    areaId = (await prisma.businessArea.create({ data: { name: `Test 642 Area ${suffix}` } })).id;
    unitId = (await prisma.businessUnit.create({ data: { name: `Test 642 Unit ${suffix}`, businessAreaId: areaId } })).id;
    otherUnitId = (await prisma.businessUnit.create({ data: { name: `Test 642 Other Unit ${suffix}` } })).id;
    await prisma.user.update({ where: { id: broId }, data: { businessUnitScopes: { connect: [{ id: unitId }] } } });
    await prisma.user.update({ where: { id: areaBroId }, data: { businessAreaScopes: { connect: [{ id: areaId }] } } });
    await prisma.user.update({ where: { id: otherBroId }, data: { businessUnitScopes: { connect: [{ id: otherUnitId }] } } });

    // Systems: S1 is the scenario's. In the Business Unit: S1, S2, and S4 (a Draft, not counted in the trend). In the Boundary: S1 and S3.
    const system = async (n: string, status: "ONBOARDED" | "DRAFT", units: string[]) =>
      (await prisma.system.create({ data: { name: `Test 642 System ${n} ${suffix}`, vendor: "v", ownerId: s.systemOwner, status, businessUnits: { connect: units.map((id) => ({ id })) } } })).id;
    await prisma.system.update({ where: { id: s.systemId }, data: { status: "ONBOARDED", businessUnits: { connect: [{ id: unitId }] } } });
    s2 = await system("Two", "ONBOARDED", [unitId]);
    s3 = await system("Three", "ONBOARDED", []);
    s4 = await system("Four", "DRAFT", [unitId]);

    const boundary = async (n: string, ownerId: string, retired = false) =>
      (await prisma.complianceBoundary.create({ data: { name: `Test 642 Boundary ${n} ${suffix}`, boundaryOwnerId: ownerId, ...(retired && { retiredAt: new Date() }) } })).id;
    boundaryId = await boundary("Main", boundaryOwnerId);
    otherBoundaryId = await boundary("Other", otherBoundaryOwnerId);
    retiredBoundaryId = await boundary("Retired", boundaryOwnerId, true);
    await prisma.complianceBoundarySystem.createMany({ data: [{ boundaryId, systemId: s.systemId }, { boundaryId, systemId: s3 }] });

    // Compliance snapshots (the base Framework). Unit trend, counted Systems S1 and S2 only.
    const base = await getBaseFramework();
    const snap = (systemId: string, day: string, met: number, partiallyMet: number, notMet: number) => ({ systemId, frameworkId: base.id, day: d(day), met, partiallyMet, notMet, notApplicable: 0, percentage: 0 });
    await prisma.complianceSnapshot.createMany({
      data: [
        snap(s.systemId, "2026-10-31", 6, 2, 2),
        snap(s2, "2026-10-31", 3, 1, 0),
        snap(s4, "2026-10-31", 100, 0, 0), // a Draft System: not counted
        snap(s.systemId, "2026-09-30", 4, 3, 3),
        snap(s.systemId, "2026-06-01", 1, 0, 1),
        snap(s.systemId, "2026-11-02", 10, 0, 0), // after the reporting date: never read
      ],
    });
    await prisma.boundaryComplianceSnapshot.createMany({
      data: [
        { boundaryId, frameworkId: base.id, day: d("2026-10-31"), met: 5, partiallyMet: 0, notMet: 5, notApplicable: 0, percentage: 50 },
        { boundaryId, frameworkId: base.id, day: d("2026-09-30"), met: 2, partiallyMet: 0, notMet: 8, notApplicable: 0, percentage: 20 },
      ],
    });

    // Risks. BU: R1 R2 R3 R4 R8 (open 5, overdue 3). Boundary (S1, S3): R1 R2 R7 (open 3, overdue 2).
    const risk = async (name: string, systemId: string, extra: { status?: "OPEN" | "CLOSED"; deadline?: string; createdAt?: string }) =>
      prisma.risk.create({ data: { systemId, title: `Test 642 ${name}`, description: "d", severity: "MEDIUM", likelihood: "MEDIUM", status: extra.status ?? "OPEN", deadline: extra.deadline ? d(extra.deadline) : null, createdAt: d(extra.createdAt ?? "2026-09-01") } });
    await risk("R1 overdue", s.systemId, { deadline: "2026-10-10" });
    await risk("R2 due on the day", s.systemId, { deadline: "2026-10-31" });
    await risk("R3 no deadline", s2, {});
    const r4 = await risk("R4 closed after", s2, { status: "CLOSED", deadline: "2026-10-01" });
    const r5 = await risk("R5 closed before", s.systemId, { status: "CLOSED", deadline: "2026-10-01" });
    await risk("R6 created after", s.systemId, { deadline: "2026-10-01", createdAt: "2026-11-10" });
    await risk("R7 boundary only", s3, { deadline: "2026-10-01" });
    await risk("R8 draft system", s4, { deadline: "2026-10-01" });
    const change = (subjectId: string, systemId: string, fromStatus: string | null, toStatus: string, at: string) => ({ subjectType: "RISK" as const, subjectId, systemId, fromStatus, toStatus, changedAt: new Date(`${at}T12:00:00.000Z`) });
    await prisma.statusChange.createMany({
      data: [change(r4.id, s2, "OPEN", "CLOSED", "2026-11-05"), change(r5.id, s.systemId, null, "OPEN", "2026-09-01"), change(r5.id, s.systemId, "OPEN", "CLOSED", "2026-10-20")],
    });

    // Corrective Actions on S1's Check-ups (BU and Boundary alike): open as of the date are CA1 and CA3 of the three that existed.
    const systemCheckUps = s.checkUps.filter((c) => c.target.kind === "system");
    const orgCheckUp = s.checkUps.find((c) => c.target.kind === "organization")!;
    const action = (checkUpId: string, status: "OPEN" | "VERIFIED", createdAt: string) => prisma.correctiveAction.create({ data: { checkUpId, status, createdAt: d(createdAt) } });
    await action(systemCheckUps[0].id, "OPEN", "2026-09-01");
    const ca2 = await action(systemCheckUps[1].id, "VERIFIED", "2026-09-01");
    const ca3 = await action(systemCheckUps[2].id, "VERIFIED", "2026-09-01");
    await action(systemCheckUps[3].id, "OPEN", "2026-11-12");
    await action(orgCheckUp.id, "OPEN", "2026-09-01");
    const verified = (correctiveActionId: string, at: string) => prisma.correctiveActionRevision.create({ data: { correctiveActionId, number: 1, description: "Fixed", decision: "VERIFIED", decidedAt: new Date(`${at}T09:00:00.000Z`) } });
    await verified(ca2.id, "2026-10-15");
    await verified(ca3.id, "2026-11-10");

    // Waiver Approvals. BU (S1, S2, S4): standing W1 W2 W3 W5 W8 W9 = 6, current 4, expired 2. Boundary (S1, S3): W1 W2 W8 W11 = 4, current 2, expired 2.
    const [c1, c2, c3, c4, c5] = s.systemControls.map((c) => c.id);
    const waiver = (systemId: string, controlId: string, status: "APPROVED" | "SUPERSEDED" | "REVOKED" | "PENDING", extra: { decided?: string; expires?: string; ended?: string; supersededById?: string }) =>
      prisma.waiverApproval.create({
        data: {
          systemId,
          controlId,
          status,
          requestedById: s.systemOwner,
          rationale: "Test 642",
          residualExposure: "Test 642",
          requestedExpiry: d("2026-12-31"),
          compensatingExplanation: "Test 642",
          ...(extra.decided && { decidedById: adminId, decidedAt: new Date(`${extra.decided}T09:00:00.000Z`), decisionReason: "ok" }),
          ...(extra.expires && { expiresOn: d(extra.expires) }),
          ...(extra.ended && { endedAt: new Date(`${extra.ended}T09:00:00.000Z`), endedById: adminId, endReason: "ended" }),
          ...(extra.supersededById && { supersededById: extra.supersededById }),
        },
      });
    await waiver(s.systemId, c1, "APPROVED", { decided: "2026-10-01", expires: "2026-12-31" }); // W1 current
    await waiver(s.systemId, c2, "APPROVED", { decided: "2026-09-01", expires: "2026-10-30" }); // W2 expired the day before
    await waiver(s2, c1, "APPROVED", { decided: "2026-10-20", expires: "2026-10-31" }); // W3 valid through the date: current
    await waiver(s2, c2, "REVOKED", { decided: "2026-09-01", expires: "2026-12-01", ended: "2026-10-10" }); // W4 ended before: out
    await waiver(s2, c3, "REVOKED", { decided: "2026-09-01", expires: "2026-12-01", ended: "2026-11-10" }); // W5 ended after: current
    await waiver(s.systemId, c3, "APPROVED", { decided: "2026-11-05", expires: "2027-01-01" }); // W6 decided after: out
    const w8 = await waiver(s.systemId, c4, "APPROVED", { decided: "2026-10-05", expires: "2026-12-01" }); // W8 current
    await waiver(s.systemId, c4, "SUPERSEDED", { decided: "2026-08-01", expires: "2026-09-15", supersededById: w8.id }); // W7 superseded before: out
    const w10 = await waiver(s2, c4, "APPROVED", { decided: "2026-11-03", expires: "2027-01-01" }); // W10 decided after: out
    await waiver(s2, c4, "SUPERSEDED", { decided: "2026-08-01", expires: "2026-09-15", supersededById: w10.id }); // W9 superseded after: expired
    await waiver(s3, c1, "APPROVED", { decided: "2026-10-01", expires: "2026-10-10" }); // W11 expired, Boundary only
    await waiver(s2, c5, "PENDING", {}); // W12 never approved: out
  });

  afterAll(async () => {
    await prisma.leadershipReport.deleteMany({ where: { OR: [{ id: { in: createdReportIds } }, { businessUnitId: { in: [unitId, otherUnitId] } }, { boundaryId: { in: [boundaryId, otherBoundaryId, retiredBoundaryId] } }] } });
    await prisma.changeEvent.deleteMany({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
    await prisma.waiverApproval.updateMany({ where: { systemId: { in: [s.systemId, s2, s3, s4] } }, data: { supersededById: null } });
    await prisma.waiverApproval.deleteMany({ where: { systemId: { in: [s.systemId, s2, s3, s4] } } });
    await prisma.statusChange.deleteMany({ where: { systemId: { in: [s.systemId, s2, s3, s4] } } });
    await prisma.risk.deleteMany({ where: { systemId: { in: [s.systemId, s2, s3, s4] } } });
    await prisma.complianceBoundary.deleteMany({ where: { id: { in: [boundaryId, otherBoundaryId, retiredBoundaryId] } } });
    await prisma.system.deleteMany({ where: { id: { in: [s2, s3, s4] } } });
    await s.cleanup();
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: { in: [unitId, otherUnitId] } } });
    await prisma.businessArea.deleteMany({ where: { id: areaId } });
  });

  describe("who may create and read a draft", () => {
    it("refuses nobody-signed-in with 401 and every other role, another scope's owner and a Boundary Owner on a Business Unit with 403, changing nothing", async () => {
      const before = { reports: await reports(), events: await events() };
      expect((await create(null, { businessUnitId: unitId, month: MONTH, reportingDate: DATE })).status).toBe(401);
      for (const role of ROLES) expect((await create(roleUserIds[role], { businessUnitId: unitId, month: MONTH, reportingDate: DATE })).status, role).toBe(403);
      expect((await create(otherBroId, { businessUnitId: unitId, month: MONTH, reportingDate: DATE })).status).toBe(403);
      expect((await create(boundaryOwnerId, { businessUnitId: unitId, month: MONTH, reportingDate: DATE })).status).toBe(403);
      expect((await create(broId, { boundaryId, month: MONTH, reportingDate: DATE })).status).toBe(403); // a Business Risk Owner is not the Boundary Owner
      expect((await create(otherBoundaryOwnerId, { boundaryId, month: MONTH, reportingDate: DATE })).status).toBe(403);
      expect({ reports: await reports(), events: await events() }).toEqual(before);
    });

    it("validates the body and answers 404 for a missing scope, creating nothing", async () => {
      const before = await reports();
      expect((await create(adminId, { month: MONTH })).status).toBe(400); // no scope
      expect((await create(adminId, { businessUnitId: unitId, boundaryId, month: MONTH })).status).toBe(400); // two scopes
      expect((await create(adminId, { businessUnitId: unitId, month: "2026-13" })).status).toBe(400);
      expect((await create(adminId, { businessUnitId: unitId, month: MONTH, reportingDate: "2026-11-01" })).status).toBe(400); // outside the month
      expect((await create(adminId, { businessUnitId: "nope", month: MONTH })).status).toBe(404);
      const nextMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
      expect((await create(adminId, { businessUnitId: unitId, month: nextMonth.slice(0, 7), reportingDate: nextMonth })).status).toBe(400); // the future
      expect(await reports()).toBe(before);
    });

    it("refuses a retired Boundary with 409", async () => {
      const before = await reports();
      expect((await create(boundaryOwnerId, { boundaryId: retiredBoundaryId, month: MONTH, reportingDate: DATE })).status).toBe(409);
      expect(await reports()).toBe(before);
    });
  });

  describe("one report per scope and month", () => {
    it("gives one row and 409 to the others when creates race, with one Change Event and five measure rows", async () => {
      const before = await events();
      const results = await Promise.all([1, 2, 3].map(() => create(broId, { businessUnitId: unitId, month: MONTH, reportingDate: DATE })));
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      expect(await prisma.leadershipReport.count({ where: { businessUnitId: unitId, month: d("2026-10-01") } })).toBe(1);
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId }, include: { measures: true } });
      expect(report.measures.map((m) => m.key).sort()).toEqual(["COMPLIANCE_PERCENTAGE", "CURRENT_WAIVER_APPROVALS", "EXPIRED_WAIVER_APPROVALS", "OPEN_CORRECTIVE_ACTIONS", "OVERDUE_RISKS"]);
      expect(await events()).toBe(before + 1);
    });

    it("allows another month for the same scope, and the same month for a Boundary", async () => {
      expect((await create(broId, { businessUnitId: unitId, month: "2026-09", reportingDate: "2026-09-30" })).status).toBe(201);
      const first = await Promise.all([1, 2].map(() => create(boundaryOwnerId, { boundaryId, month: MONTH, reportingDate: DATE })));
      expect(first.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it("lets the Business Risk Owner of a Business Area, and an Admin, read the unit's report", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-10-01") } });
      expect((await read(areaBroId, report.id)).status).toBe(200);
      expect((await read(adminId, report.id)).status).toBe(200);
    });
  });

  describe("the measures, as of 2026-10-31", () => {
    it("matches the hand-computed values of the Business Unit", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-10-01") } });
      const { status, json } = await read(broId, report.id);
      expect(status).toBe(200);
      expect(json.report.frozenAt).toBeNull();
      expect(json.report.reportingDate).toBe(DATE);

      // Compliance: S1 + S2 on 2026-10-31 = 9 Met of 14 applicable (S4 is a Draft, the 2026-11-02 row is after the date). September: 4 of 10.
      const compliance = measure(json, "COMPLIANCE_PERCENTAGE");
      expect(compliance.lines).toHaveLength(1);
      const line = compliance.lines[0];
      expect(line).toMatchObject({ numerator: 9, denominator: 14, value: 64.3 });
      expect(line.trend!.map((p) => [p.asked, p.day, p.numerator, p.denominator, p.value])).toEqual([
        ["2026-05-31", null, null, null, null],
        ["2026-06-30", "2026-06-01", 1, 2, 50], // 29 days old: used
        ["2026-07-31", null, null, null, null], // the 2026-06-01 snapshot is 60 days old: not used
        ["2026-08-31", null, null, null, null],
        ["2026-09-30", "2026-09-30", 4, 10, 40],
        ["2026-10-31", "2026-10-31", 9, 14, 64.3],
      ]);

      // Open Risks R1 R2 R3 R4 R8 (R4 was still open on the date, R5 had closed, R6 did not exist); overdue R1 R4 R8 (R2 is due on the day).
      expect(measure(json, "OVERDUE_RISKS").lines[0]).toMatchObject({ numerator: 3, denominator: 5, value: 60 });
      // Corrective Actions that existed: CA1 CA2 CA3 (CA4 is later, the Organization one is in no scope); CA2 was verified before the date.
      expect(measure(json, "OPEN_CORRECTIVE_ACTIONS").lines[0]).toMatchObject({ numerator: 2, denominator: 3, value: 66.7 });
      // Standing approvals W1 W2 W3 W5 W8 W9.
      expect(measure(json, "CURRENT_WAIVER_APPROVALS").lines[0]).toMatchObject({ numerator: 4, denominator: 6, value: 66.7 });
      expect(measure(json, "EXPIRED_WAIVER_APPROVALS").lines[0]).toMatchObject({ numerator: 2, denominator: 6, value: 33.3 });
      for (const m of json.report.measures) {
        expect(m.label.length).toBeGreaterThan(0);
        expect(m.definition.length).toBeGreaterThan(0);
        expect(m.asOf).toBe(DATE);
      }
    });

    it("matches the hand-computed values of the Compliance Boundary", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { boundaryId, month: d("2026-10-01") } });
      const { status, json } = await read(boundaryOwnerId, report.id);
      expect(status).toBe(200);
      const line = measure(json, "COMPLIANCE_PERCENTAGE").lines[0];
      expect(line).toMatchObject({ numerator: 5, denominator: 10, value: 50 });
      expect(line.trend!.slice(-2).map((p) => [p.day, p.numerator, p.denominator, p.value])).toEqual([["2026-09-30", 2, 10, 20], ["2026-10-31", 5, 10, 50]]);
      expect(measure(json, "OVERDUE_RISKS").lines[0]).toMatchObject({ numerator: 2, denominator: 3, value: 66.7 }); // R1 R2 R7
      expect(measure(json, "OPEN_CORRECTIVE_ACTIONS").lines[0]).toMatchObject({ numerator: 2, denominator: 3 });
      expect(measure(json, "CURRENT_WAIVER_APPROVALS").lines[0]).toMatchObject({ numerator: 2, denominator: 4, value: 50 }); // W1 W8 of W1 W2 W8 W11
      expect(measure(json, "EXPIRED_WAIVER_APPROVALS").lines[0]).toMatchObject({ numerator: 2, denominator: 4, value: 50 });
    });

    it("shows live values: a draft follows the records, and a zero denominator has no value", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-09-01") } });
      const { json } = await read(adminId, report.id);
      // As of 2026-09-30 only R1 R3 R4 R5 R8 (created 2026-09-01) were open? R5 was open until 2026-10-20: open R1 R2 R3 R4 R5 R8 = 6, overdue (deadline before 09-30): none.
      expect(measure(json, "OVERDUE_RISKS").lines[0]).toMatchObject({ numerator: 0, denominator: 6, value: 0 });
      expect(measure(json, "OPEN_CORRECTIVE_ACTIONS").lines[0]).toMatchObject({ numerator: 3, denominator: 3 });
      const empty = await prisma.leadershipReport.create({ data: { businessUnitId: otherUnitId, month: d("2026-10-01"), reportingDate: d(DATE), measures: { create: [{ key: "OVERDUE_RISKS" }] } } });
      const result = await read(otherBroId, empty.id);
      expect(measure(result.json, "OVERDUE_RISKS").lines[0]).toEqual({ label: "Overdue of open Risks", numerator: 0, denominator: 0, value: null });
      expect(measure(result.json, "COMPLIANCE_PERCENTAGE").lines).toEqual([]); // no counted System, no snapshots: no line
    });
  });

  describe("reads", () => {
    it("refuses a reader who may not write the draft, with nothing changed", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-10-01") } });
      expect((await read(null, report.id)).status).toBe(401);
      expect((await read(otherBroId, report.id)).status).toBe(403);
      expect((await read(boundaryOwnerId, report.id)).status).toBe(403);
      for (const role of ROLES) expect((await read(roleUserIds[role], report.id)).status, role).toBe(403);
      expect((await read(adminId, "missing")).status).toBe(404);
    });

    it("lists only the reports of the reader's own scopes", async () => {
      const list = async (userId: string) => ((await (await listReports(requestAs(userId, "/api/leadership-reports"))).json()).reports as { scope: { id: string } }[]).map((r) => r.scope.id);
      expect(new Set(await list(broId))).toEqual(new Set([unitId]));
      expect(new Set(await list(boundaryOwnerId))).toEqual(new Set([boundaryId]));
      expect(await list(roleUserIds.VIEWER)).toEqual([]);
      const admin = await list(adminId);
      expect(admin).toEqual(expect.arrayContaining([unitId, boundaryId]));
      expect((await listReports(requestAs(null, "/api/leadership-reports"))).status).toBe(401);
    });

    it("gives the drafts' My tasks rows to their owners", async () => {
      const rows = await getLeadershipReportTasks({ id: broId, role: "BUSINESS_RISK_OWNER" });
      expect(rows.map((r) => r.kind)).toEqual(["Leadership Report", "Leadership Report"]);
      expect(rows[0].href).toMatch(/^\/leadership-reports\//);
      expect(await getLeadershipReportTasks({ id: roleUserIds.VIEWER, role: "VIEWER" })).toEqual([]);
    });
  });

  describe("commentary and the reporting date", () => {
    const commentOn = (userId: string | null, id: string, key: string, body: unknown) =>
      patchCommentary(requestAs(userId, `/api/leadership-reports/${id}/measures/${key}`, { method: "PATCH", body }), ctx({ id, key }));

    it("writes, edits and clears commentary, each with a Change Event, and refuses everyone else without changing anything", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-10-01") } });
      const text = () => prisma.leadershipReportMeasure.findUniqueOrThrow({ where: { reportId_key: { reportId: report.id, key: "OVERDUE_RISKS" } } });
      const before = await events();

      expect((await commentOn(broId, report.id, "OVERDUE_RISKS", { commentary: "  Three overdue, two being fixed.  " })).status).toBe(200);
      expect((await text()).commentary).toBe("Three overdue, two being fixed.");
      expect((await text()).commentaryUpdatedById).toBe(broId);
      expect(await events()).toBe(before + 1);
      expect((await commentOn(adminId, report.id, "OVERDUE_RISKS", { commentary: "Edited by an Admin" })).status).toBe(200);
      expect((await text()).commentary).toBe("Edited by an Admin");
      const detail = await read(broId, report.id);
      expect(measure(detail.json, "OVERDUE_RISKS").commentary).toBe("Edited by an Admin");
      expect(await events()).toBe(before + 2);

      const settled = await text();
      expect((await commentOn(null, report.id, "OVERDUE_RISKS", { commentary: "x" })).status).toBe(401);
      for (const [who, name] of [[otherBroId, "other BRO"], [boundaryOwnerId, "boundary owner"], ...ROLES.map((r) => [roleUserIds[r], r] as const)] as const) {
        expect((await commentOn(who, report.id, "OVERDUE_RISKS", { commentary: "intruder" })).status, name).toBe(403);
      }
      expect(await text()).toEqual(settled);
      expect(await events()).toBe(before + 2);

      expect((await commentOn(broId, report.id, "OVERDUE_RISKS", { commentary: "x".repeat(4001) })).status).toBe(400);
      expect((await commentOn(broId, report.id, "NOT_A_MEASURE", { commentary: "x" })).status).toBe(404);
      expect((await commentOn(broId, "missing", "OVERDUE_RISKS", { commentary: "x" })).status).toBe(404);
      expect(await text()).toEqual(settled);

      expect((await commentOn(broId, report.id, "OVERDUE_RISKS", { commentary: "   " })).status).toBe(200);
      expect((await text()).commentary).toBeNull();
    });

    it("changes the reporting date inside the month only, and refuses the rest unchanged", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-09-01") } });
      const patch = (userId: string | null, reportingDate: string) => patchReport(requestAs(userId, `/api/leadership-reports/${report.id}`, { method: "PATCH", body: { reportingDate } }), ctx({ id: report.id }));
      const dateOf = async () => (await prisma.leadershipReport.findUniqueOrThrow({ where: { id: report.id } })).reportingDate.toISOString().slice(0, 10);
      const before = await events();
      expect((await patch(otherBroId, "2026-09-15")).status).toBe(403);
      expect((await patch(null, "2026-09-15")).status).toBe(401);
      expect((await patch(broId, "2026-10-01")).status).toBe(400);
      expect((await patch(broId, "2026-09-31")).status).toBe(400);
      expect(await dateOf()).toBe("2026-09-30");
      expect(await events()).toBe(before);
      expect((await patch(broId, "2026-09-15")).status).toBe(200);
      expect(await dateOf()).toBe("2026-09-15");
      expect(await events()).toBe(before + 1);
      await patch(broId, "2026-09-30");
    });
  });

  describe("the freeze", () => {
    it("stores values, labels and commentary, and a frozen report never changes", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { businessUnitId: unitId, month: d("2026-10-01") } });
      await commentOn(report.id, "COMPLIANCE_PERCENTAGE", "Up from 40% in September.");
      const live = await read(broId, report.id);
      const before = await events();

      const result = await prisma.$transaction((tx) => freezeLeadershipReport(tx, report.id, adminId), READ_SNAPSHOT);
      expect(result.kind).toBe("frozen");
      expect(await events()).toBe(before + 1);

      const row = await prisma.leadershipReport.findUniqueOrThrow({ where: { id: report.id }, include: { measures: true } });
      expect(row.frozenAt).not.toBeNull();
      expect(row.frozenById).toBe(adminId);
      expect(row.frozenScopeName).toBe(`Test 642 Unit ${suffix}`);
      expect(row.measures.every((m) => m.frozen !== null)).toBe(true);

      // Change what the figures are made of, then read again: the frozen copy is the same as the draft showed at the freeze.
      await prisma.risk.create({ data: { systemId: s.systemId, title: "Test 642 R9 later", description: "d", severity: "LOW", likelihood: "LOW", deadline: d("2026-01-01"), createdAt: d("2026-09-01") } });
      await prisma.waiverApproval.updateMany({ where: { systemId: s.systemId, status: "APPROVED", expiresOn: d("2026-12-31") }, data: { expiresOn: d("2026-10-01") } });
      await prisma.businessUnit.update({ where: { id: unitId }, data: { name: `Test 642 Unit renamed ${suffix}` } });
      const frozen = await read(broId, report.id);
      expect(frozen.json.report.frozenAt).not.toBeNull();
      expect(frozen.json.report.frozenScopeName).toBe(`Test 642 Unit ${suffix}`);
      expect(frozen.json.report.measures).toEqual(live.json.report.measures.map((m: { key: string }) => ({ ...m, commentary: m.key === "COMPLIANCE_PERCENTAGE" ? "Up from 40% in September." : null })));
      expect(measure(frozen.json, "OVERDUE_RISKS").lines[0]).toMatchObject({ numerator: 3, denominator: 5 });
      await prisma.businessUnit.update({ where: { id: unitId }, data: { name: `Test 642 Unit ${suffix}` } });

      // Every write is refused with 409 and changes nothing; the freeze itself is not repeated.
      const stored = JSON.stringify(row.measures.map((m) => [m.key, m.commentary, m.frozen]).sort());
      expect((await commentOn(report.id, "OVERDUE_RISKS", "too late", broId)).status).toBe(409);
      expect((await patchReport(requestAs(broId, `/api/leadership-reports/${report.id}`, { method: "PATCH", body: { reportingDate: "2026-10-30" } }), ctx({ id: report.id }))).status).toBe(409);
      const again = await prisma.$transaction((tx) => freezeLeadershipReport(tx, report.id, broId), READ_SNAPSHOT);
      expect(again.kind).toBe("already-frozen");
      const after = await prisma.leadershipReport.findUniqueOrThrow({ where: { id: report.id }, include: { measures: true } });
      expect(after.frozenAt).toEqual(row.frozenAt);
      expect(after.frozenById).toBe(adminId);
      expect(after.reportingDate).toEqual(row.reportingDate);
      expect(JSON.stringify(after.measures.map((m) => [m.key, m.commentary, m.frozen]).sort())).toBe(stored);
      expect(await events()).toBe(before + 1);

      // A frozen report is no task any more.
      expect((await getLeadershipReportTasks({ id: broId, role: "BUSINESS_RISK_OWNER" })).map((r) => r.href)).not.toContain(`/leadership-reports/${report.id}`);
    });

    it("answers not-found for a report that does not exist", async () => {
      expect((await prisma.$transaction((tx) => freezeLeadershipReport(tx, "missing", adminId), READ_SNAPSHOT)).kind).toBe("not-found");
    });

    it("rolls the freeze back with the transaction that called it", async () => {
      const report = await prisma.leadershipReport.findFirstOrThrow({ where: { boundaryId, month: d("2026-10-01") } });
      await expect(
        prisma.$transaction(async (tx) => {
          await freezeLeadershipReport(tx, report.id, adminId);
          throw new Error("approval failed");
        }, READ_SNAPSHOT),
      ).rejects.toThrow("approval failed");
      const row = await prisma.leadershipReport.findUniqueOrThrow({ where: { id: report.id }, include: { measures: true } });
      expect(row.frozenAt).toBeNull();
      expect(row.measures.every((m) => m.frozen === null)).toBe(true);
    });

    async function commentOn(id: string, key: string, commentary: string, userId: string = broId) {
      return patchCommentary(requestAs(userId, `/api/leadership-reports/${id}/measures/${key}`, { method: "PATCH", body: { commentary } }), ctx({ id, key }));
    }
  });

  describe("deleting a Business Unit", () => {
    it("is refused with 409 while it has Leadership Reports", async () => {
      const response = await deleteBusinessUnit(requestAs(adminId, `/api/business-units/${unitId}`, { method: "DELETE" }), ctx({ id: unitId }));
      // The unit also has Systems, which is refused first; a unit with reports and no Systems is refused for the reports.
      expect(response.status).toBe(409);
      expect(await prisma.businessUnit.count({ where: { id: unitId } })).toBe(1);
      await prisma.system.updateMany({ where: { id: { in: [s.systemId, s2, s4] } }, data: {} });
      const bare = await prisma.businessUnit.create({ data: { name: `Test 642 Bare ${suffix}` } });
      await prisma.leadershipReport.create({ data: { businessUnitId: bare.id, month: d("2026-10-01"), reportingDate: d(DATE) } });
      const refused = await deleteBusinessUnit(requestAs(adminId, `/api/business-units/${bare.id}`, { method: "DELETE" }), ctx({ id: bare.id }));
      expect(refused.status).toBe(409);
      expect((await refused.json()).error).toMatch(/Leadership Reports/);
      expect(await prisma.businessUnit.count({ where: { id: bare.id } })).toBe(1);
      await prisma.leadershipReport.deleteMany({ where: { businessUnitId: bare.id } });
      await prisma.businessUnit.delete({ where: { id: bare.id } });
    });
  });
});

describe("the compliance trend after snapshot thinning (#642)", () => {
  const tag = `${process.pid}-${Date.now()}-thin`;
  let unitId: string;
  let ownerId: string;
  const systemIds: string[] = [];

  beforeAll(async () => {
    ownerId = (await prisma.user.create({ data: { email: `test-642-thin-${tag}@example.com`, name: "Test 642 thin owner", role: "SYSTEM_OWNER" } })).id;
    unitId = (await prisma.businessUnit.create({ data: { name: `Test 642 Thin Unit ${tag}` } })).id;
    for (const n of ["A", "B"]) {
      systemIds.push((await prisma.system.create({ data: { name: `Test 642 Thin ${n} ${tag}`, vendor: "v", ownerId, status: "ONBOARDED", businessUnits: { connect: [{ id: unitId }] } } })).id);
    }
    const base = await getBaseFramework();
    // Retention keeps the earliest snapshot of a month per System, so the two Systems' kept days differ.
    await prisma.complianceSnapshot.createMany({
      data: [
        { systemId: systemIds[0], frameworkId: base.id, day: d("2026-05-01"), met: 0, partiallyMet: 0, notMet: 10, notApplicable: 0, percentage: 0 },
        { systemId: systemIds[1], frameworkId: base.id, day: d("2026-05-15"), met: 10, partiallyMet: 0, notMet: 0, notApplicable: 0, percentage: 100 },
      ],
    });
  });

  afterAll(async () => {
    await prisma.complianceSnapshot.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: unitId } });
    await prisma.user.deleteMany({ where: { id: ownerId } });
  });

  it("takes each System's latest snapshot on or before the point, so the May 31 point is 50%, not 100%", async () => {
    const measures = await prisma.$transaction((tx) => computeLeadershipMeasures(tx, { businessUnitId: unitId }, d("2026-05-31")), READ_SNAPSHOT);
    const trend = measures.find((m) => m.key === "COMPLIANCE_PERCENTAGE")!.lines[0].trend!;
    const last = trend[trend.length - 1];
    expect(last).toMatchObject({ asked: "2026-05-31", day: "2026-05-15", numerator: 10, denominator: 20, value: 50 });
    // Before the second System's snapshot only the first one exists.
    const early = await prisma.$transaction((tx) => computeLeadershipMeasures(tx, { businessUnitId: unitId }, d("2026-05-10")), READ_SNAPSHOT);
    expect(early.find((m) => m.key === "COMPLIANCE_PERCENTAGE")!.lines[0]).toMatchObject({ numerator: 0, denominator: 10, value: 0 });
  });
});
