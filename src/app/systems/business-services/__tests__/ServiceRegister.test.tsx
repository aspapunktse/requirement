import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/link", () => ({
  default: ({ href, children, scroll, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean } & Record<string, unknown>) => (
    <a href={href} data-scroll={String(scroll)} {...rest}>
      {children}
    </a>
  ),
}));

import { ServiceRegister } from "../ServiceRegister";
import { SystemRecoveryRoles } from "../SystemRecoveryRoles";
import type { BusinessServiceView } from "@/lib/business-services";
import type { RecoveryView } from "@/lib/business-service-recovery";
import type { RegisterItem, RegisterTask } from "@/lib/business-service-register";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.refresh.mockClear();
  router.push.mockClear();
});

const item = (patch: Partial<RegisterItem> = {}): RegisterItem => ({
  id: "bs1", name: "Payroll", ownerName: "Ada", tier: "CRITICAL", recoveryTimeHours: 8, recoveryPointMinutes: 60, systemCount: 2, hiddenSystemCount: 0, vendorCount: 1,
  primarySystemName: "Ledger", hasPrimary: true, canEdit: true, updatedAt: "2026-12-01T10:00:00.000Z", state: "NEVER", lastExercise: null, lastSignedOff: null, nextDue: null,
  currentPlanNumber: null, hasDraftPlan: false, openFollowUpRisks: 0, exerciseCount: 0, ...patch,
});
const service = (patch: Partial<BusinessServiceView> = {}): BusinessServiceView => ({
  id: "bs1", name: "Payroll", summary: "Pays salaries", owner: { id: "u1", name: "Ada", deactivated: false }, recoveryTimeHours: 8, recoveryPointMinutes: 60, tier: "CRITICAL", maxOutageHours: 24,
  impact: { financial: "HIGH", legal: "LOW", safety: "LOW", reputation: "MODERATE", note: "Breach after a day", assessedAt: "2026-11-01T10:00:00.000Z", assessedByName: "Ada" },
  systems: [{ systemId: "s1", name: "Ledger", primary: true, role: "PRIMARY", recoveryTimeHours: 8, recoveryPointMinutes: 60 }, { systemId: "s2", name: "Backup", primary: false, role: "STANDBY", recoveryTimeHours: 12, recoveryPointMinutes: 60 }],
  hiddenSystemCount: 1, vendors: [], primarySystem: { id: "s1", name: "Ledger" }, hasPrimary: true, createdAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-11-01T10:00:00.000Z", canEdit: true, history: null, ...patch,
});
const recovery = (patch: Partial<RecoveryView> = {}): RecoveryView => ({
  serviceId: "bs1", serviceName: "Payroll", planVersions: [], currentPlanNumber: null, exercises: [], canEditPlan: true, canRecord: true, hasPrimary: true, formDependencies: [], ...patch,
});
const props = (patch: Partial<React.ComponentProps<typeof ServiceRegister>> = {}): React.ComponentProps<typeof ServiceRegister> => ({
  items: [item(), item({ id: "bs2", name: "Billing", state: "TESTED", currentPlanNumber: 2, lastSignedOff: { date: "2026-10-01", result: "PASSED" } }), item({ id: "bs3", name: "Intranet", state: "FAILED" })],
  tasks: [], systemRows: [], systems: [{ id: "s1", name: "Ledger" }], selected: null, recovery: null, initialSection: "service", handed: false, ...patch,
});

