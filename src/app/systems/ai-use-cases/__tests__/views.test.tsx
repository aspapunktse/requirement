import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const reset = vi.hoisted(() => vi.fn());
const loadUseCaseDetail = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));
vi.mock("@/lib/ai-use-case-register", () => ({ loadUseCaseDetail }));

import type { UseCaseDetailData, AiRegisterData, AiSystemRow } from "@/lib/ai-use-case-register";
import type { DecisionView, UseCaseListItem, UseCaseView } from "@/lib/ai-use-cases";
import ErrorPage from "../error";
import { GroupView } from "../GroupView";
import Loading from "../loading";
import { RegisterShell } from "../RegisterShell";
import { RegisterView } from "../RegisterView";
import { SystemView } from "../SystemView";
import { UseCaseDetail } from "../UseCaseDetail";
import { UseCaseDetailPanel } from "../UseCaseDetailPanel";

const decision = (cycle: number, outcome: "APPROVED" | "REJECTED" = "APPROVED"): DecisionView => ({
  id: `d${cycle}`,
  cycle,
  outcome,
  reason: "Oversight is fine",
  deciderName: "Mia",
  groupName: "AI group",
  decidedAt: "2026-03-01T10:00:00.000Z",
});

const item = (id: string, name: string, extra: Partial<UseCaseListItem> = {}): UseCaseListItem => ({
  id,
  name,
  systemId: "s1",
  systemName: "Payroll",
  ownerName: "Ada",
  intendedUse: `Use of ${name}`,
  modelReference: "Model v1",
  riskTier: "LIMITED",
  reviewStatus: "PENDING_REVIEW",
  canEdit: false,
  reviewCycle: 1,
  canDecide: false,
  latestDecision: null,
  updatedAt: "2026-03-02T10:00:00.000Z",
  ...extra,
});

const items = [
  item("a", "Returned bot", { reviewCycle: 2, latestDecision: decision(1) }),
  item("b", "New bot", { canDecide: true, riskTier: "HIGH" }),
  item("c", "Banned bot", { reviewStatus: "REJECTED", riskTier: "PROHIBITED", latestDecision: decision(1, "REJECTED") }),
  item("d", "Live bot", { reviewStatus: "APPROVED", systemId: "s2", systemName: "HR Core", latestDecision: decision(1) }),
];

const systems: AiSystemRow[] = [
  { id: "s1", name: "Payroll", ownerId: "me", ownerName: "Me", status: "APPROVED", canRegister: true },
  { id: "s2", name: "HR Core", ownerId: "u2", ownerName: "Bo", status: "ONBOARDED", canRegister: false },
  { id: "s3", name: "Empty", ownerId: "u2", ownerName: "Bo", status: "ONBOARDED", canRegister: false },
];

const lane = (name: string) => screen.getByRole("region", { name });
const register = (props: Partial<React.ComponentProps<typeof RegisterView>> = {}) =>
  render(<RegisterView items={items} canRegister state={null} tier={null} selected={null} detail={<p>the detail</p>} {...props} />);

