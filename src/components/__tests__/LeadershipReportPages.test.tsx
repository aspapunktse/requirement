import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { ReportSheet } from "../LeadershipReportSheet";
import { ReportSide, reportHistory } from "../LeadershipReportSide";
import { ReportPicker } from "../LeadershipReportPicker";
import { AreaView } from "../LeadershipReportAreaView";
import { LeadershipReportsHome } from "../LeadershipReportsHome";
import type { ReportDetail, ReportSummary } from "@/lib/leadership-reports";
import type { AreaView as AreaViewData } from "@/lib/leadership-report-area";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const measures: ReportDetail["measures"] = [
  { key: "COMPLIANCE_PERCENTAGE", label: "Compliance Percentage", definition: "Met of applicable Requirements.", asOf: "2026-10-31", commentary: "Compliance is steady.", lines: [{ label: "ISO 27001", numerator: 6, denominator: 10, value: 60, trend: [{ asked: "2026-09-30", value: 50 }, { asked: "2026-10-31", value: 60 }] } as never] },
  { key: "OVERDUE_RISKS", label: "Overdue Risks", definition: "Open Risks past their deadline.", asOf: "2026-10-31", commentary: null, lines: [{ label: "Overdue of open Risks", numerator: 2, denominator: 3, value: 66.7 }] },
  { key: "OPEN_CORRECTIVE_ACTIONS", label: "Open Corrective Actions", definition: "d", asOf: "2026-10-31", commentary: null, lines: [] },
];

