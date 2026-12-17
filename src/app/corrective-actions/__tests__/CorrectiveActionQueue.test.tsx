import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CorrectiveActionQueue as Queue, CorrectiveActionQueueItem } from "@/lib/corrective-action-queue";
import { DecisionForm } from "../[id]/DecisionForm";
import { CorrectiveActionQueue } from "../CorrectiveActionQueue";

// A plain anchor: the real Link prefetches and updates state outside act().
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => {
    const { scroll, ...anchor } = rest as typeof rest & { scroll?: boolean };
    return (
      <a href={href} data-scroll={String(scroll)} {...anchor}>
        {children}
      </a>
    );
  },
}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh, back: vi.fn() }) }));
// The page's Ctrl+K registration, captured so the test can read what the header's palette would list.
const registration = vi.hoisted(() => ({ current: null as null | { items: { group: string; label: string; meta: string; href: string }[] } }));
vi.mock("@/components/PaletteProvider", () => ({
  usePagePalette: (value: NonNullable<typeof registration.current>) => {
    registration.current = value;
  },
}));

function item(id: string, lane: CorrectiveActionQueueItem["lane"], over: Partial<CorrectiveActionQueueItem> = {}): CorrectiveActionQueueItem {
  return {
    id,
    lane,
    status: lane === "TO_VERIFY" ? "SUBMITTED" : lane === "VERIFIED" ? "VERIFIED" : "OPEN",
    reason: null,
    control: { code: `CTL-${id}`, title: `Title ${id}` },
    target: { kind: "system", name: `System ${id}` },
    auditTitle: "Q4 audit",
    assigneeName: "Ada",
    needsReassignment: false,
    dueDate: "2027-01-15",
    overdue: false,
    ...over,
  };
}

const ITEMS: CorrectiveActionQueueItem[] = [
  item("v1", "TO_VERIFY"),
  item("t1", "NEEDS_TEAM", { reason: "UNASSIGNED", assigneeName: null }),
  item("t2", "NEEDS_TEAM", { reason: "NEEDS_REASSIGNMENT" }),
  item("t3", "NEEDS_TEAM", { reason: "NO_DUE_DATE", dueDate: null }),
  item("a1", "WITH_ASSIGNEE", { overdue: true, dueDate: "2026-12-01" }),
  item("a2", "WITH_ASSIGNEE", { target: { kind: "organization" } }),
  item("p1", "PAUSED"),
  item("d1", "VERIFIED"),
  item("d2", "VERIFIED"),
];
const QUEUE: Queue = { scope: "all", items: ITEMS };

const lane = (title: string) => screen.getByRole("region", { name: title });
const stat = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) });
const LANE_TITLES = ["To verify", "Needs the audit team", "With the assignee", "Paused", "Verified"];