describe("ServiceRegister (#652)", () => {
  it("counts each stat card and filters the table by it, then clears", async () => {
    render(<ServiceRegister {...props()} />);
    const stats = within(screen.getByRole("region", { name: "Filter the register" }));
    expect(stats.getByRole("button", { name: /Never tested/ })).toHaveTextContent("1");
    expect(stats.getByRole("button", { name: /Overdue or failed/ })).toHaveTextContent("1");
    expect(stats.getByRole("button", { name: /^Tested/ })).toHaveTextContent("1");
    await userEvent.click(stats.getByRole("button", { name: /Overdue or failed/ }));
    expect(screen.getByRole("link", { name: "Intranet" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Payroll" })).toBeNull();
    await userEvent.click(stats.getByRole("button", { name: /Overdue or failed/ }));
    expect(screen.getByRole("link", { name: "Payroll" })).toBeInTheDocument();
  });

  it("links each row to ?selected= without scrolling, and shows an empty state", () => {
    const { rerender } = render(<ServiceRegister {...props()} />);
    const link = screen.getByRole("link", { name: "Billing" });
    expect(link).toHaveAttribute("href", "/systems/business-services?selected=bs2");
    expect(link).toHaveAttribute("data-scroll", "false");
    rerender(<ServiceRegister {...props({ items: [] })} />);
    expect(screen.getByText("There are no Business Services you can see.")).toBeInTheDocument();
  });

  it("shows the selected service beside the table and switches between Service, Plan and Exercises", async () => {
    render(<ServiceRegister {...props({ selected: service(), recovery: recovery() })} />);
    const panel = within(screen.getByRole("complementary", { name: "Selected Business Service" }));
    expect(panel.getByText("Pays salaries")).toBeInTheDocument();
    expect(panel.getByText(/1 more System you can't see/)).toBeInTheDocument();
    expect(panel.getByText(/Backup: recovery time 12 h is over 8 h/)).toBeInTheDocument();
    await userEvent.click(panel.getByRole("button", { name: "Plan" }));
    expect(panel.getByText("No recovery plan yet.")).toBeInTheDocument();
    await userEvent.click(panel.getByRole("button", { name: "Exercises" }));
    expect(panel.getByText(/Never exercised/)).toBeInTheDocument();
  });

  it("opens a task on its service and section through the URL", async () => {
    const task: RegisterTask = { id: "t1", kind: "SIGN_OFF", serviceId: "bs1", serviceName: "Payroll", title: "Sign off the exercise of Payroll", detail: "waiting", section: "exercises", urgent: true };
    render(<ServiceRegister {...props({ tasks: [task] })} />);
    await userEvent.click(screen.getByRole("tab", { name: /My tasks/ }));
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(router.push).toHaveBeenCalledWith("/systems/business-services?selected=bs1&section=exercises");
  });

  it("says when nothing waits on the user", async () => {
    render(<ServiceRegister {...props()} />);
    await userEvent.click(screen.getByRole("tab", { name: /My tasks/ }));
    expect(screen.getByText("Nothing waiting on you.")).toBeInTheDocument();
  });

  it("shows the From the System tab: a picker, the services of the picked System and the map", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ services: [{ serviceId: "bs1", name: "Payroll", ownerName: "Ada", tier: "CRITICAL", role: "PRIMARY", recoveryTimeHours: 8, recoveryPointMinutes: 60, serviceRecoveryTimeHours: 8, serviceRecoveryPointMinutes: 60, lastSignedOff: null }] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ServiceRegister {...props({ systemRows: [{ system: { id: "s1", name: "Ledger" }, services: [{ id: "bs1", name: "Payroll", role: "PRIMARY" }] }] })} />);
    await userEvent.click(screen.getByRole("tab", { name: "From the System" }));
    expect(screen.getByText("Where each System is needed")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("System"), "s1");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/systems/s1/business-services"));
    expect(await screen.findByText("Never signed off")).toBeInTheDocument();
  });

  it("tells the user a handed-over service left their list", () => {
    render(<ServiceRegister {...props({ handed: true })} />);
    expect(screen.getByRole("status")).toHaveTextContent("no longer its owner");
  });
});

describe("the exercise sign-off flow in the panel (#652)", () => {
  const submitted = {
    id: "ex1", date: "2026-12-10", scenario: "Fail over", result: "PASSED" as const, findings: null, status: "SUBMITTED" as const, planVersionNumber: 1, recordedByName: "Ada", createdAt: "2026-12-10T10:00:00.000Z",
    decidedByName: null, decidedAt: null, decisionNote: null, dependencies: [], hiddenDependencyCount: 0, followUpRisk: null, canSignOffOrReturn: true, canResubmit: false,
  };

  it("signs off from the Exercises section and refreshes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ exercise: {} }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ServiceRegister {...props({ selected: service(), recovery: recovery({ exercises: [submitted] }), initialSection: "exercises" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Sign off" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/business-services/bs1/exercises/ex1/decision");
  });

  it("explains why the viewer can't sign off, with no button", () => {
    render(<ServiceRegister {...props({ selected: service(), recovery: recovery({ exercises: [{ ...submitted, canSignOffOrReturn: false }] }), initialSection: "exercises" })} />);
    expect(screen.queryByRole("button", { name: "Sign off" })).toBeNull();
    expect(screen.getByText(/Waiting for sign-off/)).toBeInTheDocument();
  });
});

describe("SystemRecoveryRoles (#652)", () => {
  it("shows the role, targets and last signed-off result of each service", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ services: [{ serviceId: "bs1", name: "Payroll", ownerName: "Ada", tier: "CRITICAL", role: "STANDBY", recoveryTimeHours: 2, recoveryPointMinutes: 5, serviceRecoveryTimeHours: 8, serviceRecoveryPointMinutes: 60, lastSignedOff: { date: "2026-10-01", result: "FAILED" } }] })));
    render(<SystemRecoveryRoles systemId="s1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    const link = await screen.findByRole("link", { name: "Payroll" });
    expect(link).toHaveAttribute("href", "/systems/business-services/bs1");
    expect(screen.getByText("Standby")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("1 Oct 2026")).toBeInTheDocument();
  });

  it("shows an empty line, and an error with Try again that loads again", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ error: "x" }, 500)).mockResolvedValue(json({ services: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SystemRecoveryRoles systemId="s1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No Business Service you can read depends on this System.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
