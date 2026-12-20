import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ActivityChoices, ProcessingActivityView, SystemActivityItem } from "@/lib/processing-activities";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, scroll, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} data-scroll={String(scroll)} {...rest}>
      {children}
    </a>
  ),
}));

import { SystemProcessing } from "../SystemProcessing";
import { SystemProcessingReference } from "../SystemProcessingReference";
import { SystemDocumentation } from "../SystemDocumentation";

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const activity = (id: string, over: Partial<SystemActivityItem> = {}): SystemActivityItem => ({
  id,
  name: `Activity ${id}`,
  ownerName: "Olive Owner",
  purpose: "p",
  retention: "r",
  state: "NEEDS_SCREENING",
  latestDecision: null,
  canDecide: false,
  ...over,
});
const decided = activity("b", { state: "DPIA_DECIDED", latestDecision: { step: "DPIA", outcome: "APPROVED_WITH_CONDITIONS", decidedAt: "2026-12-12T09:00:00.000Z" } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SystemProcessingReference, the part of System Documentation (#648)", () => {
  it("lists each activity with its state and the latest decision, linking to the activity", async () => {
    const fetchMock = vi.fn(() => json({ activities: [activity("a"), decided] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SystemProcessingReference systemId="s1" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading processing activities");
    const list = await screen.findByRole("list", { name: "Processing activities" });
    expect(fetchMock).toHaveBeenCalledWith("/api/systems/s1/processing-activities");
    const rows = within(list).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Activity a");
    expect(rows[0]).toHaveTextContent("Needs screening");
    expect(rows[0]).toHaveTextContent("Nothing decided yet");
    expect(rows[1]).toHaveTextContent("DPIA decided");
    expect(rows[1]).toHaveTextContent("DPIA decision: Approved with conditions, 12 Dec 2026");
    expect(within(rows[1]).getByRole("link", { name: "Activity b" })).toHaveAttribute("href", "/systems/processing-activities/b");
    expect(screen.getByRole("link", { name: "Personal data on this System" })).toHaveAttribute("href", "/systems/s1/processing");
  });

  it("says so when no activity is linked, and shows a failure with a retry", async () => {
    const fetchMock = vi.fn().mockReturnValueOnce(json({ error: "x" }, 500)).mockReturnValue(json({ activities: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<SystemProcessingReference systemId="s1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the processing activities");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No Processing Activity you can read is linked to this System.")).toBeInTheDocument();
  });

  it("is shown inside System Documentation", async () => {
    vi.stubGlobal("fetch", vi.fn((input: string) => (String(input).includes("processing-activities") ? json({ activities: [decided] }) : json({ documents: [], canEdit: false }))));
    render(<SystemDocumentation systemId="s1" />);
    expect(await screen.findByRole("heading", { name: "Processing activities" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Activity b" })).toBeInTheDocument();
  });
});

describe("SystemProcessing, the System view (#648)", () => {
  const choices: ActivityChoices = { systems: [{ id: "s1", name: "Payroll" }, { id: "s2", name: "HR" }], informationTypes: [], vendors: [], users: [{ id: "u1", name: "Olive Owner" }] };
  const base = { system: { id: "s1", name: "Payroll", ownerName: "Sven Owner" }, choices, currentUserId: "u1" };
  const selected = { id: "b", name: "Activity b", purpose: "Pay people", owner: { id: "u1", name: "Olive Owner", deactivated: false }, categoriesOfPeople: "c", retention: "r", recipients: "", systems: [], hiddenSystemCount: 0, informationTypes: [], vendors: [], transfers: [], createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z", canEdit: false, decisionCycle: 1, state: "DPIA_DECIDED", decisions: [], decide: { nextStep: null, canDecide: false, blockedReason: null }, history: null } as ProcessingActivityView;

  it("lists the System's activities with their state and latest decision, and opens the selected one beside them", () => {
    render(<SystemProcessing {...base} activities={[activity("a", { canDecide: true }), decided]} selected={selected} />);
    expect(screen.getByRole("heading", { name: "Personal data on Payroll" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Activity b/ });
    expect(link).toHaveAttribute("href", "/systems/s1/processing?selected=b");
    expect(link).toHaveAttribute("aria-current", "true");
    expect(link).toHaveTextContent("DPIA decision: Approved with conditions, 12 Dec 2026");
    expect(screen.getByText("Waiting on you")).toBeInTheDocument();
    expect(screen.getByText("2 in all, 1 open")).toBeInTheDocument();
    expect(screen.getByTestId("activity-panel")).toHaveTextContent("Pay people");
  });

  it("says so when the System has no readable activity, and prompts to open one", () => {
    render(<SystemProcessing {...base} activities={[]} selected={null} />);
    expect(screen.getByText("No Processing Activity you can read is linked to this System.")).toBeInTheDocument();
    expect(screen.getByText("Open an activity to see its record and decisions.")).toBeInTheDocument();
  });

  it("declares a new activity with this System already linked", async () => {
    const fetchMock = vi.fn(() => json({ activity: { id: "n" } }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<SystemProcessing {...base} activities={[]} selected={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Declare an activity" }));
    expect(screen.getByLabelText("Payroll")).toBeChecked();
    expect(screen.getByLabelText("HR")).not.toBeChecked();
    await userEvent.type(screen.getByLabelText("Name"), "Payroll run");
    await userEvent.type(screen.getByLabelText("Purpose"), "Pay");
    await userEvent.type(screen.getByLabelText("Categories of people"), "Employees");
    await userEvent.type(screen.getByLabelText("Retention"), "7 years");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/processing-activities");
    expect(JSON.parse(String(init.body)).systemIds).toEqual(["s1"]);
  });
});
