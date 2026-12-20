import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PlanDetail } from "@/lib/audit-plan-rules";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import { AuditPlanEditor } from "../AuditPlanEditor";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const choices = { systems: [], boundaries: [], organizationControls: [], controls: [], audits: [] };
const parts = { criticality: 5, openNonconformities: 1, lastAuditedOn: null, monthsSinceAudit: null, criticalityPoints: 40, nonconformityPoints: 6, monthPoints: 30, score: 76 };
const plan = (status: PlanDetail["status"], extra: Partial<PlanDetail> = {}): PlanDetail => ({
  id: "p1", year: 2027, revision: 1, status, capacity: 1, entryCount: 1, submittedAt: null, approvedAt: null, returnReason: null,
  createdByName: null, submittedByName: null, approvedByName: null, returnedByName: null, returnedAt: null, scoredAt: null,
  revisions: [{ id: "p1", revision: 1, status }],
  entries: [{ id: "e1", kind: "SYSTEM", subjectId: "s1", name: "Payroll", rank: 1, scoreRank: 1, inPlan: true, parts, override: null, overrideHistory: [], internalAudit: null }],
  ...extra,
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AuditPlanEditor (#638)", () => {
  it("shows the score written out from its parts", () => {
    render(<AuditPlanEditor plan={plan("DRAFT")} role="INTERNAL_AUDITOR" choices={choices} />);
    expect(screen.getByText("Payroll")).toBeTruthy();
    expect(screen.getByText(/criticality 5 × 8 = 40/)).toBeTruthy();
  });

  it("gives an Admin the decision only on a submitted plan, and asks before approving", async () => {
    fetchMock.mockResolvedValue(json({ plan: {} }));
    const { rerender } = render(<AuditPlanEditor plan={plan("APPROVED")} role="ADMIN" choices={choices} />);
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    rerender(<AuditPlanEditor plan={plan("SUBMITTED")} role="ADMIN" choices={choices} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Yes, approve" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/audit-plans/p1/approve");
  });

  it("won't send a plan back without a reason, and shows the server's refusal", async () => {
    fetchMock.mockResolvedValue(json({ error: "This Audit Plan is not awaiting approval." }, 409));
    render(<AuditPlanEditor plan={plan("SUBMITTED")} role="ADMIN" choices={choices} />);
    const send = screen.getByRole("button", { name: "Send back" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText("Reason for sending the plan back"), "Too few audits");
    await userEvent.click(send);
    await screen.findByText("This Audit Plan is not awaiting approval.");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ reason: "Too few audits" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("gives an Internal Auditor the editing only on a draft or returned plan", () => {
    const { rerender } = render(<AuditPlanEditor plan={plan("DRAFT")} role="INTERNAL_AUDITOR" choices={choices} />);
    expect(screen.getByRole("button", { name: "Submit for approval" })).toBeTruthy();
    rerender(<AuditPlanEditor plan={plan("APPROVED")} role="INTERNAL_AUDITOR" choices={choices} />);
    expect(screen.queryByRole("button", { name: "Submit for approval" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove from the plan" })).toBeNull();
    expect(screen.getByRole("button", { name: "Make a new revision" })).toBeTruthy();
  });
});