describe("CorrectiveActionQueue (#595)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    registration.current = null;
    refresh.mockClear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("lays the actions out in the five lanes with their counts, and the ring of verified out of all", () => {
    render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    for (const title of LANE_TITLES) expect(lane(title)).toBeInTheDocument();
    expect(within(lane("To verify")).getAllByRole("link")).toHaveLength(1);
    expect(within(lane("Needs the audit team")).getAllByRole("link")).toHaveLength(3);
    expect(within(lane("With the assignee")).getAllByRole("link")).toHaveLength(2);
    expect(within(lane("Paused")).getAllByRole("link")).toHaveLength(1);
    expect(within(lane("Verified")).getAllByRole("link")).toHaveLength(2);
    expect(screen.getByRole("img", { name: "2 of 9 Corrective Actions verified, 1 to verify, 3 need the audit team" })).toBeInTheDocument();
    expect(screen.getByText("All actions, the audit team first")).toBeInTheDocument();
    // The four stat cards carry the counts of the first four lanes.
    expect(within(stat("To verify")).getByText("1")).toBeInTheDocument();
    expect(within(stat("Needs the audit team")).getByText("3")).toBeInTheDocument();
    expect(within(stat("With the assignee")).getByText("2")).toBeInTheDocument();
    expect(within(stat("Paused")).getByText("1")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(4);
  });

  it("flags what the audit team has to fix, the overdue date and the scope of each row", () => {
    render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    const team = within(lane("Needs the audit team"));
    expect(team.getByText("Unassigned")).toBeInTheDocument();
    expect(team.getByText("Needs reassignment")).toBeInTheDocument();
    expect(team.getByText("No due date")).toBeInTheDocument();
    expect(within(lane("With the assignee")).getByText("Overdue · due 2026-12-01")).toBeInTheDocument();
    expect(within(lane("With the assignee")).getByText("Organization")).toBeInTheDocument();
    expect(within(lane("Paused")).getByText("Paused", { selector: "span" })).toBeInTheDocument();
    expect(within(lane("To verify")).getByText("Awaiting verification")).toBeInTheDocument();
  });

  it("filters to one lane when its stat card is clicked and clears when it is clicked again", async () => {
    const user = userEvent.setup();
    render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    await user.click(stat("Needs the audit team"));
    expect(stat("Needs the audit team")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "Needs the audit team" })).toBeInTheDocument();
    for (const title of LANE_TITLES.filter((t) => t !== "Needs the audit team")) expect(screen.queryByRole("region", { name: title })).not.toBeInTheDocument();
    expect(screen.getByText("Filtered: Needs the audit team")).toBeInTheDocument();
    // Another card switches the filter; the same card clears it.
    await user.click(stat("Paused"));
    expect(stat("Needs the audit team")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    await user.click(stat("Paused"));
    expect(stat("Paused")).toHaveAttribute("aria-pressed", "false");
    for (const title of LANE_TITLES) expect(lane(title)).toBeInTheDocument();
    // The filter never calls the server: the queue is the page's data.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the audit title only when the item carries one, with no dangling separator otherwise", () => {
    render(<CorrectiveActionQueue queue={{ scope: "readable", items: [item("a1", "WITH_ASSIGNEE", { auditTitle: null })] }} selectedId={null} detail={null} />);
    expect(screen.queryByText(/Q4 audit/)).not.toBeInTheDocument();
    expect(screen.getByText("Assignee Ada")).toBeInTheDocument();
    cleanup();
    render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    expect(screen.getAllByText(/Assignee Ada · Q4 audit/).length).toBeGreaterThan(0);
  });

  it("says Nothing here in an empty lane", () => {
    render(<CorrectiveActionQueue queue={{ scope: "all", items: [item("v1", "TO_VERIFY")] }} selectedId={null} detail={null} />);
    expect(within(lane("Paused")).getByText("Nothing here.")).toBeInTheDocument();
  });

  it("links each row to the page with its id in the URL, marks the selected one, and shows the panel the server rendered", () => {
    const { rerender } = render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    expect(screen.getByText("Pick an action from the queue.")).toBeInTheDocument();
    const rowOf = (code: string) => screen.getByRole("link", { name: new RegExp(code) });
    expect(rowOf("CTL-a1")).toHaveAttribute("href", "/corrective-actions?action=a1");
    expect(screen.queryByRole("link", { current: true })).not.toBeInTheDocument();
    rerender(<CorrectiveActionQueue queue={QUEUE} selectedId="a1" detail={<p>The panel of a1</p>} />);
    expect(rowOf("CTL-a1")).toHaveAttribute("aria-current", "true");
    expect(rowOf("CTL-a2")).not.toHaveAttribute("aria-current");
    expect(screen.getByText("The panel of a1")).toBeInTheDocument();
    expect(screen.queryByText("Pick an action from the queue.")).not.toBeInTheDocument();
  });

  it("keeps the filter when another action is selected", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    await user.click(stat("With the assignee"));
    rerender(<CorrectiveActionQueue queue={QUEUE} selectedId="a2" detail={<p>Panel</p>} />);
    expect(stat("With the assignee")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("updates the queue when an action is decided in the panel: the form posts, then refreshes the page", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) });
    render(<CorrectiveActionQueue queue={QUEUE} selectedId="v1" detail={<DecisionForm actionId="v1" revisionId="r1" revisionNumber={1} assigneeName="Ada" />} />);
    await user.click(screen.getByRole("button", { name: "Verify revision 1" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/api/corrective-actions/v1/revisions/r1/decision", expect.objectContaining({ method: "POST" }));
  });

  it("remounts the panel's forms when another action is selected, so a draft never reaches the next action", async () => {
    const user = userEvent.setup();
    // The page keys the panel by the action id, as here.
    const panel = (id: string) => <DecisionForm key={id} actionId={id} revisionId={`r-${id}`} revisionNumber={1} assigneeName="Ada" />;
    const { rerender } = render(<CorrectiveActionQueue queue={QUEUE} selectedId="v1" detail={panel("v1")} />);
    const reason = () => screen.getByRole("textbox") as HTMLTextAreaElement;
    await user.type(reason(), "Draft for the first action");
    expect(reason().value).toBe("Draft for the first action");
    rerender(<CorrectiveActionQueue queue={QUEUE} selectedId="a1" detail={panel("a1")} />);
    expect(reason().value).toBe("");
  });

  it("registers the actions for the Ctrl+K palette, each opening its row", () => {
    render(<CorrectiveActionQueue queue={QUEUE} selectedId={null} detail={null} />);
    const items = registration.current?.items ?? [];
    expect(items).toHaveLength(ITEMS.length);
    expect(items[0]).toMatchObject({ group: "Corrective actions", label: "CTL-v1 on System v1", meta: "To verify", href: "/corrective-actions?action=v1" });
    expect(items.find((entry) => entry.label === "CTL-a2 on Organization")?.href).toBe("/corrective-actions?action=a2");
  });

  it("shows another user only their scope's sub-title, and an empty state when they can read none", () => {
    const { rerender } = render(<CorrectiveActionQueue queue={{ scope: "readable", items: [item("a1", "WITH_ASSIGNEE")] }} selectedId={null} detail={null} />);
    expect(screen.getByText("Only actions on targets you can open")).toBeInTheDocument();
    expect(screen.queryByText("All actions, the audit team first")).not.toBeInTheDocument();
    rerender(<CorrectiveActionQueue queue={{ scope: "readable", items: [] }} selectedId={null} detail={null} />);
    expect(screen.getByRole("heading", { name: "No Corrective Actions on targets you can open" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Filter the queue" })).not.toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    rerender(<CorrectiveActionQueue queue={{ scope: "all", items: [] }} selectedId={null} detail={null} />);
    expect(screen.getByRole("heading", { name: "There are no Corrective Actions yet" })).toBeInTheDocument();
  });
});
