import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProcessingActivityListItem, ProcessingActivityView } from "@/lib/processing-activities";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: () => {} }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, scroll, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} data-scroll={String(scroll)} {...rest}>
      {children}
    </a>
  ),
}));

import { ActivityPanel } from "../ActivityPanel";
import { ExportPanel } from "../ExportPanel";
import { ProcessingRegister } from "../ProcessingRegister";

const item = (id: string, over: Partial<ProcessingActivityListItem> = {}): ProcessingActivityListItem => ({
  id,
  name: `Activity ${id}`,
  ownerName: "Olive Owner",
  systems: [{ id: "s1", name: "Payroll" }],
  systemCount: 1,
  canEdit: false,
  state: "NEEDS_SCREENING",
  canDecide: false,
  updatedAt: "2026-12-01T10:00:00.000Z",
  ...over,
});
const activities = [
  item("a", { canDecide: true }),
  item("b", { state: "DPIA_IN_PROGRESS" }),
  item("c", { state: "DPIA_DECIDED", systems: [], systemCount: 0 }),
  item("d", { state: "NO_DPIA_NEEDED" }),
  item("e", { state: "NEEDS_SCREENING" }),
];

const view = (over: Partial<ProcessingActivityView> = {}): ProcessingActivityView => ({
  id: "a",
  name: "Activity a",
  purpose: "Pay employees",
  owner: { id: "u1", name: "Olive Owner", deactivated: false },
  categoriesOfPeople: "Employees",
  retention: "7 years",
  recipients: "Payroll bureau",
  systems: [{ id: "s1", name: "Payroll" }],
  hiddenSystemCount: 2,
  informationTypes: [{ id: "t1", name: "Salary data" }],
  vendors: [],
  transfers: [{ id: "x1", country: "United States", safeguard: "STANDARD_CONTRACTUAL_CLAUSES", vendorId: null, vendorName: null, note: null }],
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  canEdit: true,
  decisionCycle: 2,
  state: "NEEDS_SCREENING",
  decisions: [],
  decide: { nextStep: "SCREENING", canDecide: true, blockedReason: null },
  history: [{ id: "h1", kind: "CREATED", detail: "Created", actorName: "Olive Owner", createdAt: "2026-12-01T10:00:00.000Z" }],
  ...over,
});

const props = { activities, selected: null, selectedId: null, groupName: "Privacy Group", isMember: true, handed: false };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

