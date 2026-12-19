import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PolicyListRow, PolicyReviewView, PolicyVersionView, PolicyView } from "@/lib/organization-policies";
import { TaskTable } from "@/components/ui/TaskTable";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh, back: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, scroll, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} data-scroll={String(scroll)} {...rest}>
      {children}
    </a>
  ),
}));
import { PolicyHistory } from "../PolicyHistory";
import { PolicyRegister } from "../PolicyRegister";
import { ReviewPanel } from "../ReviewPanel";
import { PolicyDetail } from "../PolicyDetail";

const choices = { users: [{ id: "u1", name: "Olive Owner" }], controls: [{ id: "c1", code: "A.5.10", title: "Acceptable use of information" }] };

const row = (id: string, over: Partial<PolicyListRow> = {}): PolicyListRow => ({
  id,
  title: `Policy ${id}`,
  owner: { id: "u1", name: "Olive Owner", deactivated: false },
  audience: "ALL_USERS",
  audienceRoles: [],
  readersLabel: "All active Users",
  cadenceMonths: 12,
  controls: [choices.controls[0]],
  hasApprovedVersion: true,
  hasDraft: false,
  currentLabel: "1.0",
  awaitingApproval: false,
  review: { state: "SCHEDULED", nextOn: "2027-11-01", daysLeft: 300 },
  acknowledgements: { readers: 10, outstanding: 0 },
  mineOpen: false,
  updatedAt: "2026-12-18T10:00:00.000Z",
  ...over,
});
const staffRows = [
  row("w", { awaitingApproval: true }),
  row("o", { review: { state: "OVERDUE", nextOn: "2026-12-01", daysLeft: -18 } }),
  row("s", { review: { state: "DUE", nextOn: "2027-01-05", daysLeft: 17 } }),
  row("a", { acknowledgements: { readers: 10, outstanding: 3 } }),
  row("r"),
];
const version: PolicyVersionView = {
  id: "v1",
  status: "CURRENT",
  label: "1.0",
  revision: "MAJOR",
  documentUrl: "https://docs.example/aup-v1",
  summary: null,
  submittedByName: "Olive Owner",
  submittedAt: "2026-01-01T10:00:00.000Z",
  approvedByName: "Ada Admin",
  approvedAt: "2026-01-02T09:00:00.000Z",
  publishedOn: "2026-01-02",
  nextReviewOn: "2027-01-02",
  copy: null,
  canDecide: false,
};
const review = (over: Partial<PolicyReviewView> = {}): PolicyReviewView => ({ state: "DUE", nextOn: "2027-01-02", opensOn: "2026-12-03", daysLeft: 14, canComplete: true, canRevise: true, entries: [], ...over });
const view = (over: Partial<PolicyView> = {}): PolicyView => ({ ...row("p1"), canEdit: false, canEditDraft: true, draft: null, current: version, submitted: null, approved: [], history: [], ...over, review: over.review === undefined ? review() : over.review });

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const register = (over: Partial<Parameters<typeof PolicyRegister>[0]> = {}) =>
  render(<PolicyRegister policies={staffRows} choices={null} selected={null} acknowledgements={null} selectedId={null} isStaff {...over} />);

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PolicyRegister (#613)", () => {
  it("puts each policy in the first lane that fits and counts them on the stat cards", () => {
    register({ selectedId: "r" });
    const lane = (name: string) => screen.getByRole("region", { name });
    expect(within(lane("Waiting for approval")).getByRole("link", { name: /Policy w/ })).toBeInTheDocument();
    expect(within(lane("Review overdue")).getByRole("link", { name: /Policy o/ })).toBeInTheDocument();
    expect(within(lane("Review in 30 days")).getByRole("link", { name: /Policy s/ })).toBeInTheDocument();
    expect(within(lane("Acknowledgements outstanding")).getByRole("link", { name: /Policy a/ })).toHaveTextContent("3 to acknowledge");
    const rest = within(lane("Nothing waiting")).getByRole("link", { name: /Policy r/ });
    expect(rest).toHaveAttribute("href", "/organization/policies?selected=r");
    expect(rest).toHaveAttribute("aria-current", "true");
    expect(within(screen.getByRole("region", { name: "Filter the register" })).getAllByRole("button")).toHaveLength(4);
    expect(screen.getByRole("button", { name: /Review overdue/ })).toHaveTextContent("1");
  });

  it("filters to one lane from a stat card and clears on a second click", async () => {
    const user = userEvent.setup();
    register();
    await user.click(screen.getByRole("button", { name: /Review overdue/ }));
    expect(screen.getByRole("button", { name: /Review overdue/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("region", { name: "Waiting for approval" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Review overdue" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Review overdue/ }));
    expect(screen.getByRole("region", { name: "Waiting for approval" })).toBeInTheDocument();
  });

  it("gives a reader only the lanes that apply, with no review or count detail", () => {
    const readerRows = [row("a", { review: null, acknowledgements: null, mineOpen: true }), row("b", { review: null, acknowledgements: null })];
    register({ policies: readerRows, isStaff: false });
    expect(screen.queryByRole("region", { name: "Review overdue" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Acknowledgements outstanding" })).getByRole("link", { name: /Policy a/ })).toHaveTextContent("To acknowledge");
    expect(within(screen.getByRole("region", { name: "Nothing waiting" })).getByRole("link", { name: /Policy b/ })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Add a policy" })).not.toBeInTheDocument();
  });

  it("shows the selected policy beside the register, or asks to pick one", () => {
    const { unmount } = register();
    expect(screen.getByText("Pick a policy from the register.")).toBeInTheDocument();
    unmount();
    register({ selected: view(), selectedId: "p1" });
    expect(screen.getByRole("heading", { name: "Policy p1", level: 3 })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Current version" })).toBeInTheDocument();
  });

  it("opens the create form for a manager and selects the new policy", async () => {
    const fetchMock = stubFetch(201, { id: "p9" });
    const user = userEvent.setup();
    register({ policies: [], choices });
    await user.click(screen.getByRole("button", { name: "Add a policy" }));
    await user.type(screen.getByLabelText("Title"), "Acceptable use policy");
    await user.selectOptions(screen.getByLabelText("Owner"), "u1");
    await user.click(screen.getByRole("checkbox", { name: /A\.5\.10/ }));
    await user.click(screen.getByRole("button", { name: "Create policy" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/organization/policies?selected=p9"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/organization/policies");
    expect(JSON.parse(init.body as string)).toMatchObject({ title: "Acceptable use policy", ownerId: "u1", controlIds: ["c1"] });
  });

  it("puts a policy with only a draft and nothing approved in the Nothing waiting lane, not under an approved title", () => {
    register({ policies: [row("d", { hasApprovedVersion: false, hasDraft: true, currentLabel: null, review: { state: "NONE", nextOn: null, daysLeft: null } })] });
    expect(within(screen.getByRole("region", { name: "Nothing waiting" })).getByRole("link", { name: /Policy d/ })).toHaveTextContent("No version in force");
    expect(screen.queryByRole("region", { name: /Approved/ })).not.toBeInTheDocument();
  });

  it("says so when a reader has no policies", () => {
    register({ policies: [], isStaff: false });
    expect(screen.getByText("No policies yet")).toBeInTheDocument();
  });
});

describe("ReviewPanel (#613)", () => {
  it("completes the review with no change and refreshes, sending the note", async () => {
    const fetchMock = stubFetch(201, { reviewId: "r1" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<ReviewPanel policyId="p1" review={review()} onDone={onDone} />);
    await user.type(screen.getByLabelText("Note (optional)"), "Checked");
    await user.click(screen.getByRole("button", { name: "Reviewed: no change" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/organization/policies/p1/review");
    expect(JSON.parse(init.body as string)).toEqual({ outcome: "NO_CHANGE", note: "Checked" });
  });

  it("starts a new draft from the second outcome, and shows a refusal", async () => {
    const fetchMock = stubFetch(409, { error: "This policy already has a draft" });
    const user = userEvent.setup();
    render(<ReviewPanel policyId="p1" review={review()} onDone={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Reviewed: start a new draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has a draft");
    expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ outcome: "REVISE", note: null });
  });

  it("hides the buttons for someone who can't complete it, and the second outcome while a draft exists", () => {
    const { unmount } = render(<ReviewPanel policyId="p1" review={review({ canComplete: false, state: "SCHEDULED" })} onDone={vi.fn()} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("The next review is 2 Jan 2027 and opens 3 Dec 2026");
    unmount();
    render(<ReviewPanel policyId="p1" review={review({ canRevise: false })} onDone={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Reviewed: start a new draft" })).not.toBeInTheDocument();
  });

  it("says Overdue and lists the reviews so far", () => {
    render(
      <ReviewPanel
        policyId="p1"
        review={review({ state: "OVERDUE", entries: [{ id: "e1", outcome: "REVISE", versionLabel: "1.0", completedByName: "Olive Owner", completedAt: "2025-12-20T10:00:00.000Z", note: "Needs a rewrite" }] })}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("The review was due 2 Jan 2027");
    expect(screen.getByRole("list", { name: "Completed reviews" })).toHaveTextContent("Olive Owner · version 1.0 · a new draft was started · Needs a rewrite");
  });
});

describe("PolicyHistory and the panel (#613)", () => {
  const entries = [
    { id: "a1", kind: "ACKNOWLEDGEMENTS" as const, detail: "2 of 10 readers acknowledged version 1.0", actorName: "Readers", createdAt: "2026-02-01T10:00:00.000Z", versionLabel: "1.0", acknowledgements: { count: 2, people: [{ name: "Rita Reader", acknowledgedAt: "2026-02-01T10:00:00.000Z" }] } },
    { id: "h1", kind: "REVIEW_COMPLETED" as const, detail: "Reviewed version 1.0: no change", actorName: "Olive Owner", createdAt: "2026-01-20T10:00:00.000Z", versionLabel: "1.0" },
  ];

  it("lists each line with actor and time, and opens the names behind an acknowledgement count", async () => {
    const user = userEvent.setup();
    render(<PolicyHistory entries={entries} />);
    const items = within(screen.getByRole("list", { name: "History" })).getAllByRole("listitem", { hidden: false }).filter((li) => li.hasAttribute("data-kind"));
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent("20 Jan 2026 · Olive Owner");
    expect(items[0]).toHaveTextContent("Readers");
    await user.click(screen.getByText("Who (2)"));
    expect(screen.getByText("Rita Reader")).toBeInTheDocument();
  });

  it("shows no names when the payload carries none, and says so when empty", () => {
    const { unmount } = render(<PolicyHistory entries={[{ ...entries[0], acknowledgements: { count: 2, people: [] } }]} />);
    expect(screen.queryByText(/Who/)).not.toBeInTheDocument();
    expect(screen.queryByText("Rita Reader")).not.toBeInTheDocument();
    unmount();
    render(<PolicyHistory entries={[]} />);
    expect(screen.getByText("Nothing has happened yet.")).toBeInTheDocument();
  });

  it("puts the review and history in the panel for staff, and neither for a reader", () => {
    const { unmount } = render(<PolicyDetail policy={view({ history: entries })} choices={null} />);
    expect(screen.getByRole("region", { name: "Owner review" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "History" })).toHaveTextContent("Readers");
    expect(screen.getByText(/The review is open: complete it below\./)).toBeInTheDocument();
    unmount();
    render(<PolicyDetail policy={view({ canEditDraft: false, history: [], review: null })} choices={null} />);
    expect(screen.queryByRole("region", { name: "Owner review" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "History" })).not.toBeInTheDocument();
    expect(screen.queryByText("Rita Reader")).not.toBeInTheDocument();
  });

  it("tells a stand-in that the owner is deactivated", () => {
    render(<PolicyDetail policy={view({ owner: { id: "u1", name: "Gone Gary", deactivated: true } })} choices={null} />);
    expect(screen.getByText(/The owner is deactivated, so a Compliance Manager or an Admin completes the review/)).toBeInTheDocument();
  });
});

describe("My tasks rows (#613)", () => {
  it("shows the owner's review row, Overdue once the date has passed, and the Compliance Manager's no-owner row, each opening the policy", () => {
    const rows = [
      { id: "p1:policy-review", kind: "Policy review", title: "Acceptable use policy", subtitle: "You are the owner · review due 2 Jan 2027", tone: "warn" as const, status: "Review due", updatedAt: new Date(), href: "/organization/policies/p1" },
      { id: "p2:policy-review", kind: "Policy review", title: "Mobile device policy", subtitle: "You are the owner · review due 1 Dec 2026 · Overdue", tone: "danger" as const, status: "Overdue", updatedAt: new Date(), href: "/organization/policies/p2" },
      { id: "p3:policy-no-owner", kind: "Policy", title: "Backup policy", subtitle: "The owner Gone Gary (deactivated): name a new owner", tone: "warn" as const, status: "Policy without an owner", updatedAt: new Date(), href: "/organization/policies/p3" },
    ];
    render(<TaskTable rows={rows} />);
    expect(screen.getByText("Review due")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Policy without an owner")).toBeInTheDocument();
    expect(screen.getByText("You are the owner · review due 1 Dec 2026 · Overdue")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View →" })[2]).toHaveAttribute("href", "/organization/policies/p3");
  });
});
