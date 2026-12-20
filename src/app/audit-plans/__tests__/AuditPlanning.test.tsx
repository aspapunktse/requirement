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

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const choices = { systems: [], boundaries: [], organizationControls: [], controls: [], audits: [] };
const parts = (score: number) => ({ criticality: 5, openNonconformities: 1, lastAuditedOn: null, monthsSinceAudit: null, criticalityPoints: 40, nonconformityPoints: 6, monthPoints: 30, score });
const entry = (id: string, name: string, rank: number, inPlan: boolean, extra: Partial<PlanDetail["entries"][number]> = {}): PlanDetail["entries"][number] => ({
  id, kind: "SYSTEM", subjectId: `s-${id}`, name, rank, scoreRank: rank, inPlan, parts: parts(80 - rank), override: null, overrideHistory: [], internalAudit: null, ...extra,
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
      plan: { year: 2027, revision: 2, capacity: 1, approvedAt: null, approvedByName: null, entries: [{ rank: 1, name: "Payroll", kind: "SYSTEM", inPlan: true, scoreRank: 1, parts: parts(70), override: null, audit: { title: "Payroll audit", status: "LAUNCHED" } }] },
      workpapers: [{ id: "w1", auditTitle: "Payroll audit", entryName: "Payroll", preparedByName: "Pat", signedOffByName: "Sam", signedOffAt: "2027-01-20T00:00:00.000Z", scope: "Access", population: "", sampleSize: null, sampleRationale: "Risk based", conclusion: "Fine", evidenceReferences: [{ url: "https://e.example.org/a", note: "v3" }] }],
    };
    render(<PrintAuditPack pack={pack} organizationName="Acme" />);
    expect(screen.getByRole("heading", { name: /Audit Plan 2027, revision 2/ })).toBeTruthy();
    expect(screen.getByText("https://e.example.org/a (v3)")).toBeTruthy();
    expect(screen.getByText("Anna")).toBeTruthy();
  });
});
