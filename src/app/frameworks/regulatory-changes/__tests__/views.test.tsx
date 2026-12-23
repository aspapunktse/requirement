// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameworkViewData } from "@/lib/regulatory-change-register";
import type { RegulatoryChangeListItem, RegulatoryChangeView } from "@/lib/regulatory-changes";
import { ChangeDetail } from "../ChangeDetail";
import { ChangeDetailPanel } from "../ChangeDetailPanel";
import { FrameworkView } from "../FrameworkView";
import { OpenView } from "../OpenView";
import { RegisterView } from "../RegisterView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/regulatory-changes", async (load) => ({ ...(await load<typeof import("@/lib/regulatory-changes")>()), readRegulatoryChangeFor: read }));

afterEach(cleanup);

const item = (id: string, over: Partial<RegulatoryChangeListItem> = {}): RegulatoryChangeListItem => ({
  id,
  title: `Change ${id}`,
  frameworkId: "f1",
  frameworkLabel: "Framework one (1)",
  ownerId: "u1",
  ownerName: "Ada",
  status: "AWAITING_DECISION",
  actionDeadline: "2099-01-01",
  closedAt: null,
  overdue: false,
  ...over,
});
const items = [
  item("a"),
  item("b", { status: "APPLIES", overdue: true, frameworkId: "f2", frameworkLabel: "Framework two (1)" }),
  item("c", { status: "NOT_APPLICABLE", closedAt: "2026-01-01T00:00:00Z" }),
];

const view: RegulatoryChangeView = {
  id: "a",
  framework: { id: "f1", label: "Framework one (1)" },
  sourceUrl: "https://example.org/a",
  title: "Change a",
  summary: "Summary text",
  publicationDate: "2026-01-01",
  effectiveDate: "2026-02-01",
  actionDeadline: "2099-01-01",
  owner: { id: "u1", name: "Ada", deactivated: false },
  status: "AWAITING_DECISION",
  decision: null,
  closedAt: null,
  overdue: false,
  updatedAt: "2026-01-01T00:00:00Z",
  canEdit: true,
  canDecide: true,
  linkedVersion: null,
  canLink: false,
  linkableVersions: [],
  history: [{ id: "h", kind: "CREATED", detail: 'Recorded "Change a"', actorName: "Ada", createdAt: "2026-01-01T10:00:00Z" }],
};
const applies: RegulatoryChangeView = {
  ...view,
  status: "APPLIES",
  canDecide: false,
  decision: { reason: "It does", decidedByName: "Ada", decidedAt: "2026-02-01T00:00:00Z" },
  canLink: true,
};

const register = (props: Partial<React.ComponentProps<typeof RegisterView>> = {}) =>
  render(<RegisterView items={items} canCreate filter={null} framework={null} owner={null} selected={null} detail={<p>detail</p>} {...props} />);
const lane = (name: string) => screen.getByRole("region", { name });

