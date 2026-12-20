import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkpaperView } from "@/lib/workpaper-rules";
import { WorkpaperPanel } from "../WorkpaperPanel";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh, back: vi.fn() }) }));

const mockFetch = (status: number, body: unknown) => vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
const calls = () => (fetch as ReturnType<typeof vi.fn>).mock.calls as unknown as [string, RequestInit][];

const workpaper = (over: Partial<WorkpaperView> = {}): WorkpaperView => ({
  id: "w1",
  internalAuditId: "a1",
  auditTitle: "Q4",
  auditStatus: "LAUNCHED",
  status: "SUBMITTED",
  preparedById: "u-prep",
  preparedByName: "Pat Preparer",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-02T10:00:00.000Z",
  scope: "Access control",
  population: "214",
  sampleSize: 25,
  sampleRationale: "Risk based",
  conclusion: "",
  notes: "",
  evidenceReferences: [{ url: "https://e.example.org/a", note: "v3" }],
  revisions: [{ number: 1, submittedByName: "Pat Preparer", submittedAt: "2026-12-02T10:00:00.000Z", scope: "Access control", population: "214", sampleSize: 25, sampleRationale: "Risk based", conclusion: "", notes: "", evidenceReferences: [], decision: null, decidedByName: null, decidedAt: null, decisionReason: null }],
  ...over,
});

describe("WorkpaperPanel (#639)", () => {
  beforeEach(() => refresh.mockClear());
  afterEach(() => vi.unstubAllGlobals());

  it("lets a second Internal Auditor sign off, and return only with a reason", async () => {
    vi.stubGlobal("fetch", mockFetch(200, {}));
    const user = userEvent.setup({ delay: null });
    render(<WorkpaperPanel internalAuditId="a1" auditStatus="LAUNCHED" workpaper={workpaper()} userId="u-other" />);
    expect((screen.getByRole("button", { name: "Return with a reason" }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText(/Reason, if you return it/), "Too small");
    await user.click(screen.getByRole("button", { name: "Return with a reason" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(calls()[0][0]).toBe("/api/workpapers/w1/return");
    expect(JSON.parse(String(calls()[0][1].body))).toEqual({ revision: 1, reason: "Too small" });
    await user.click(screen.getByRole("button", { name: "Sign off" }));
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(calls()[1][0]).toBe("/api/workpapers/w1/sign-off");
    expect(JSON.parse(String(calls()[1][1].body))).toEqual({ revision: 1 });
  });

  it("gives the preparer no sign-off buttons, only a note", () => {
    render(<WorkpaperPanel internalAuditId="a1" auditStatus="LAUNCHED" workpaper={workpaper()} userId="u-prep" />);
    expect(screen.queryByRole("button", { name: "Sign off" })).toBeNull();
    expect(screen.getByText(/you can't sign it off/)).toBeTruthy();
  });

  it("shows the server's refusal", async () => {
    vi.stubGlobal("fetch", mockFetch(409, { error: "This Workpaper is not waiting for sign-off." }));
    const user = userEvent.setup({ delay: null });
    render(<WorkpaperPanel internalAuditId="a1" auditStatus="LAUNCHED" workpaper={workpaper()} userId="u-other" />);
    await user.click(screen.getByRole("button", { name: "Sign off" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not waiting for sign-off/);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("is read-only once signed off or when the audit is closed, but still shows the history", () => {
    render(<WorkpaperPanel internalAuditId="a1" auditStatus="CLOSED" workpaper={workpaper({ status: "RETURNED", auditStatus: "CLOSED" })} userId="u-prep" />);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.getByText(/Revision 1 sent by Pat Preparer/)).toBeTruthy();
  });

  it("keeps the explanation when sending for sign-off fails, without refreshing between the save and the submit", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Describe the scope before sending the Workpaper for sign-off." }), { status: 409 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup({ delay: null });
    render(<WorkpaperPanel internalAuditId="a1" auditStatus="LAUNCHED" workpaper={workpaper({ status: "DRAFT", scope: "", revisions: [] })} userId="u-prep" />);
    await user.click(screen.getByRole("button", { name: "Send for sign-off" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Describe the scope/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("creates the first working copy for an audit with none", async () => {
    vi.stubGlobal("fetch", mockFetch(200, {}));
    const user = userEvent.setup({ delay: null });
    render(<WorkpaperPanel internalAuditId="a1" auditStatus="LAUNCHED" workpaper={null} userId="u-prep" />);
    await user.type(screen.getByLabelText("Scope"), "Logging");
    await user.type(screen.getByLabelText("Evidence link 1"), "https://e.example.org/x");
    await user.click(screen.getByRole("button", { name: "Create the Workpaper" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(calls()[0][0]).toBe("/api/internal-audits/a1/workpaper");
    expect(calls()[0][1].method).toBe("PUT");
    expect(JSON.parse(String(calls()[0][1].body))).toMatchObject({ scope: "Logging", sampleSize: null, evidenceReferences: [{ url: "https://e.example.org/x", note: "" }] });
  });
});