const base: ReportDetail = {
  id: "r1",
  scope: { kind: "BUSINESS_UNIT", id: "u1", name: "Finance" },
  month: "2026-10",
  reportingDate: "2026-10-31",
  frozenAt: null,
  createdAt: "2026-10-01T08:00:00.000Z",
  access: "manage",
  frozenScopeName: null,
  approvedByName: null,
  shares: [],
  measures,
};
const approved: ReportDetail = { ...base, frozenAt: "2026-11-02T09:00:00.000Z", frozenScopeName: "Finance", approvedByName: "Ada BRO" };

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ReportSheet", () => {
  it("shows a draft's live figures with the reporting date and commentary forms for whoever manages it", () => {
    render(<ReportSheet report={base} />);
    expect(screen.getByRole("heading", { name: /Finance, October 2026/ })).toBeInTheDocument();
    expect(screen.getByText(/Draft\./)).toBeInTheDocument();
    expect(screen.getByText(/60%/)).toBeInTheDocument();
    expect(screen.getByText("No figures: nothing was recorded for this scope as of the reporting date.")).toBeInTheDocument();
    expect(screen.getAllByRole("textbox").length).toBeGreaterThan(0); // commentary editors
    expect(screen.getByLabelText(/Reporting date/i)).toBeInTheDocument();
  });

  it("shows an approved report read-only: frozen, who approved it, the commentary as text", () => {
    render(<ReportSheet report={approved} />);
    expect(screen.getByText(/Frozen\./)).toBeInTheDocument();
    expect(screen.getAllByText(/Ada BRO/).length).toBeGreaterThan(0);
    expect(screen.getByText("Compliance is steady.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByLabelText(/Reporting date/i)).toBeNull();
    expect(screen.getByText("No figures: nothing was recorded for this scope as of the reporting date.")).toBeInTheDocument();
    expect(screen.getAllByText("No commentary was written.").length).toBe(2); // the two measures without commentary (the third has no figures)
  });

  it("shows the shared reader the frozen aggregates only, with nothing to edit", () => {
    render(<ReportSheet report={{ ...approved, access: "shared" }} />);
    expect(screen.getByText(/not the records behind them/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Compliance is steady.")).toBeInTheDocument();
  });

  it("names the scope as it was when approved", () => {
    render(<ReportSheet report={{ ...approved, frozenScopeName: "Old Finance" }} />);
    expect(screen.getByRole("heading", { name: /Old Finance, October 2026/ })).toBeInTheDocument();
    expect(screen.getByText(/keeps the name/)).toBeInTheDocument();
  });
});

describe("ReportSide", () => {
  it("offers a draft's owner the approval and a disabled Export PDF", () => {
    render(<ReportSide report={base} candidates={[]} />);
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "Export PDF" })).toBeNull();
    expect(screen.getByText(/once it is approved and frozen/)).toBeInTheDocument();
  });

  it("shows an approved report's owner who approved it, the Export PDF link and the share panel", () => {
    render(<ReportSide report={{ ...approved, shares: [{ userId: "x", name: "Lena Leader", email: "l@example.com", sharedAt: "2026-11-03T10:00:00.000Z", sharedByName: "Ada BRO" }] }} candidates={[{ id: "y", name: "Mo Mgr", email: "m@example.com" }]} />);
    const link = screen.getByRole("link", { name: "Export PDF" });
    expect(link).toHaveAttribute("href", "/leadership-reports/r1/print");
    expect(screen.getByRole("heading", { name: "Approved and frozen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.getAllByText(/Lena Leader/).length).toBeGreaterThan(0);
  });

  it("gives a shared reader the export and no share list or approval", () => {
    render(<ReportSide report={{ ...approved, access: "shared" }} candidates={[]} />);
    expect(screen.getByRole("link", { name: "Export PDF" })).toBeInTheDocument();
    expect(screen.getByText(/shared with you/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.queryByText(/Share with/i)).toBeNull();
  });

  it("builds the history newest first from what the report holds", () => {
    const history = reportHistory({ ...approved, shares: [{ userId: "x", name: "Lena", email: "l@e.com", sharedAt: "2026-11-03T10:00:00.000Z", sharedByName: null }] });
    expect(history.map((event) => event.what)).toEqual(["Shared with Lena", "Approved and frozen", "Draft created"]);
  });
});

describe("ReportPicker", () => {
  const summary = (id: string, month: string, name: string, frozen: boolean): ReportSummary => ({
    id,
    month,
    scope: { kind: "BUSINESS_UNIT", id: name, name },
    reportingDate: `${month}-28`,
    frozenAt: frozen ? "2026-11-01T00:00:00.000Z" : null,
    createdAt: "2026-10-01T00:00:00.000Z",
    access: "manage",
  });

  it("says so when there are no reports", () => {
    render(<ReportPicker reports={[]} />);
    expect(screen.getByText("There are no Leadership Reports for you yet.")).toBeInTheDocument();
  });

  it("lists the months of the selected scope as links tagged Frozen or Draft, and goes to the first report of another scope", async () => {
    const reports = [summary("a", "2026-10", "Finance", false), summary("b", "2026-09", "Finance", true), summary("c", "2026-10", "Sales", false)];
    render(<ReportPicker reports={reports} selectedId="a" />);
    const months = screen.getByRole("group", { name: "Month" });
    expect(within(months).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/leadership-reports/a", "/leadership-reports/b"]);
    expect(within(months).getByText("Frozen")).toBeInTheDocument();
    expect(within(months).getByText("Draft")).toBeInTheDocument();
    expect(within(months).getByRole("link", { name: /October 2026/ })).toHaveAttribute("aria-current", "page");
    await userEvent.selectOptions(screen.getByRole("combobox"), "BUSINESS_UNIT:Sales");
    expect(push).toHaveBeenCalledWith("/leadership-reports/c");
  });
});

describe("LeadershipReportsHome", () => {
  const props = { businessUnits: [{ value: "u1", label: "Finance" }], boundaries: [], defaultMonth: "2026-10" };
  const mine: ReportSummary = { id: "a", month: "2026-10", scope: { kind: "BUSINESS_UNIT", id: "u1", name: "Finance" }, reportingDate: "2026-10-31", frozenAt: null, createdAt: "2026-10-01T00:00:00.000Z", access: "manage" };
  const sharedWithMe: ReportSummary = { ...mine, id: "s", scope: { kind: "BOUNDARY", id: "b1", name: "Cloud" }, access: "shared", frozenAt: "2026-11-01T00:00:00.000Z" };

  it("shows the owner's reports and the reports shared with them, without the Business Area tab when there is no area", () => {
    render(<LeadershipReportsHome {...props} reports={[mine, sharedWithMe]} areas={[]} />);
    expect(screen.getByRole("heading", { name: "Leadership reports" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /October 2026/ }).map((link) => link.getAttribute("href"))).toContain("/leadership-reports/a");
    expect(screen.getByRole("link", { name: /Cloud, October 2026/ })).toHaveAttribute("href", "/leadership-reports/s");
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("offers the Business Area tab to someone with an area, and loads the view there", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ view: { area: { id: "ar", name: "Operations" }, month: "2026-10", units: [], total: null } }));
    render(<LeadershipReportsHome {...props} reports={[]} areas={[{ id: "ar", name: "Operations" }]} />);
    expect(screen.getByRole("tab", { name: "Reports" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: "Business Area" }));
    expect(await screen.findByText("This Business Area has no Business Units.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/leadership-reports/business-areas/ar?month=2026-10");
  });
});

describe("AreaView", () => {
  const view = (overrides: Partial<AreaViewData> = {}): AreaViewData => ({
    area: { id: "ar", name: "Operations" },
    month: "2026-10",
    units: [
      { businessUnit: { id: "u1", name: "Finance" }, report: { id: "r1", status: "approved", reportingDate: "2026-10-31", frozenAt: "2026-11-02T09:00:00.000Z", approvedByName: "Ada BRO" } },
      { businessUnit: { id: "u2", name: "Sales" }, report: { id: "r2", status: "draft", reportingDate: "2026-10-31", frozenAt: null, approvedByName: null } },
      { businessUnit: { id: "u3", name: "Legal" }, report: null },
    ],
    total: { approvedReports: 1, systems: 2, mayCountSystemTwice: false, measures: [{ key: "OVERDUE_RISKS", label: "Overdue Risks", definition: "d", lines: [{ label: "Overdue of open Risks", numerator: 2, denominator: 3, value: 66.7 }] }] },
    ...overrides,
  });

  it("shows a loading state, then each unit with its report (approved, draft, missing) and the total", async () => {
    let resolve!: (response: Response) => void;
    vi.mocked(fetch).mockReturnValue(new Promise((r) => (resolve = r)));
    render(<AreaView areas={[{ id: "ar", name: "Operations" }]} defaultMonth="2026-10" />);
    expect(screen.getByRole("status", { name: "Loading the Business Area" })).toBeInTheDocument();
    resolve(json({ view: view() }));
    expect(await screen.findByRole("link", { name: "Finance" })).toHaveAttribute("href", "/leadership-reports/r1");
    expect(screen.getByRole("link", { name: "Sales" })).toHaveAttribute("href", "/leadership-reports/r2");
    expect(screen.getByText("Legal")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Legal" })).toBeNull();
    expect(screen.getByText("Missing")).toBeInTheDocument();
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getAllByText("Approved").length).toBeGreaterThan(0);
    expect(screen.getByText("66.7%")).toBeInTheDocument();
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(screen.getByText(/2 of 3 Business Units have no approved report/)).toBeInTheDocument();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("flags a total that may count a System twice", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ view: view({ total: { ...view().total!, systems: null, mayCountSystemTwice: true } }) }));
    render(<AreaView areas={[{ id: "ar", name: "Operations" }]} defaultMonth="2026-10" />);
    expect(await screen.findByRole("note")).toHaveTextContent("May count a System twice.");
  });

  it("says there is no total when no unit has an approved report", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ view: view({ total: null }) }));
    render(<AreaView areas={[{ id: "ar", name: "Operations" }]} defaultMonth="2026-10" />);
    expect(await screen.findByText(/there is no total yet/)).toBeInTheDocument();
  });

  it("shows the server's message when the request is refused, and a plain one when it fails", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(json({ error: "Not allowed to read this Business Area" }, 403));
    const { unmount } = render(<AreaView areas={[{ id: "ar", name: "Operations" }]} defaultMonth="2026-10" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Not allowed to read this Business Area");
    unmount();
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    render(<AreaView areas={[{ id: "ar", name: "Operations" }]} defaultMonth="2026-10" />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Could not load the Business Area"));
  });

  it("loads again when the month changes", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ view: view() }));
    render(<AreaView areas={[{ id: "ar", name: "Operations" }]} defaultMonth="2026-10" />);
    await screen.findByRole("link", { name: "Finance" });
    const input = screen.getByLabelText("Reporting month");
    await userEvent.clear(input);
    await userEvent.type(input, "2026-09");
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/leadership-reports/business-areas/ar?month=2026-09"));
  });
});
