import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { loadPrintableReport } from "@/lib/leadership-reports";
import { PrintLeadershipReport } from "@/app/leadership-reports/[id]/print/PrintLeadershipReport";
import { POST as createReport } from "../route";
import { GET as getReport } from "../[id]/route";
import { PATCH as patchCommentary } from "../[id]/measures/[key]/route";
import { POST as approve } from "../[id]/approve/route";
import { POST as share } from "../[id]/shares/route";

/**
 * The print view of a Leadership Report (#644), against real Postgres with `Test 644 print …` fixtures only: approved reports only, read
 * like the report itself, and holding the frozen values and nothing else (no share list). Reporting date 2026-10-31.
 */

const suffix = `${process.pid}-${Date.now()}`;
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;

describe("Leadership Report print view (#644)", () => {
  const userIds: string[] = [];
  let adminId: string;
  let broId: string;
  let otherBroId: string;
  let readerId: string;
  let outsiderId: string;
  let unitId: string;
  let systemId: string;
  let draftId: string;
  let approvedId: string;
  const COMMENT = "Test 644 commentary: the overdue Risk is being worked.";

  beforeAll(async () => {
    const user = async (n: string, role: "ADMIN" | "BUSINESS_RISK_OWNER" | "VIEWER" | "SYSTEM_OWNER") => {
      const id = (await prisma.user.create({ data: { email: `test-644-print-${n}-${suffix}@example.com`, name: `Test 644 print ${n}`, role } })).id;
      userIds.push(id);
      return id;
    };
    adminId = await user("admin", "ADMIN");
    broId = await user("bro", "BUSINESS_RISK_OWNER");
    otherBroId = await user("other-bro", "BUSINESS_RISK_OWNER");
    readerId = await user("reader", "VIEWER");
    outsiderId = await user("outsider", "VIEWER");
    const ownerId = await user("owner", "SYSTEM_OWNER");
    unitId = (await prisma.businessUnit.create({ data: { name: `Test 644 Print Unit ${suffix}` } })).id;
    await prisma.user.update({ where: { id: broId }, data: { businessUnitScopes: { connect: [{ id: unitId }] } } });
    systemId = (await prisma.system.create({ data: { name: `Test 644 Print System ${suffix}`, vendor: "v", ownerId, status: "ONBOARDED", businessUnits: { connect: [{ id: unitId }] } } })).id;
    await prisma.risk.create({ data: { systemId, title: `Test 644 print risk ${suffix}`, description: "d", severity: "MEDIUM", likelihood: "MEDIUM", status: "OPEN", deadline: d("2026-09-10"), createdAt: d("2026-08-01") } });
    const make = async (month: string) => {
      const response = await createReport(requestAs(broId, "/api/leadership-reports", { method: "POST", body: { businessUnitId: unitId, month, reportingDate: month === "2026-10" ? "2026-10-31" : "2026-09-30" } }));
      return (await response.json()).report.id as string;
    };
    draftId = await make("2026-09");
    approvedId = await make("2026-10");
    const commentary = await patchCommentary(requestAs(broId, `/api/leadership-reports/${approvedId}/measures/OVERDUE_RISKS`, { method: "PATCH", body: { commentary: COMMENT } }), ctx({ id: approvedId, key: "OVERDUE_RISKS" }));
    expect(commentary.status).toBe(200);
    expect((await approve(requestAs(broId, `/api/leadership-reports/${approvedId}/approve`, { method: "POST" }), ctx({ id: approvedId }))).status).toBe(200);
    const shared = await share(requestAs(broId, `/api/leadership-reports/${approvedId}/shares`, { method: "POST", body: { userIds: [readerId] } }), ctx({ id: approvedId }));
    expect(shared.status).toBe(201);
  });

  afterAll(async () => {
    cleanup();
    await prisma.leadershipReport.deleteMany({ where: { businessUnitId: unitId } });
    await prisma.changeEvent.deleteMany({ where: { action: "LEADERSHIP_REPORT_CHANGED", actorId: { in: userIds } } });
    await prisma.risk.deleteMany({ where: { systemId } });
    await prisma.system.deleteMany({ where: { id: systemId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: unitId } });
  });

  const asUser = (id: string, role: "ADMIN" | "BUSINESS_RISK_OWNER" | "VIEWER") => ({ id, role });

  it("is not available for a draft: 'not approved' to whoever may read it, and a refusal to everyone else", async () => {
    expect((await loadPrintableReport(asUser(broId, "BUSINESS_RISK_OWNER"), draftId)).kind).toBe("not-approved");
    expect((await loadPrintableReport(asUser(adminId, "ADMIN"), draftId)).kind).toBe("not-approved");
    expect((await loadPrintableReport(asUser(otherBroId, "BUSINESS_RISK_OWNER"), draftId)).kind).toBe("forbidden");
    expect((await loadPrintableReport(asUser(readerId, "VIEWER"), draftId)).kind).toBe("forbidden");
    expect((await loadPrintableReport(asUser(adminId, "ADMIN"), "missing")).kind).toBe("not-found");
  });

  it("is refused to a User the approved report was not shared with, and to another unit's owner", async () => {
    expect((await loadPrintableReport(asUser(outsiderId, "VIEWER"), approvedId)).kind).toBe("forbidden");
    expect((await loadPrintableReport(asUser(otherBroId, "BUSINESS_RISK_OWNER"), approvedId)).kind).toBe("forbidden");
  });

  it("reads the approved report for its owner, an Admin and a reader it was shared with, without the share list", async () => {
    for (const reader of [asUser(broId, "BUSINESS_RISK_OWNER"), asUser(adminId, "ADMIN"), asUser(readerId, "VIEWER")]) {
      const result = await loadPrintableReport(reader, approvedId);
      expect(result.kind).toBe("ok");
      if (result.kind === "ok") expect(result.report.shares).toEqual([]);
    }
  });

  it("prints exactly the frozen report: every figure, definition and the commentary equal what was stored, and nothing about the shares", async () => {
    const stored = await prisma.leadershipReportMeasure.findMany({ where: { reportId: approvedId } });
    const frozenByKey = new Map(stored.map((measure) => [measure.key, measure.frozen as { label: string; definition: string; commentary: string | null; lines: { label: string; numerator: number; denominator: number; value: number | null }[] }]));
    // The report as the route returns it equals the stored copy (and carries no contributions).
    const apiReport = (await (await getReport(requestAs(readerId, `/api/leadership-reports/${approvedId}`), ctx({ id: approvedId }))).json()).report;
    for (const measure of apiReport.measures) {
      expect(measure.lines.map(({ label, numerator, denominator, value }: { label: string; numerator: number; denominator: number; value: number | null }) => ({ label, numerator, denominator, value }))).toEqual(
        frozenByKey.get(measure.key)!.lines.map(({ label, numerator, denominator, value }) => ({ label, numerator, denominator, value })),
      );
    }

    window.print = vi.fn();
    for (const reader of [asUser(broId, "BUSINESS_RISK_OWNER"), asUser(readerId, "VIEWER")]) {
      const result = await loadPrintableReport(reader, approvedId);
      if (result.kind !== "ok") throw new Error("not readable");
      const { container } = render(<PrintLeadershipReport report={result.report} organizationName="Test 644 Org" />);
      const text = container.textContent ?? "";
      for (const [key, frozen] of frozenByKey) {
        const section = container.querySelector(`section[aria-label="${frozen.label}"]`);
        expect(section, key).not.toBeNull();
        expect(section!.textContent).toContain(frozen.definition);
        for (const line of frozen.lines) {
          expect(section!.textContent).toContain(line.label);
          expect(section!.textContent).toContain(`${line.numerator} of ${line.denominator}`);
          expect(section!.textContent).toContain(line.value === null ? "—" : `${line.value}%`);
        }
        if (frozen.commentary) expect(section!.textContent).toContain(frozen.commentary);
      }
      expect(text).toContain(COMMENT);
      expect(text).toContain("Test 644 print bro"); // approved by
      expect(text).toContain("Test 644 Org");
      // The share list is not in the document, for the owner who sees it on the page or the reader who doesn't.
      expect(text).not.toContain("Test 644 print reader");
      expect(text).not.toContain(`test-644-print-reader-${suffix}@example.com`);
      cleanup();
    }
  });

  it("keeps printing the frozen values after the records behind them change", async () => {
    const before = await loadPrintableReport(asUser(broId, "BUSINESS_RISK_OWNER"), approvedId);
    await prisma.risk.updateMany({ where: { systemId }, data: { status: "CLOSED" } });
    const after = await loadPrintableReport(asUser(broId, "BUSINESS_RISK_OWNER"), approvedId);
    expect(after).toEqual(before);
  });
});
