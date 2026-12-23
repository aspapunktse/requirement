import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlanDetail } from "@/lib/audit-plan-rules";
import type { WorkpaperView } from "@/lib/workpaper-rules";
import type { AuditPack } from "@/lib/audit-pack-rules";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh, back: vi.fn() }) }));

import { AuditPlanning } from "../AuditPlanning";
import ErrorPage from "../error";
import Loading from "../loading";
import { PrintAuditPack } from "../PrintAuditPack";
import { isBehind, progress, quarters } from "../plan-view";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const choices = { systems: [], boundaries: [], organizationControls: [], controls: [], audits: [] };
const parts = (score: number) => ({ criticality: 5, openNonconformities: 1, lastAuditedOn: null, monthsSinceAudit: null, criticalityPoints: 40, nonconformityPoints: 6, monthPoints: 30, score });
const entry = (id: string, name: string, rank: number, inPlan: boolean, extra: Partial<PlanDetail["entries"][number]> = {}): PlanDetail["entries"][number] => ({
  id, kind: "SYSTEM", subjectId: `s-${id}`, name, rank, scoreRank: rank, inPlan, plannedQuarter: null, parts: parts(80 - rank), override: null, overrideHistory: [], internalAudit: null, ...extra,
});
const plan = (status: PlanDetail["status"], extra: Partial<PlanDetail> = {}): PlanDetail => ({
  id: "p1", year: 2027, revision: 1, status, capacity: 1, entryCount: 2, submittedAt: null, approvedAt: null, returnReason: null,
  createdByName: null, submittedByName: null, approvedByName: null, returnedByName: null, returnedAt: null, scoredAt: null,
  revisions: [{ id: "p1", revision: 1, status }],
  entries: [entry("e1", "Payroll", 1, true), entry("e2", "Intranet", 2, false)],
  ...extra,
});
const workpaper = (over: Partial<WorkpaperView> = {}): WorkpaperView => ({
  id: "w1", internalAuditId: "a1", auditTitle: "Payroll audit", auditStatus: "LAUNCHED", status: "SIGNED_OFF", preparedById: "u1", preparedByName: "Pat", createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-02T00:00:00.000Z",
  scope: "Access", population: "", sampleSize: null, sampleRationale: "Risk based", conclusion: "", notes: "", evidenceReferences: [], revisions: [], ...over,
});
const base = { plans: [], role: "INTERNAL_AUDITOR" as const, userId: "u1", userName: "Ida", choices, workpapers: [], tasks: [], packLog: [], organizationName: "Acme", today: "2027-02-01", defaultYear: 2028 };
const view = (p: PlanDetail | null, over: Record<string, unknown> = {}) => render(<AuditPlanning {...base} plans={p ? [{ ...p }] : []} plan={p} {...over} />);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  push.mockClear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Audit planning page (#640)", () => {
  it("ranks the areas with a cut line and shows the score written out from its parts", () => {
    view(plan("DRAFT"));
    expect(screen.getAllByText("Payroll").length).toBeGreaterThan(0);
    expect(screen.getByText(/Below the line/)).toBeTruthy();
    expect(screen.getAllByText(/Criticality 5 of 5/).length).toBeGreaterThan(0);
  });

  it("filters the table from a stat card", async () => {
    view(plan("APPROVED"));
    await userEvent.click(screen.getByRole("button", { name: /No audit yet/ }));
    expect(screen.queryByText("Intranet")).toBeNull();
    expect(screen.getAllByText("Payroll").length).toBeGreaterThan(0);
  });

  it("an Internal Auditor overrides a rank, and the server's refusal is shown", async () => {
    fetchMock.mockResolvedValue(json({ error: "A reason is required" }, 400));
    view(plan("DRAFT"));
    await userEvent.type(screen.getByLabelText("Reason for Payroll"), "Because");
    await userEvent.click(screen.getByRole("button", { name: "Override the rank" }));
    expect(await screen.findByText("A reason is required")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("an Admin approves a submitted plan only after asking, and can send it back with a reason", async () => {
    fetchMock.mockResolvedValue(json({ plan: {} }));
    view(plan("SUBMITTED"), { role: "ADMIN", userName: "Ada" });
    expect(screen.getByRole("button", { name: "Approve the plan" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Approve the plan" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Yes, approve" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/audit-plans/p1/approve", expect.objectContaining({ method: "POST" })));

    const sendBack = screen.getByRole("button", { name: "Send it back with a reason" }) as HTMLButtonElement;
    expect(sendBack.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText("Reason for sending the plan back"), "Rank 2 needs a reason");
    await userEvent.click(sendBack);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/audit-plans/p1/return", expect.objectContaining({ body: JSON.stringify({ reason: "Rank 2 needs a reason" }) })));
  });

  it("an Internal Auditor can't decide a submitted plan", async () => {
    view(plan("SUBMITTED"));
    await userEvent.click(screen.getByRole("tab", { name: /Approval/ }));
    expect(screen.queryByRole("button", { name: "Approve the plan" })).toBeNull();
    expect(screen.getAllByText(/Waiting for an Admin/).length).toBeGreaterThan(0);
  });

  it("Workpapers stay private: an Admin sees only the lock, never the content", async () => {
    view(plan("APPROVED"), { role: "ADMIN", workpapers: [workpaper()] });
    await userEvent.click(screen.getByRole("tab", { name: /Workpapers/ }));
    expect(screen.getByText(/private to Internal Auditors/)).toBeTruthy();
    expect(screen.queryByText("Payroll audit")).toBeNull();
  });

  it("the export tab builds a pack from the chosen signed-off Workpapers and shows it as a document", async () => {
    const pack: AuditPack = {
      builtAt: "2027-02-01T10:00:00.000Z", builtByName: "Ida", recipient: "Anna", purpose: "Surveillance audit",
      plan: { year: 2027, revision: 1, capacity: 1, approvedAt: "2027-01-10T00:00:00.000Z", approvedByName: "Ada", entries: [] },
      workpapers: [],
    };
    fetchMock.mockResolvedValue(json({ pack }));
    const p = plan("APPROVED", { entries: [entry("e1", "Payroll", 1, true, { internalAudit: { id: "a1", title: "Payroll audit", status: "LAUNCHED", dueDate: "2027-03-01" } })] });
    view(p, { workpapers: [workpaper(), workpaper({ id: "w2", internalAuditId: "a2", status: "DRAFT" })] });
    await userEvent.click(screen.getByRole("tab", { name: /Export pack/ }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    await userEvent.type(screen.getByPlaceholderText(/External auditor/), "Anna");
    await userEvent.click(screen.getByRole("button", { name: "Build the pack" }));
    await waitFor(() => expect(screen.getByLabelText("Audit pack")).toBeTruthy());
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toMatchObject({ workpaperIds: ["w1"], recipient: "Anna" });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/audit-plans/p1/export");
  });

  it("the export tab shows the server's refusal and builds nothing", async () => {
    fetchMock.mockResolvedValue(json({ error: "Only an approved Audit Plan can be exported" }, 409));
    view(plan("APPROVED"));
    await userEvent.click(screen.getByRole("tab", { name: /Export pack/ }));
    await userEvent.click(screen.getByRole("button", { name: "Build the pack" }));
    expect(await screen.findByText("Only an approved Audit Plan can be exported")).toBeTruthy();
    expect(screen.queryByLabelText("Audit pack")).toBeNull();
  });

  it("the export is off until the plan is approved, and an Admin has no form", async () => {
    const { unmount } = view(plan("SUBMITTED"));
    await userEvent.click(screen.getByRole("tab", { name: /Export pack/ }));
    expect((screen.getByRole("button", { name: "Build the pack" }) as HTMLButtonElement).disabled).toBe(true);
    unmount();
    view(plan("APPROVED"), { role: "ADMIN" });
    await userEvent.click(screen.getByRole("tab", { name: /Export pack/ }));
    expect(screen.queryByRole("button", { name: "Build the pack" })).toBeNull();
    expect(screen.getByText(/Only an Internal Auditor exports a pack/)).toBeTruthy();
  });

  it("lists my tasks with a count", async () => {
    view(plan("DRAFT"), { tasks: [{ id: "t1", kind: "audit-plan", title: "Send the plan", subtitle: "2027", status: "Draft", href: "/audit-plans/p1" }] });
    expect(screen.getByRole("tab", { name: /My tasks/ }).textContent).toContain("1");
    await userEvent.click(screen.getByRole("tab", { name: /My tasks/ }));
    expect(within(screen.getByRole("list", { name: "My tasks" })).getByText("Send the plan")).toBeTruthy();
  });

  it("offers to start the plan when there is none, to Internal Auditors only", () => {
    const { unmount } = view(null);
    expect(screen.getByRole("button", { name: "Create draft" })).toBeTruthy();
    unmount();
    view(null, { role: "ADMIN" });
    expect(screen.queryByRole("button", { name: "Create draft" })).toBeNull();
  });
});

describe("Audit planning loading and error states (#640)", () => {
  it("shows a loading status", () => {
    render(<Loading />);
    expect(screen.getByRole("status", { name: "Loading the Audit Plan" })).toBeTruthy();
  });
  it("shows the error and tries again", async () => {
    const reset = vi.fn();
    render(<ErrorPage error={new Error("x")} reset={reset} />);
    expect(screen.getByRole("alert").textContent).toContain("Could not load the Audit Plan");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });
});

describe("PrintAuditPack (#640)", () => {
  it("holds the plan and the signed-off Workpapers, nothing else", () => {
    const pack: AuditPack = {
      builtAt: "2027-02-01T10:00:00.000Z", builtByName: "Ida", recipient: "Anna", purpose: null,
      plan: { year: 2027, revision: 2, capacity: 1, approvedAt: null, approvedByName: null, entries: [{ rank: 1, name: "Payroll", kind: "SYSTEM", inPlan: true, plannedQuarter: 3, scoreRank: 1, parts: parts(70), override: null, audit: { title: "Payroll audit", status: "LAUNCHED" } }] },
      workpapers: [{ id: "w1", auditTitle: "Payroll audit", entryName: "Payroll", preparedByName: "Pat", signedOffByName: "Sam", signedOffAt: "2027-01-20T00:00:00.000Z", scope: "Access", population: "", sampleSize: null, sampleRationale: "Risk based", conclusion: "Fine", evidenceReferences: [{ url: "https://e.example.org/a", note: "v3" }] }],
    };
    render(<PrintAuditPack pack={pack} organizationName="Acme" />);
    expect(screen.getByRole("heading", { name: /Audit Plan 2027, revision 2/ })).toBeTruthy();
    expect(screen.getByText("https://e.example.org/a (v3)")).toBeTruthy();
    expect(screen.getByText("Anna")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Quarter" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Q3" })).toBeTruthy();
  });
});

describe("planned quarter (#683)", () => {
  const audit = (status: string, dueDate: string) => ({ id: "a1", title: "Payroll audit", status, dueDate });
  const approved = (entries: PlanDetail["entries"]) => plan("APPROVED", { entries, capacity: entries.length });
  const at = (quarter: number | null, extra: Partial<PlanDetail["entries"][number]> = {}) => entry("e1", "Payroll", 1, true, { plannedQuarter: quarter, ...extra });

  it("is behind only after the quarter's last day, audit or no audit, and never when closed, outside the plan or unapproved", () => {
    const ends = ["2027-03-31", "2027-06-30", "2027-09-30", "2027-12-31"];
    const after = ["2027-04-01", "2027-07-01", "2027-10-01", "2028-01-01"];
    for (const [i, last] of ends.entries()) {
      const p = approved([at(i + 1)]);
      expect(isBehind(p, p.entries[0], last)).toBe(false);
      expect(isBehind(p, p.entries[0], after[i])).toBe(true);
    }
    const late = "2028-06-01";
    expect(isBehind(approved([]), at(1, { internalAudit: audit("CLOSED", "2027-01-01") }), late)).toBe(false);
    expect(isBehind(approved([]), at(1, { inPlan: false }), late)).toBe(false);
    expect(isBehind(plan("DRAFT"), at(1), late)).toBe(false);
    // The planned quarter wins over a due date in another quarter, either way.
    expect(isBehind(approved([]), at(4, { internalAudit: audit("LAUNCHED", "2027-02-01") }), "2027-05-01")).toBe(false);
    expect(isBehind(approved([]), at(1, { internalAudit: audit("LAUNCHED", "2027-11-01") }), "2027-05-01")).toBe(true);
    // Without a quarter the due date decides, and no audit is never behind.
    expect(isBehind(approved([]), at(null, { internalAudit: audit("DRAFT", "2027-02-01") }), "2027-02-01")).toBe(false);
    expect(isBehind(approved([]), at(null, { internalAudit: audit("DRAFT", "2027-02-01") }), "2027-02-02")).toBe(true);
    expect(isBehind(approved([]), at(null), late)).toBe(false);
  });

  it("counts by planned quarter, falling back to the due date, and the rows add up to the in-plan count", () => {
    const e = (id: string, quarter: number | null, dueDate: string | null, status = "LAUNCHED", inPlan = true) =>
      entry(id, id, 1, inPlan, { plannedQuarter: quarter, internalAudit: dueDate ? audit(status, dueDate) : null });
    const p = plan("APPROVED", {
      entries: [e("planned-over-due", 3, "2027-02-01"), e("planned-no-audit", 1, null), e("by-due", null, "2027-05-01", "CLOSED"), e("neither", null, null), e("other-year", null, "2028-02-01"), e("outside", 2, "2027-05-01", "LAUNCHED", false)],
    });
    const rows = quarters(p, "2027-04-01");
    expect(rows.map((r) => [r.label, r.planned, r.closed, r.launched, r.behind])).toEqual([
      ["Q1 2027", 1, 0, 0, 1],
      ["Q2 2027", 1, 1, 0, 0],
      ["Q3 2027", 1, 0, 1, 0],
      ["Q4 2027", 0, 0, 0, 0],
      ["No quarter", 2, 0, 1, 0],
    ]);
    expect(rows.reduce((sum, r) => sum + r.planned, 0)).toBe(progress(p).n);
    expect(quarters(plan("APPROVED", { entries: [e("a", 1, null)] }), "2027-01-01").map((r) => r.label)).not.toContain("No quarter");
  });

  it("an Internal Auditor sets and clears the quarter on a draft", async () => {
    fetchMock.mockImplementation(async () => json({ plan: {} }));
    const { unmount } = view(plan("DRAFT"));
    const save = screen.getByRole("button", { name: "Save the quarter" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText("Planned quarter for Payroll"), "2");
    await userEvent.click(save);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/audit-plans/p1/entries/e1/quarter", expect.objectContaining({ method: "PUT", body: JSON.stringify({ quarter: 2 }) })));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    unmount();
    view(plan("RETURNED", { entries: [at(2)] }));
    expect(screen.getByRole("cell", { name: "Q2" })).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Planned quarter for Payroll"), "");
    await userEvent.click(screen.getByRole("button", { name: "Save the quarter" }));
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/audit-plans/p1/entries/e1/quarter", expect.objectContaining({ body: JSON.stringify({ quarter: null }) })));
  });

  it("a failed save shows the error and the stored value", async () => {
    fetchMock.mockResolvedValue(json({ error: "This Audit Plan is not a draft any more" }, 409));
    view(plan("DRAFT", { entries: [at(1)] }));
    const select = screen.getByLabelText("Planned quarter for Payroll") as HTMLSelectElement;
    await userEvent.selectOptions(select, "4");
    await userEvent.click(screen.getByRole("button", { name: "Save the quarter" }));
    expect(await screen.findByText("This Audit Plan is not a draft any more")).toBeTruthy();
    expect(select.value).toBe("1");
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["an Admin on a draft", "DRAFT", "ADMIN"],
    ["a submitted plan", "SUBMITTED", "INTERNAL_AUDITOR"],
    ["an approved plan", "APPROVED", "INTERNAL_AUDITOR"],
    ["a superseded plan", "SUPERSEDED", "INTERNAL_AUDITOR"],
  ] as const)("shows plain text for %s", (_label, status, role) => {
    view(plan(status, { entries: [at(2)] }), { role });
    expect(screen.queryByLabelText("Planned quarter for Payroll")).toBeNull();
    expect(screen.getByText("Planned for Q2 2027.")).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Q2" })).toBeTruthy();
  });

  it("marks a planned entry with no audit as behind, and shows the progress table with a No quarter row", async () => {
    view(plan("APPROVED", { capacity: 2, entries: [at(1), entry("e2", "Intranet", 2, true)] }), { today: "2027-04-01" });
    expect(screen.getByText("Behind")).toBeTruthy();
    expect(screen.getByText("Behind plan")).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: /Approval/ }));
    expect(screen.getByRole("columnheader", { name: "Quarter" })).toBeTruthy();
    expect(screen.getByRole("row", { name: /Q1 2027 1 0 0 1 behind/ })).toBeTruthy();
    expect(screen.getByRole("row", { name: /No quarter 1 0 0/ })).toBeTruthy();
  });
});
