import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { getBaseFramework } from "@/test/framework-fixtures";
import { buildAreaTotal } from "@/lib/leadership-report-area";
import { POST as createReport } from "../route";
import { GET as getReport } from "../[id]/route";
import { POST as approve } from "../[id]/approve/route";
import { GET as getArea } from "../business-areas/[id]/route";

/**
 * The Business Area view of Leadership Reports (#644), against real Postgres with `Test 644 …` fixtures only (CI's database is migrated,
 * not seeded). A Business Area with four Business Units: two approved, one draft, one with no report. One System declares both approved
 * units, so a total that added the units up would count it twice. Reporting date 2026-10-31.
 */

const suffix = `${process.pid}-${Date.now()}`;
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const OTHER_ROLES: UserRole[] = ["VIEWER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "COMPLIANCE_MANAGER", "INTERNAL_AUDITOR", "RISK_FACILITATOR"];

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;

describe("Business Area view of Leadership Reports (#644)", () => {
  const userIds: string[] = [];
  const roleUserIds: Record<string, string> = {};
  let adminId: string;
  let areaBroId: string; // assigned the Business Area
  let unitBroId: string; // assigned one unit of it directly, not the area
  let otherBroId: string; // another area
  let areaId: string;
  let otherAreaId: string;
  const unit: Record<"one" | "two" | "three" | "four", string> = { one: "", two: "", three: "", four: "" };
  let otherUnitId: string;
  const system: Record<"a" | "shared" | "b" | "c", string> = { a: "", shared: "", b: "", c: "" };
  const systemIds: string[] = [];
  let frameworkName: string;

  const reportCount = () => prisma.leadershipReport.count({ where: { businessUnitId: { in: [...Object.values(unit), otherUnitId] } } });
  const events = () => prisma.changeEvent.count({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
  const area = async (userId: string | null, id: string, month: string) => {
    const response = await getArea(requestAs(userId, `/api/leadership-reports/business-areas/${id}?month=${month}`), ctx({ id }));
    return { status: response.status, json: await response.json() };
  };
  async function approved(businessUnitId: string, month: string) {
    const created = await createReport(requestAs(adminId, "/api/leadership-reports", { method: "POST", body: { businessUnitId, month, reportingDate: month === "2026-10" ? "2026-10-31" : "2026-09-30" } }));
    expect(created.status).toBe(201);
    const id = (await created.json()).report.id as string;
    expect((await approve(requestAs(adminId, `/api/leadership-reports/${id}/approve`, { method: "POST" }), ctx({ id }))).status).toBe(200);
    return id;
  }
  const totalLine = (json: { view: { total: { measures: { key: string; lines: { label: string; numerator: number; denominator: number; value: number | null }[] }[] } } }, key: string) =>
    json.view.total.measures.find((measure) => measure.key === key)!.lines;

  beforeAll(async () => {
    const user = async (n: string, role: UserRole) => {
      const id = (await prisma.user.create({ data: { email: `test-644-${n}-${suffix}@example.com`, name: `Test 644 ${n}`, role } })).id;
      userIds.push(id);
      return id;
    };
    adminId = await user("admin", "ADMIN");
    areaBroId = await user("area-bro", "BUSINESS_RISK_OWNER");
    unitBroId = await user("unit-bro", "BUSINESS_RISK_OWNER");
    otherBroId = await user("other-bro", "BUSINESS_RISK_OWNER");
    for (const role of OTHER_ROLES) roleUserIds[role] = await user(role.toLowerCase(), role);
    const ownerId = roleUserIds.SYSTEM_OWNER;

    areaId = (await prisma.businessArea.create({ data: { name: `Test 644 Area ${suffix}` } })).id;
    otherAreaId = (await prisma.businessArea.create({ data: { name: `Test 644 Other Area ${suffix}` } })).id;
    for (const key of ["one", "two", "three", "four"] as const) unit[key] = (await prisma.businessUnit.create({ data: { name: `Test 644 Unit ${key} ${suffix}`, businessAreaId: areaId } })).id;
    otherUnitId = (await prisma.businessUnit.create({ data: { name: `Test 644 Other Unit ${suffix}`, businessAreaId: otherAreaId } })).id;
    await prisma.user.update({ where: { id: areaBroId }, data: { businessAreaScopes: { connect: [{ id: areaId }] } } });
    await prisma.user.update({ where: { id: unitBroId }, data: { businessUnitScopes: { connect: [{ id: unit.one }] } } });
    await prisma.user.update({ where: { id: otherBroId }, data: { businessAreaScopes: { connect: [{ id: otherAreaId }] } } });

    const make = async (key: keyof typeof system, units: string[]) => {
      system[key] = (await prisma.system.create({ data: { name: `Test 644 System ${key} ${suffix}`, vendor: "v", ownerId, status: "ONBOARDED", businessUnits: { connect: units.map((id) => ({ id })) } } })).id;
      systemIds.push(system[key]);
    };
    await make("a", [unit.one]);
    await make("shared", [unit.one, unit.two]); // declares two of the area's units
    await make("b", [unit.two]);
    await make("c", [unit.three]);
    const base = await getBaseFramework();
    frameworkName = base.name;
    // Compliance: A is 6 of 10 applicable Met, the shared System 4 of 8. A snapshot on the reporting date of both months.
    for (const day of ["2026-09-30", "2026-10-31"]) {
      await prisma.complianceSnapshot.create({ data: { systemId: system.a, frameworkId: base.id, day: d(day), met: 6, partiallyMet: 2, notMet: 2, notApplicable: 0, percentage: 0 } });
      await prisma.complianceSnapshot.create({ data: { systemId: system.shared, frameworkId: base.id, day: d(day), met: 4, partiallyMet: 2, notMet: 2, notApplicable: 0, percentage: 0 } });
    }
    // Risks: A and the shared System each have one overdue open Risk; B one open Risk not overdue; C one overdue (in the draft's unit).
    const risk = (key: keyof typeof system, title: string, deadline: string) =>
      prisma.risk.create({ data: { systemId: system[key], title: `Test 644 ${title} ${suffix}`, description: "d", severity: "MEDIUM", likelihood: "MEDIUM", status: "OPEN", deadline: d(deadline), createdAt: d("2026-08-01") } });
    await risk("a", "A", "2026-09-10");
    await risk("shared", "Shared", "2026-09-10");
    await risk("b", "B", "2026-12-10");
    await risk("c", "C", "2026-09-10");
  });

  afterAll(async () => {
    const units = [...Object.values(unit), otherUnitId];
    await prisma.leadershipReport.deleteMany({ where: { businessUnitId: { in: units } } });
    await prisma.changeEvent.deleteMany({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
    await prisma.complianceSnapshot.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.risk.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: { in: units } } });
    await prisma.businessArea.deleteMany({ where: { id: { in: [areaId, otherAreaId] } } });
  });

  describe("access", () => {
    it("refuses nobody with 401, every other role, another area's owner and a unit's owner with 403, and a missing area with 404, changing nothing", async () => {
      const before = { reports: await reportCount(), events: await events() };
      expect((await area(null, areaId, "2026-10")).status).toBe(401);
      for (const role of OTHER_ROLES) expect((await area(roleUserIds[role], areaId, "2026-10")).status, role).toBe(403);
      expect((await area(otherBroId, areaId, "2026-10")).status).toBe(403);
      expect((await area(unitBroId, areaId, "2026-10")).status).toBe(403); // owns one unit of it, but not the Business Area
      expect((await area(adminId, "missing", "2026-10")).status).toBe(404);
      expect((await area(areaBroId, "missing", "2026-10")).status).toBe(404);
      expect((await area(adminId, areaId, "2026-13")).status).toBe(400);
      expect((await area(adminId, areaId, "")).status).toBe(400);
      expect({ reports: await reportCount(), events: await events() }).toEqual(before);
    });

    it("lets an Admin and the Business Risk Owner assigned the area read it, and each owner only their own", async () => {
      expect((await area(adminId, areaId, "2026-10")).status).toBe(200);
      expect((await area(areaBroId, areaId, "2026-10")).status).toBe(200);
      expect((await area(otherBroId, otherAreaId, "2026-10")).status).toBe(200);
      expect((await area(areaBroId, otherAreaId, "2026-10")).status).toBe(403);
    });
  });

  describe("a month with two approved reports, a draft and a missing report", () => {
    let oneId: string;
    let twoId: string;
    let threeId: string;

    beforeAll(async () => {
      oneId = await approved(unit.one, "2026-10");
      twoId = await approved(unit.two, "2026-10");
      const draft = await createReport(requestAs(adminId, "/api/leadership-reports", { method: "POST", body: { businessUnitId: unit.three, month: "2026-10", reportingDate: "2026-10-31" } }));
      threeId = (await draft.json()).report.id;
    });

    it("stores each System's contribution in the frozen measures, and never sends it", async () => {
      const row = await prisma.leadershipReport.findUniqueOrThrow({ where: { id: oneId }, include: { measures: true } });
      const stored = (key: string) => (row.measures.find((measure) => measure.key === key)!.frozen as { lines: { contributions?: { systemId: string; numerator: number; denominator: number }[] }[] }).lines;
      expect(stored("OVERDUE_RISKS")[0].contributions?.map((c) => c.systemId).sort()).toEqual([system.a, system.shared].sort());
      expect(stored("COMPLIANCE_PERCENTAGE")[0].contributions).toEqual(expect.arrayContaining([{ systemId: system.a, numerator: 6, denominator: 10 }, { systemId: system.shared, numerator: 4, denominator: 8 }]));
      const read = await getReport(requestAs(adminId, `/api/leadership-reports/${oneId}`), ctx({ id: oneId }));
      expect(JSON.stringify(await read.json())).not.toContain("contributions");
      const approvedResponse = await approve(requestAs(adminId, `/api/leadership-reports/${oneId}/approve`, { method: "POST" }), ctx({ id: oneId }));
      expect(approvedResponse.status).toBe(409); // already approved: nothing more is stored
    });

    it("lists every unit: approved, draft and missing, and counts a System once in the total", async () => {
      const { status, json } = await area(areaBroId, areaId, "2026-10");
      expect(status).toBe(200);
      expect(json.view.area).toEqual({ id: areaId, name: `Test 644 Area ${suffix}` });
      expect(json.view.month).toBe("2026-10");
      const byName = Object.fromEntries(json.view.units.map((row: { businessUnit: { id: string }; report: { status: string; id: string } | null }) => [row.businessUnit.id, row.report]));
      expect(byName[unit.one]).toMatchObject({ id: oneId, status: "approved", approvedByName: "Test 644 admin" });
      expect(byName[unit.two]).toMatchObject({ id: twoId, status: "approved" });
      expect(byName[unit.three]).toMatchObject({ id: threeId, status: "draft", frozenAt: null });
      expect(byName[unit.four]).toBeNull(); // missing, still listed
      expect(json.view.units).toHaveLength(4);

      expect(json.view.total).toMatchObject({ approvedReports: 2, systems: 3, mayCountSystemTwice: false });
      // Unit one: A 1 of 1, shared 1 of 1. Unit two: shared 1 of 1, B 0 of 1. Each System once: 2 of 3 (adding the units up gives 3 of 4).
      expect(totalLine(json, "OVERDUE_RISKS")).toEqual([{ label: "Overdue of open Risks", numerator: 2, denominator: 3, value: 66.7 }]);
      // Compliance: A 6 of 10 and the shared System 4 of 8, once: 10 of 18 (adding the units up gives 14 of 26).
      expect(totalLine(json, "COMPLIANCE_PERCENTAGE")).toEqual([{ label: frameworkName, numerator: 10, denominator: 18, value: 55.6 }]);
    });

    it("leaves a draft out of the total, then counts it once it is approved", async () => {
      const before = (await area(adminId, areaId, "2026-10")).json;
      expect(totalLine(before, "OVERDUE_RISKS")[0]).toMatchObject({ numerator: 2, denominator: 3 }); // unit three's overdue Risk is not in it
      expect((await approve(requestAs(adminId, `/api/leadership-reports/${threeId}/approve`, { method: "POST" }), ctx({ id: threeId }))).status).toBe(200);
      const after = (await area(adminId, areaId, "2026-10")).json;
      expect(after.view.total.approvedReports).toBe(3);
      expect(totalLine(after, "OVERDUE_RISKS")[0]).toMatchObject({ numerator: 3, denominator: 4 });
      expect(after.view.units.find((row: { businessUnit: { id: string } }) => row.businessUnit.id === unit.three).report.status).toBe("approved");
    });

    it("has no total for a month with no approved report, and still lists every unit as missing", async () => {
      const { json } = await area(adminId, areaId, "2026-02");
      expect(json.view.total).toBeNull();
      expect(json.view.units.map((row: { report: unknown }) => row.report)).toEqual([null, null, null, null]);
    });

    it("keeps the total the same after a record behind a report changes (it is built from the frozen reports)", async () => {
      const before = (await area(adminId, areaId, "2026-10")).json.view.total;
      await prisma.risk.updateMany({ where: { systemId: system.a }, data: { deadline: d("2027-01-01") } });
      try {
        expect((await area(adminId, areaId, "2026-10")).json.view.total).toEqual(before);
      } finally {
        await prisma.risk.updateMany({ where: { systemId: system.a }, data: { deadline: d("2026-09-10") } });
      }
    });
  });

  describe("a report frozen before the contributions were stored", () => {
    it("falls back to adding up the units' totals and says it may count a System twice", async () => {
      await approved(unit.one, "2026-09");
      const two = await approved(unit.two, "2026-09");
      const withContributions = (await area(adminId, areaId, "2026-09")).json.view.total;
      expect(withContributions).toMatchObject({ mayCountSystemTwice: false, systems: 3 });

      // An old frozen report: no contributions in its stored measures.
      const measures = await prisma.leadershipReportMeasure.findMany({ where: { reportId: two } });
      for (const measure of measures) {
        const frozen = { ...(measure.frozen as { lines: Record<string, unknown>[]; systemIds?: string[] }) };
        delete frozen.systemIds;
        await prisma.leadershipReportMeasure.update({ where: { id: measure.id }, data: { frozen: { ...frozen, lines: frozen.lines.map((line) => Object.fromEntries(Object.entries(line).filter(([name]) => name !== "contributions"))) } as never } });
      }
      const { json } = await area(adminId, areaId, "2026-09");
      expect(json.view.total).toMatchObject({ approvedReports: 2, systems: null, mayCountSystemTwice: true });
      expect(totalLine(json, "OVERDUE_RISKS")).toEqual([{ label: "Overdue of open Risks", numerator: 3, denominator: 4, value: 75 }]);
    });
  });

  describe("a report covers its Systems, so a later report supersedes an earlier one even with nothing to contribute (#644)", () => {
    it("drops an earlier overdue Risk once the System's last open Risk is closed before the later reporting date", async () => {
      // A System in units one and two with a single overdue Risk. Unit one reports on 2026-08-10 (the Risk is open and overdue); the Risk is
      // then closed and unit two reports on 2026-08-31, where the System has no open Risk and so no contribution at all.
      const x = await prisma.system.create({ data: { name: `Test 644 System x ${suffix}`, vendor: "v", ownerId: roleUserIds.SYSTEM_OWNER, status: "ONBOARDED", businessUnits: { connect: [{ id: unit.one }, { id: unit.two }] } } });
      systemIds.push(x.id);
      const risk = await prisma.risk.create({ data: { systemId: x.id, title: `Test 644 Closing ${suffix}`, description: "d", severity: "MEDIUM", likelihood: "MEDIUM", status: "OPEN", deadline: d("2026-07-10"), createdAt: d("2026-07-01") } });
      const report = async (businessUnitId: string, reportingDate: string) => {
        const created = await createReport(requestAs(adminId, "/api/leadership-reports", { method: "POST", body: { businessUnitId, month: "2026-08", reportingDate } }));
        expect(created.status).toBe(201);
        const id = (await created.json()).report.id as string;
        expect((await approve(requestAs(adminId, `/api/leadership-reports/${id}/approve`, { method: "POST" }), ctx({ id }))).status).toBe(200);
      };
      await report(unit.one, "2026-08-10");
      const early = await area(adminId, areaId, "2026-08");
      expect(totalLine(early.json, "OVERDUE_RISKS")[0]).toMatchObject({ numerator: 1 }); // the overdue Risk counts while it is the latest word
      await prisma.risk.update({ where: { id: risk.id }, data: { status: "CLOSED" } });
      await report(unit.two, "2026-08-31");
      const { json } = await area(adminId, areaId, "2026-08");
      expect(json.view.total.mayCountSystemTwice).toBe(false);
      // a, the shared System and b each have one open Risk, none overdue on those dates; the closed Risk no longer counts.
      expect(totalLine(json, "OVERDUE_RISKS")).toEqual([{ label: "Overdue of open Risks", numerator: 0, denominator: 3, value: 0 }]);
    });
  });

  describe("buildAreaTotal", () => {
    const risks = (reportingDate: string, unitName: string, systemIds: string[], contributions: { systemId: string; numerator: number; denominator: number }[]) => ({
      unitName,
      reportingDate,
      measures: [{ key: "OVERDUE_RISKS" as const, label: "Overdue Risks", definition: "d", asOf: reportingDate, commentary: null, systemIds, lines: [{ label: "L", numerator: 0, denominator: 0, value: null, contributions }] }],
    });
    const pooledRisks = (total: ReturnType<typeof buildAreaTotal>) => total!.measures.find((m) => m.key === "OVERDUE_RISKS")!.lines;

    it("takes a System's contribution from the report with the later reporting date, and is null with no report", () => {
      expect(buildAreaTotal([])).toBeNull();
      const total = buildAreaTotal([risks("2026-10-15", "A", ["s1"], [{ systemId: "s1", numerator: 1, denominator: 4 }]), risks("2026-10-31", "B", ["s1"], [{ systemId: "s1", numerator: 3, denominator: 4 }])])!;
      expect(pooledRisks(total)).toEqual([{ label: "L", numerator: 3, denominator: 4, value: 75 }]);
      expect(total.systems).toBe(1);
    });

    it("lets a later report with no contribution for a System supersede an earlier nonzero one (the last open Risk closed)", () => {
      const early = risks("2026-10-15", "A", ["s1", "s2"], [{ systemId: "s1", numerator: 1, denominator: 1 }, { systemId: "s2", numerator: 0, denominator: 1 }]);
      const late = risks("2026-10-31", "B", ["s1"], []); // s1 now has no open Risk, so nothing to contribute
      const total = buildAreaTotal([early, late])!;
      expect(pooledRisks(total)).toEqual([{ label: "L", numerator: 0, denominator: 1, value: 0 }]); // s1 from the later report (zero), s2 from the early one
      expect(total.systems).toBe(2);
    });

    it("pools compliance by Framework id: two versions with the same name stay apart, and a rename does not split one", () => {
      const compliance = (reportingDate: string, unitName: string, lines: { label: string; frameworkId: string; contributions: { systemId: string; numerator: number; denominator: number }[] }[]) => ({
        unitName,
        reportingDate,
        measures: [{ key: "COMPLIANCE_PERCENTAGE" as const, label: "Compliance", definition: "d", asOf: reportingDate, commentary: null, systemIds: ["s1", "s2"], lines: lines.map((line) => ({ ...line, numerator: 0, denominator: 0, value: null })) }],
      });
      const one = compliance("2026-10-31", "A", [
        { label: "ISO 27001", frameworkId: "f-v1", contributions: [{ systemId: "s1", numerator: 5, denominator: 10 }] },
        { label: "ISO 27001", frameworkId: "f-v2", contributions: [{ systemId: "s1", numerator: 8, denominator: 10 }] },
      ]);
      one.measures[0].systemIds = ["s1"]; // unit A declares s1 only; unit B declares both
      const two = compliance("2026-10-30", "B", [{ label: "ISO 27001 (renamed)", frameworkId: "f-v1", contributions: [{ systemId: "s2", numerator: 3, denominator: 10 }] }]);
      const lines = buildAreaTotal([one, two])!.measures.find((m) => m.key === "COMPLIANCE_PERCENTAGE")!.lines;
      expect(lines).toHaveLength(2);
      expect(lines.map((line) => [line.numerator, line.denominator])).toEqual(expect.arrayContaining([[8, 10], [8, 20]])); // v2: s1 (8 of 10); v1: s1 from A and s2 from B (5+3 of 20)
      // A compliance line without a Framework id (frozen before it) makes the total fall back and say so.
      const old = compliance("2026-10-31", "C", [{ label: "ISO 27001", frameworkId: "x", contributions: [] }]);
      delete (old.measures[0].lines[0] as { frameworkId?: string }).frameworkId;
      expect(buildAreaTotal([old, two])!.mayCountSystemTwice).toBe(true);
    });
  });
});
