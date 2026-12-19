import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PolicyVersionView, PolicyView } from "@/lib/organization-policies";
import type { MyAcknowledgement, OwnerAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { TaskTable } from "@/components/ui/TaskTable";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh, back: vi.fn() }) }));
import { Acknowledge, OwnerAcknowledgementList } from "../Acknowledge";
import { PolicyDetail } from "../PolicyDetail";

const version: PolicyVersionView = {
  id: "v1",
  status: "CURRENT",
  label: "1.0",
  revision: "MAJOR",
  documentUrl: "https://docs.example/aup-v1",
  summary: null,
  submittedByName: "Olive Owner",
  submittedAt: "2026-12-18T10:00:00.000Z",
  approvedByName: "Ada Admin",
  approvedAt: "2026-12-19T09:00:00.000Z",
  publishedOn: "2026-12-19",
  nextReviewOn: "2027-12-19",
  copy: { fileName: "Acceptable use.pdf", size: 2048, contentType: "application/pdf", uploadedAt: "2026-12-19T10:00:00.000Z" },
  canDecide: false,
};
const policy = (over: Partial<PolicyView> = {}): PolicyView => ({
  id: "p1",
  title: "Acceptable use policy",
  owner: { id: "u1", name: "Olive Owner", deactivated: false },
  audience: "ALL_USERS",
  audienceRoles: [],
  readersLabel: "All active Users",
  cadenceMonths: 12,
  controls: [{ id: "c1", code: "A.5.10", title: "Acceptable use of information" }],
  hasApprovedVersion: true,
  hasDraft: false,
  currentLabel: "1.0",
  awaitingApproval: false,
  updatedAt: "2026-12-18T10:00:00.000Z",
  review: null,
  acknowledgements: null,
  mineOpen: false,
  canEdit: false,
  canEditDraft: false,
  draft: null,
  current: version,
  submitted: null,
  approved: [],
  history: [],
  ...over,
});
const open: MyAcknowledgement = { versionId: "v1", label: "1.0", revision: "MAJOR", open: true, covered: null };
const owner: OwnerAcknowledgements = {
  versionId: "v1",
  label: "1.1",
  acknowledged: [{ userId: "u2", name: "Rita Reader", acknowledgedAt: "2026-12-20T08:30:00.000Z", versionLabel: "1.0" }],
  outstanding: [{ userId: "u3", name: "Sven Slow" }],
};

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Acknowledge (#612)", () => {
  it("posts for the exact version shown and refreshes", async () => {
    const fetchMock = stubFetch(201, { acknowledgedAt: "2026-12-20T08:30:00.000Z", label: "1.0" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<Acknowledge policyId="p1" mine={open} onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Acknowledge" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/organization/policies/p1/versions/v1/acknowledge");
    expect(init.method).toBe("POST");
  });

  it("shows the server's refusal and does not refresh", async () => {
    stubFetch(409, { error: "This version is no longer the current one" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<Acknowledge policyId="p1" mine={open} onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Acknowledge" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no longer the current one");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("says what covers the User instead of showing the button once they are covered", () => {
    render(<Acknowledge policyId="p1" mine={{ ...open, label: "1.1", revision: "MINOR", open: false, covered: { label: "1.0", acknowledgedAt: "2026-12-20T08:30:00.000Z" } }} onDone={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("You acknowledged version 1.0 on 2026-12-20, which still applies to version 1.1 (a minor revision)");
  });
});

describe("PolicyDetail acknowledgement (#612)", () => {
  it("puts the Acknowledge button on the current version after its link and copy, for a reader", () => {
    render(<PolicyDetail policy={policy()} choices={null} acknowledgements={{ mine: open, owner: null }} />);
    const section = screen.getByRole("region", { name: "Current version" });
    expect(within(section).getByRole("link", { name: "Acceptable use.pdf" })).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: "Acknowledge" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Acknowledgements" })).toBeNull();
  });

  it("lists who acknowledged and who has not for the owner, and shows no list without it", () => {
    const { unmount } = render(<PolicyDetail policy={policy({ canEditDraft: true })} choices={null} acknowledgements={{ mine: null, owner }} />);
    const section = screen.getByRole("region", { name: "Acknowledgements" });
    expect(within(section).getByText("Sven Slow")).toBeInTheDocument();
    expect(within(section).getByText(/Rita Reader/)).toHaveTextContent("version 1.0 · 2026-12-20");
    expect(screen.queryByRole("button", { name: "Acknowledge" })).toBeNull();
    unmount();
    render(<PolicyDetail policy={policy()} choices={null} acknowledgements={{ mine: null, owner: null }} />);
    expect(screen.queryByText("Sven Slow")).toBeNull();
  });
});

describe("OwnerAcknowledgementList (#612)", () => {
  it("counts the covered readers and says when nobody is outstanding", () => {
    render(<OwnerAcknowledgementList owner={{ ...owner, outstanding: [] }} />);
    expect(screen.getByText(/1 of 1 active readers are covered for version 1.1/)).toBeInTheDocument();
    expect(screen.getByText("Every active reader has acknowledged it.")).toBeInTheDocument();
  });
});

describe("My tasks row (#612)", () => {
  it("shows the policy as the title with what to do and a link to it", () => {
    render(
      <TaskTable
        rows={[
          {
            id: "v1:policy-acknowledgement",
            kind: "Policy acknowledgement",
            title: "Acceptable use policy",
            subtitle: "Read version 1.0 and acknowledge it",
            tone: "accent",
            status: "To acknowledge",
            updatedAt: new Date(),
            href: "/organization/policies/p1",
          },
        ]}
      />,
    );
    expect(screen.getByText("Policy acknowledgement")).toBeInTheDocument();
    expect(screen.getByText("To acknowledge")).toBeInTheDocument();
    expect(screen.getByText("Acceptable use policy")).toBeInTheDocument();
    expect(screen.getByText("Read version 1.0 and acknowledge it")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View →" })).toHaveAttribute("href", "/organization/policies/p1");
  });
});