describe("ProcessingRegister (#648)", () => {
  it("puts each activity in the lane of its state, with counts on the stat cards", () => {
    render(<ProcessingRegister {...props} />);
    const lane = (name: string) => screen.getByRole("region", { name });
    expect(within(lane("Needs screening")).getAllByRole("link").map((link) => link.textContent)).toEqual([expect.stringContaining("Activity a"), expect.stringContaining("Activity e")]);
    expect(within(lane("DPIA in progress")).getByRole("link")).toHaveTextContent("Activity b");
    expect(within(lane("DPIA decided")).getByRole("link")).toHaveTextContent("No System you can see");
    expect(within(lane("No DPIA needed")).getByRole("link")).toHaveTextContent("Activity d");
    const stats = screen.getByRole("region", { name: "Filter the register" });
    expect(within(stats).getByRole("button", { name: /Needs screening/ })).toHaveTextContent("2");
    expect(within(stats).getByRole("button", { name: /DPIA decided/ })).toHaveTextContent("1");
    expect(screen.getByText("Waiting on you")).toBeInTheDocument();
    expect(screen.getByTestId("privacy-group-status")).toHaveTextContent("Privacy Review Group: Privacy Group.");
  });

  it("filters the lanes from a stat card and clears the filter on a second click", async () => {
    render(<ProcessingRegister {...props} />);
    const card = screen.getByRole("button", { name: /DPIA in progress/ });
    await userEvent.click(card);
    expect(card).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("region", { name: "Needs screening" })).toBeNull();
    expect(screen.getByRole("region", { name: "DPIA in progress" })).toBeInTheDocument();
    await userEvent.click(card);
    expect(screen.getByRole("region", { name: "Needs screening" })).toBeInTheDocument();
  });

  it("selects an activity through the link and opens it beside the register", () => {
    render(<ProcessingRegister {...props} selected={view()} selectedId="a" />);
    expect(screen.getByRole("link", { name: /Activity a/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: /Activity a/ })).toHaveAttribute("href", "/systems/processing-activities?selected=a");
    expect(screen.getByTestId("activity-panel")).toHaveTextContent("Pay employees");
    expect(screen.getByRole("heading", { name: "Record the screening" })).toBeInTheDocument();
  });

  it("says when nothing is picked, and when the group is not chosen", () => {
    render(<ProcessingRegister {...props} groupName={null} isMember={false} />);
    expect(screen.getByText("Pick an activity from the register.")).toBeInTheDocument();
    expect(screen.getByTestId("privacy-group-status")).toHaveTextContent("No Privacy Review Group is chosen yet");
  });

  it("says so when the reader can see no activity, and when a save handed one over", () => {
    render(<ProcessingRegister {...props} activities={[]} handed />);
    expect(screen.getByText("There are no Processing Activities you can see.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("no longer in your list");
  });

  it("opens the Export tab", async () => {
    render(<ProcessingRegister {...props} />);
    await userEvent.click(screen.getByRole("tab", { name: "Export" }));
    expect(screen.getByRole("button", { name: "Download the register as CSV" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Needs screening" })).toBeNull();
  });
});

describe("ActivityPanel (#648)", () => {
  it("shows the decision form to who may decide, and the reason to who may not", () => {
    const { rerender } = render(<ActivityPanel activity={view()} />);
    expect(screen.getByRole("button", { name: "Record decision" })).toBeInTheDocument();
    rerender(<ActivityPanel activity={view({ decide: { nextStep: "SCREENING", canDecide: false, blockedReason: "You own a System linked to this activity, so you can't decide it" } })} />);
    expect(screen.queryByRole("button", { name: "Record decision" })).toBeNull();
    expect(screen.getByText(/You own a System linked to this activity/)).toBeInTheDocument();
  });

  it("lays out the screening and DPIA records of the current cycle, and keeps earlier cycles apart", () => {
    const decision = (id: string, over: object) => ({ id, cycle: 2, step: "SCREENING" as const, outcome: "DPIA_REQUIRED" as const, reason: "Profiling", assessmentUrl: null, deciderName: "Pia Privacy", decidedAt: "2026-12-10T09:00:00.000Z", current: true, ...over });
    render(
      <ActivityPanel
        activity={view({
          state: "DPIA_DECIDED",
          decide: { nextStep: null, canDecide: false, blockedReason: null },
          decisions: [
            decision("d3", { step: "DPIA", outcome: "APPROVED", reason: "Keep it encrypted", assessmentUrl: "https://docs.example.org/dpia", decidedAt: "2026-12-12T09:00:00.000Z" }),
            decision("d2", {}),
            decision("d1", { cycle: 1, current: false, outcome: "DPIA_NOT_REQUIRED", reason: "Small then" }),
          ],
        })}
      />,
    );
    expect(within(screen.getByRole("region", { name: "Screening" })).getByText("DPIA required")).toBeInTheDocument();
    const dpia = screen.getByRole("region", { name: "DPIA" });
    expect(within(dpia).getByText("Keep it encrypted")).toBeInTheDocument();
    expect(within(dpia).getByRole("link", { name: "Assessment document" })).toHaveAttribute("href", "https://docs.example.org/dpia");
    expect(within(dpia).getByText(/12 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing is open/)).toBeInTheDocument();
    expect(screen.getByText("Earlier cycles (1)")).toBeInTheDocument();
    expect(screen.getByText("2 more you can't see")).toBeInTheDocument();
  });

  it("links the assessment of a DPIA decision from an earlier cycle", () => {
    const earlier = { id: "d1", cycle: 1, step: "DPIA" as const, outcome: "APPROVED" as const, reason: "Fine then", assessmentUrl: "https://docs.example.org/old-dpia", deciderName: "Pia Privacy", decidedAt: "2026-11-01T09:00:00.000Z", current: false };
    render(<ActivityPanel activity={view({ decisions: [earlier] })} />);
    const details = screen.getByText("Earlier cycles (1)").closest("details")!;
    const link = within(details).getByRole("link", { name: "Assessment document" });
    expect(link).toHaveAttribute("href", "https://docs.example.org/old-dpia");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("leaves out the DPIA record when no DPIA is needed, and the history for a reader who can't edit", () => {
    render(<ActivityPanel activity={view({ state: "NO_DPIA_NEEDED", canEdit: false, history: null, decide: { nextStep: null, canDecide: false, blockedReason: null } })} />);
    expect(screen.queryByRole("region", { name: "DPIA" })).toBeNull();
    expect(screen.queryByText(/^History/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  });
});

describe("ExportPanel (#648)", () => {
  it("downloads the file the route sends, with its filename", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue(new Response("a,b", { headers: { "Content-Disposition": 'attachment; filename="processing-register-2026-12-20.csv"' } }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ExportPanel />);
    await userEvent.click(screen.getByRole("button", { name: "Download the register as CSV" }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/processing-activities/export");
    expect(URL.createObjectURL).toHaveBeenCalled();
    click.mockRestore();
  });

  it("shows a failure and offers another try", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    render(<ExportPanel />);
    await userEvent.click(screen.getByRole("button", { name: "Download the register as CSV" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be exported");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