describe("the register view (#656)", () => {
  it("puts back in review apart from never decided, and says who can decide", () => {
    register();
    expect(within(lane("Back in review")).getByRole("link", { name: /Returned bot/ })).toHaveAttribute("href", "/systems/ai-use-cases?selected=a");
    expect(within(lane("Pending review")).getByRole("link", { name: /New bot/ })).toHaveTextContent("You can decide");
    expect(within(lane("Pending review")).queryByText("Returned bot")).not.toBeInTheDocument();
    expect(within(lane("Rejected")).getByText("Banned bot")).toBeInTheDocument();
    expect(within(lane("Approved")).getByText("Live bot")).toBeInTheDocument();
  });

  it("filters by a stat card, which clears itself when picked again", () => {
    register({ state: "back" });
    const filters = screen.getByRole("region", { name: "Filter the register by review state" });
    expect(within(filters).getByRole("link", { name: /Back in review/ })).toHaveAttribute("aria-current", "true");
    expect(within(filters).getByRole("link", { name: /Back in review/ })).toHaveAttribute("href", "/systems/ai-use-cases");
    expect(within(filters).getByRole("link", { name: /Rejected/ })).toHaveAttribute("href", "/systems/ai-use-cases?state=rejected");
    expect(screen.queryByRole("region", { name: "Approved" })).not.toBeInTheDocument();
  });

  it("filters by risk tier and keeps it in the links", () => {
    register({ tier: "HIGH" });
    expect(screen.getByRole("link", { name: /New bot/ })).toHaveAttribute("href", "/systems/ai-use-cases?tier=HIGH&selected=b");
    expect(screen.queryByText("Banned bot")).not.toBeInTheDocument();
    expect(within(lane("Approved")).getByText("Nothing here.")).toBeInTheDocument();
  });

  it("marks the selected row, shows the detail and offers registering only to who may", () => {
    const { unmount } = register({ selected: "b" });
    expect(screen.getByRole("link", { name: /New bot/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("complementary", { name: "Selected AI use case" })).toHaveTextContent("the detail");
    expect(screen.getByRole("link", { name: "Register a use case" })).toHaveAttribute("href", "/systems/ai-use-cases/new");
    unmount();
    register({ canRegister: false });
    expect(screen.queryByRole("link", { name: "Register a use case" })).not.toBeInTheDocument();
  });

  it("says so when there is nothing to read", () => {
    register({ items: [] });
    expect(screen.getByText("No AI use cases you can read.")).toBeInTheDocument();
  });
});

describe("the System view (#656)", () => {
  const view = (props: Partial<React.ComponentProps<typeof SystemView>> = {}) =>
    render(<SystemView systems={systems} items={items} systemId="s1" selected={null} groupSet detail={<p>the detail</p>} {...props} />);

  it("lists the Systems with their ATO, counts and tier mix, and the picked System's use cases as cards", () => {
    view();
    const row = screen.getByRole("link", { name: /Payroll Approved|Payroll ATO/ });
    expect(row).toHaveTextContent("3 use cases, 2 waiting");
    expect(row).toHaveTextContent("1 Limited");
    expect(screen.getByRole("link", { name: /Empty/ })).toHaveTextContent("0 use cases");
    expect(screen.getByRole("link", { name: /Returned bot/ })).toHaveAttribute("href", "/systems/ai-use-cases?view=system&system=s1&selected=a");
    expect(screen.queryByText("Live bot")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Register a use case on this System" })).toHaveAttribute("href", "/systems/ai-use-cases/new?system=s1");
  });

  it("offers no registering to who may not, and says when a System has none or no group is chosen", () => {
    view({ systemId: "s3", groupSet: false });
    expect(screen.queryByRole("link", { name: /Register a use case/ })).not.toBeInTheDocument();
    expect(screen.getByText("No AI use cases on this System yet.")).toBeInTheDocument();
    expect(screen.getByText(/No AI Review Group is chosen/)).toBeInTheDocument();
  });

  it("says so when there is no System to see or none is picked", () => {
    const { unmount } = view({ systems: [], systemId: null });
    expect(screen.getByText("There are no Systems you can see.")).toBeInTheDocument();
    unmount();
    view({ systemId: null });
    expect(screen.getByText("Pick a System to see its AI use cases.")).toBeInTheDocument();
  });
});

describe("the frame and the AI Review Group tab (#656)", () => {
  const data: AiRegisterData = { items, systems, groupSet: true, groupName: "AI group", isGroupMember: true };

  it("shows approved of total, the tier counts and the views", () => {
    render(<RegisterShell view="group" data={data}>x</RegisterShell>);
    expect(screen.getByRole("img", { name: "1 of 4 AI use cases approved" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Use cases per risk tier" })).getByRole("link", { name: /Limited/ })).toHaveTextContent("2 Limited");
    expect(screen.getByRole("link", { name: /AI Review Group 1/ })).toHaveAttribute("aria-current", "page");
  });

  it("names the group, links an Admin to Settings and lists what waits for the viewer", () => {
    render(<GroupView groupName="AI group" isAdmin isGroupMember items={items} />);
    expect(screen.getByText("AI group")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Choose the AI Review Group in Settings" })).toHaveAttribute("href", "/admin/settings");
    expect(screen.getByRole("link", { name: /New bot/ })).toHaveAttribute("href", "/systems/ai-use-cases?selected=b");
    expect(screen.queryByRole("link", { name: /Returned bot/ })).not.toBeInTheDocument();
  });

  it("says no one can decide while no group is chosen", () => {
    render(<GroupView groupName={null} isAdmin={false} isGroupMember={false} items={[]} />);
    expect(screen.getByText(/No AI Review Group is chosen/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Settings/ })).not.toBeInTheDocument();
  });
});

const aUseCase = (extra: Partial<UseCaseView> = {}): UseCaseView => ({
  id: "a",
  name: "Returned bot",
  system: { id: "s1", name: "Payroll" },
  owner: { id: "u1", name: "Ada", deactivated: false },
  intendedUse: "Answer questions",
  modelReference: "Model v2",
  dataCategories: ["Name, address"],
  informationTypes: [],
  humanOversight: "Reviewed",
  riskTier: "LIMITED",
  reviewStatus: "PENDING_REVIEW",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-03-02T10:00:00.000Z",
  canEdit: false,
  groupSet: true,
  groupName: "AI group",
  isGroupMember: false,
  reviewCycle: 2,
  canDecide: false,
  blockedReason: "Only members of the AI Review Group decide AI use cases",
  decisions: [decision(1)],
  history: null,
  ...extra,
});
const detailData = (extra: Partial<UseCaseView> = {}, choices: UseCaseDetailData["choices"] = null): UseCaseDetailData => ({
  useCase: aUseCase(extra),
  currentUserId: "u1",
  systemStatus: "APPROVED",
  systemUseCaseCount: 3,
  choices,
});

describe("the use case detail (#656)", () => {
  it("never shows an earlier decision as the current one, and says why the viewer can't decide", () => {
    render(<UseCaseDetail data={detailData()} />);
    expect(screen.getByText(/The earlier decision no longer stands/)).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Decisions" })).getByRole("listitem")).toHaveTextContent("(before a later change)");
    expect(screen.getByText("Only members of the AI Review Group decide AI use cases")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Record the review decision" })).not.toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Edit AI Use Case" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^History/)).not.toBeInTheDocument();
    expect(screen.getByText("3 use cases on this System.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the page" })).toHaveAttribute("href", "/systems/ai-use-cases/a");
  });

  it("gives a decider the form and an editor the change form and history", () => {
    render(
      <UseCaseDetail
        data={detailData(
          { canDecide: true, canEdit: true, blockedReason: null, riskTier: "PROHIBITED", history: [{ id: "h1", kind: "CREATED", detail: "Created", actorName: "Ada", createdAt: "2026-01-01T09:30:00.000Z" }] },
          { systems: [{ id: "s1", name: "Payroll", informationTypes: [] }], users: [{ id: "u1", name: "Ada" }] },
        )}
      />,
    );
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeEnabled();
    expect(screen.getByRole("form", { name: "Edit AI Use Case" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Name, address")).toBeInTheDocument();
    expect(screen.getByText("Created")).toBeInTheDocument();
  });
});

describe("loading, error and unavailable (#656)", () => {
  const user = { id: "u1", role: "VIEWER" as const };
  beforeEach(() => loadUseCaseDetail.mockReset());

  it("shows the loaded use case, or that it isn't available", async () => {
    loadUseCaseDetail.mockResolvedValueOnce(detailData()).mockResolvedValueOnce(null);
    const { unmount } = render(await UseCaseDetailPanel({ user, useCaseId: "a" }));
    expect(screen.getByRole("heading", { name: "Returned bot" })).toBeInTheDocument();
    unmount();
    render(await UseCaseDetailPanel({ user, useCaseId: "x" }));
    expect(screen.getByText("This AI use case isn't available.")).toBeInTheDocument();
  });

  it("says when one use case can't be loaded", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    loadUseCaseDetail.mockRejectedValueOnce(new Error("down"));
    render(await UseCaseDetailPanel({ user, useCaseId: "a" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load this AI use case");
  });

  it("has a loading state and an error page that retries", async () => {
    const { unmount } = render(<Loading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    unmount();
    render(<ErrorPage error={new Error("x")} reset={reset} />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });
});