describe("the register (#632)", () => {
  it("shows the lanes, the stat cards as filter links and the selection", () => {
    register({ selected: "a" });
    expect(within(lane("Overdue")).getByText("Change b")).toBeInTheDocument();
    expect(within(lane("Needs a decision")).getByText("Change a")).toBeInTheDocument();
    expect(within(lane("Waiting for publication")).getByText("Nothing here.")).toBeInTheDocument();
    expect(within(lane("Closed")).getByText("Change c")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Change a/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: /Change a/ })).toHaveAttribute("href", "/frameworks/regulatory-changes?selected=a");
    expect(screen.getByRole("link", { name: /^Overdue 1|Overdue.*past the action deadline/ })).toHaveAttribute("href", "/frameworks/regulatory-changes?filter=overdue&selected=a");
    expect(screen.getByRole("link", { name: "Record a change" })).toHaveAttribute("href", "/frameworks/regulatory-changes/new");
  });

  it("shows only what a filter matches, and pressing it again clears it", () => {
    register({ filter: "publication", canCreate: false });
    expect(within(lane("Waiting for publication")).getByText("Change b")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Closed" })).toBeNull();
    expect(screen.getByRole("link", { name: /closes when the version is published/ })).toHaveAttribute("href", "/frameworks/regulatory-changes");
    expect(screen.queryByRole("link", { name: "Record a change" })).toBeNull();
  });

  it("narrows to one Framework, and says when there is nothing to show", () => {
    register({ framework: "f2" });
    expect(screen.queryByText("Change a")).toBeNull();
    expect(screen.getByText(/Only Framework two/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show all" })).toHaveAttribute("href", "/frameworks/regulatory-changes");
    cleanup();
    register({ items: [] });
    expect(screen.getByText("No Regulatory Changes to show.")).toBeInTheDocument();
  });

  it("counts the open changes per Framework and owner, each row opening the register narrowed to it", () => {
    render(<OpenView items={items} frameworkOwners={{ f1: "Fia" }} />);
    const table = screen.getByRole("table", { name: "Open per Framework" });
    expect(within(table).getByRole("link", { name: "Framework one (1)" })).toHaveAttribute("href", "/frameworks/regulatory-changes?framework=f1");
    expect(within(table).getByText("Framework Owner: Fia")).toBeInTheDocument();
    const row = within(table).getByRole("row", { name: /Framework two/ });
    expect(within(row).getAllByRole("cell").map((cell) => cell.textContent).slice(1)).toEqual(["0", "1", "1"]);
    expect(within(screen.getByRole("table", { name: "Open per owner" })).getByRole("link", { name: "Ada" })).toHaveAttribute(
      "href",
      "/frameworks/regulatory-changes?owner=u1",
    );
  });
});

const card = (id: string, label: string, mine = false) => ({ id, label, mine, status: "PUBLISHED" as const, ownerName: mine ? "Me" : null });
const data: FrameworkViewData = {
  cards: [card("f1", "Framework one (1)", true), card("f2", "Framework two (1)")],
  items,
  picked: card("f1", "Framework one (1)", true),
  drafts: [
    { id: "d1", label: "Draft one" },
    { id: "d2", label: "Draft two" },
  ],
  draftId: "d1",
  explainedBy: [{ id: "a", title: "Change a" }],
  diff: {
    current: { id: "f1", label: "Framework one (1)" },
    linked: { id: "d1", label: "Draft one" },
    comparison: {
      requirements: {
        added: [{ code: "R-2", title: "New requirement", text: "t", section: "s" }],
        removed: [],
        revised: [{ code: "R-1", changed: ["title"], before: { code: "R-1", title: "Old", text: "t", section: "s" }, after: { code: "R-1", title: "Newer", text: "t", section: "s" } }],
      },
      mappings: { added: [], removed: [], revised: [] },
    },
    impact: {
      controls: [{ id: "k", code: "K-1", title: "A control" }],
      controlsHidden: true,
      systems: { linked: [{ id: "s1", name: "System one" }], currentOnly: [] },
      systemsHidden: true,
      boundaries: { linked: [], currentOnly: [] },
      reviewGroups: [{ id: "g", name: "Group", current: true, linked: true }],
    },
  },
};
const frameworkView = (props: Partial<React.ComponentProps<typeof FrameworkView>> = {}) =>
  render(<FrameworkView data={data} tab="diff" selected={null} showOwners canStartDraft detail={<p>the detail</p>} {...props} />);

describe("the Framework Owner view (#632)", () => {
  it("shows the cards, the diff of the picked Draft and what it reaches, with a picker for several Drafts", () => {
    frameworkView();
    const cards = screen.getByRole("region", { name: "Frameworks" });
    expect(within(cards).getByRole("link", { name: /Yours Framework one/ })).toHaveTextContent("1 open · 1 to decide");
    expect(within(cards).getByRole("link", { name: /Framework two/ })).toHaveTextContent("1 overdue");
    expect(within(screen.getByRole("navigation", { name: "Draft to compare" })).getByRole("link", { name: "Draft two" })).toHaveAttribute(
      "href",
      "/frameworks/regulatory-changes?view=frameworks&framework=f1&draft=d2",
    );
    expect(screen.getByRole("table", { name: "Differences" })).toHaveTextContent("title: was “Old”, now “Newer”");
    expect(screen.getByText("Some Controls you can't see are left out.")).toBeInTheDocument();
    expect(screen.getByText("Some Systems you can't see are left out.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "System one" })).toHaveAttribute("href", "/systems/s1");
  });

  it("says when there is no Draft, offering New Framework only to who may use it", () => {
    const none = { ...data, drafts: [], draftId: null, diff: null };
    frameworkView({ data: none });
    expect(screen.getByRole("link", { name: "New Framework" })).toHaveAttribute("href", "/frameworks/new");
    cleanup();
    frameworkView({ data: none, canStartDraft: false, showOwners: false });
    expect(screen.queryByRole("link", { name: "New Framework" })).toBeNull();
    expect(screen.queryByText("Open per owner:")).toBeNull();
  });

  it("lists the Framework's changes, expanding the selected one", () => {
    frameworkView({ tab: "changes", selected: "a" });
    expect(screen.getByRole("link", { name: /Change a/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /Change c/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Change b")).toBeNull();
    expect(screen.getByText("the detail")).toBeInTheDocument();
  });
});

describe("the change detail (#632)", () => {
  it("offers the decision to who may make it, and only a note to others", () => {
    render(<ChangeDetail change={view} preview={null} canStartDraft={false} />);
    expect(screen.getByRole("form", { name: "Decide applicability" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit" })).toBeInTheDocument();
    cleanup();
    render(<ChangeDetail change={{ ...view, canDecide: false, canEdit: false }} preview={null} canStartDraft />);
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(screen.getByText(/Waiting for a Compliance Manager/)).toBeInTheDocument();
  });

  it("offers New Framework when an applying change has no Draft to link", () => {
    render(<ChangeDetail change={applies} preview={null} canStartDraft />);
    expect(screen.getByText("No version is linked.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New Framework" })).toBeInTheDocument();
    cleanup();
    render(<ChangeDetail change={{ ...applies, linkableVersions: [{ id: "d1", label: "Draft one" }] }} preview={null} canStartDraft />);
    expect(screen.getByRole("form", { name: "Link the revised version" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New Framework" })).toBeNull();
  });

  it("keeps a linked Draft the viewer can't see a marker, without link controls or preview", () => {
    render(<ChangeDetail change={{ ...applies, canLink: false, linkedVersion: { visible: false } }} preview={{ state: "hidden" }} canStartDraft />);
    expect(screen.getByText("A Draft version you can't see is linked.")).toBeInTheDocument();
    expect(screen.getByText("You can't see the versions to compare.")).toBeInTheDocument();
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says when the change can't be loaded", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    read.mockRejectedValueOnce(new Error("Test 632 database down"));
    render(await ChangeDetailPanel({ user: { id: "u1", role: "VIEWER" }, changeId: "a" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load this change");
    cleanup();
    read.mockResolvedValueOnce(null);
    render(await ChangeDetailPanel({ user: { id: "u1", role: "VIEWER" }, changeId: "a" }));
    expect(screen.getByText("This change isn't available.")).toBeInTheDocument();
  });
});
