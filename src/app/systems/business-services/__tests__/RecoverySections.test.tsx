import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: () => {} }) }));

import { PlanSection } from "../PlanSection";
import { ExercisesSection } from "../ExercisesSection";
import type { ExerciseView, PlanVersionView, RecoveryView } from "@/lib/business-service-recovery";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

const version = (patch: Partial<PlanVersionView> = {}): PlanVersionView => ({
  id: "pv1", number: 1, link: "https://docs.example.org/plan", summary: "Restore from backup", status: "DRAFT", current: false, superseded: false,
  createdByName: "Ada", createdAt: "2026-12-01T10:00:00.000Z", approvedByName: null, approvedAt: null, canEdit: true, canApprove: false, ...patch,
});
const exercise = (patch: Partial<ExerciseView> = {}): ExerciseView => ({
  id: "ex1", date: "2026-12-10", scenario: "Fail over to the standby", result: "FAILED", findings: "No certificate", status: "SUBMITTED", planVersionNumber: 1,
  recordedByName: "Ada", createdAt: "2026-12-10T10:00:00.000Z", decidedByName: null, decidedAt: null, decisionNote: null, dependencies: [], hiddenDependencyCount: 0,
  followUpRisk: null, canSignOffOrReturn: true, canResubmit: false, ...patch,
});

const recovery = (patch: Partial<RecoveryView> = {}): RecoveryView => ({
  serviceId: "bs1", serviceName: "Payroll", planVersions: [], currentPlanNumber: null, exercises: [], canEditPlan: false, canRecord: false, hasPrimary: true, formDependencies: [], ...patch,
});

describe("PlanSection (#651, #652)", () => {
  it("shows the versions and sends a new draft", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ version: {} }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<PlanSection recovery={recovery({ planVersions: [version({ status: "APPROVED", current: true })], currentPlanNumber: 1, canEditPlan: true })} />);
    expect(screen.getByText("Current")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Plan link"), "https://docs.example.org/new");
    await userEvent.type(screen.getByLabelText("Plan summary"), "Second");
    await userEvent.click(screen.getByRole("button", { name: "Add as a draft version" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/business-services/bs1/plan-versions");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ link: "https://docs.example.org/new", summary: "Second" });
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("offers Approve only when allowed and shows a refusal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Already approved" }, 409)));
    const { rerender } = render(<PlanSection recovery={recovery({ planVersions: [version()] })} />);
    expect(screen.queryByRole("button", { name: /Approve/ })).toBeNull();
    expect(screen.queryByLabelText("Plan link")).toBeNull();
    rerender(<PlanSection recovery={recovery({ planVersions: [version({ canApprove: true })] })} />);
    await userEvent.click(screen.getByRole("button", { name: "Approve version 1" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Already approved");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("ExercisesSection (#651, #652)", () => {
  it("signs off through the decision route and refreshes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ exercise: {} }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ExercisesSection ownerName="Ada" recovery={recovery({ exercises: [exercise()] })} />);
    await userEvent.click(screen.getByRole("button", { name: "Sign off" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/business-services/bs1/exercises/ex1/decision");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).decision).toBe("SIGN_OFF");
  });

  it("needs a note to return, and hides the controls from someone who can't decide", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ exercise: {} }));
    vi.stubGlobal("fetch", fetchMock);
    const { rerender } = render(<ExercisesSection ownerName="Ada" recovery={recovery({ exercises: [exercise()] })} />);
    expect(screen.getByRole("button", { name: "Return with a reason" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Note (required to return)"), "Add detail");
    await userEvent.click(screen.getByRole("button", { name: "Return with a reason" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ decision: "RETURN", note: "Add detail" });
    rerender(<ExercisesSection ownerName="Ada" recovery={recovery({ exercises: [exercise({ canSignOffOrReturn: false })] })} />);
    expect(screen.queryByRole("button", { name: "Sign off" })).toBeNull();
  });

  it("shows the follow-up Risk and the empty state", () => {
    const { rerender } = render(<ExercisesSection ownerName="Ada" recovery={recovery({ exercises: [] })} />);
    expect(screen.getByText(/Never exercised/)).toBeInTheDocument();
    rerender(<ExercisesSection ownerName="Ada" recovery={recovery({ exercises: [exercise({ status: "SIGNED_OFF", canSignOffOrReturn: false, followUpRisk: { id: "r1", title: "Failed recovery exercise: Payroll", status: "OPEN", severity: "MEDIUM", systemId: "s1", systemName: "Payroll" } })] })} />);
    expect(screen.getByText(/Failed recovery exercise: Payroll/)).toBeInTheDocument();
  });
});
