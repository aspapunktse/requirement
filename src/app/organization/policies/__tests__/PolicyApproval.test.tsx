import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PolicyDraftView, PolicyVersionView, PolicyView } from "@/lib/organization-policies";
import { TaskTable } from "@/components/ui/TaskTable";
import { policyApprovalRowFor } from "@/lib/policy-approval-tasks";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh, back: vi.fn() }) }));
// The row helper lives beside the loader, which needs a database; only the helper is used here.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { DecisionForm } from "../DecisionForm";
import { DraftCopy } from "../DraftCopy";
import { PolicyDetail } from "../PolicyDetail";
import { SubmitDraft } from "../SubmitDraft";

const copy = { fileName: "Acceptable use.pdf", size: 2048, contentType: "application/pdf", uploadedAt: "2026-12-19T10:00:00.000Z" };
const draft = (over: Partial<PolicyDraftView> = {}): PolicyDraftView => ({
  id: "d1",
  documentUrl: "https://docs.example/aup-v2",
  summary: null,
  authorName: "Olive",
  createdAt: "2026-12-19T10:00:00.000Z",
  updatedAt: "2026-12-19T10:00:00.000Z",
  copy: null,
  returnReason: null,
  ...over,
});
const version = (over: Partial<PolicyVersionView> = {}): PolicyVersionView => ({
  id: "v1",
  status: "CURRENT",
  label: "1.0",
  revision: "MAJOR",
  documentUrl: "https://docs.example/aup-v1",
  summary: "First version",
  submittedByName: "Olive Owner",
  submittedAt: "2026-12-18T10:00:00.000Z",
  approvedByName: "Ada Admin",
  approvedAt: "2026-12-19T09:00:00.000Z",
  publishedOn: "2026-12-19",
  nextReviewOn: "2027-12-19",
  copy,
  canDecide: false,
  ...over,
});
const view = (over: Partial<PolicyView> = {}): PolicyView => ({
  id: "p1",
  title: "Acceptable use policy",
  owner: { id: "u1", name: "Olive Owner", deactivated: false },
  audience: "ALL_USERS",
  audienceRoles: [],
  readersLabel: "All active Users",
  cadenceMonths: 12,
  controls: [{ id: "c1", code: "A.5.10", title: "Acceptable use of information" }],
  hasApprovedVersion: false,
  hasDraft: false,
  currentLabel: null,
  awaitingApproval: false,
  updatedAt: "2026-12-18T10:00:00.000Z",
  review: null,
  acknowledgements: null,
  mineOpen: false,
  canEdit: false,
  canEditDraft: true,
  draft: null,
  current: null,
  submitted: null,
  approved: [],
  history: [],
  ...over,
});

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const call = (mock: ReturnType<typeof stubFetch>, n = 0) => mock.mock.calls[n] as unknown as [string, RequestInit];

beforeEach(() => refresh.mockClear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DraftCopy (#611)", () => {
  it("uploads the chosen file to the version's copy route and refreshes", async () => {
    const fetchMock = stubFetch(200, { replaced: false });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<DraftCopy policyId="p1" versionId="d1" copy={null} onDone={onDone} />);
    expect(screen.getByText(/none yet/)).toBeInTheDocument();
    await user.upload(screen.getByLabelText("Attach the retained copy"), new File(["text"], "aup.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [url, init] = call(fetchMock);
    expect(url).toBe("/api/organization/policies/p1/versions/d1/file");
    expect(init.method).toBe("PUT");
    expect((init.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("refuses a file of a type that isn't accepted before uploading", async () => {
    const fetchMock = stubFetch(200, {});
    const user = userEvent.setup({ applyAccept: false });
    render(<DraftCopy policyId="p1" versionId="d1" copy={null} onDone={vi.fn()} />);
    await user.upload(screen.getByLabelText("Attach the retained copy"), new File(["x"], "run.exe", { type: "application/octet-stream" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't accepted");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the copy with a download link, replaces it and removes it, and shows the server's refusal", async () => {
    const fetchMock = stubFetch(409, { error: "A submitted version can't be changed" });
    const user = userEvent.setup();
    render(<DraftCopy policyId="p1" versionId="d1" copy={copy} onDone={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Acceptable use.pdf" })).toHaveAttribute("href", "/api/organization/policies/p1/versions/d1/file");
    expect(screen.getByLabelText("Replace the retained copy")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove the copy" }));
    expect(call(fetchMock)[1].method).toBe("DELETE");
    expect(await screen.findByRole("alert")).toHaveTextContent("can't be changed");
  });
});

describe("SubmitDraft (#611)", () => {
  it("is disabled until the copy is attached, then submits the version", async () => {
    const { rerender } = render(<SubmitDraft policyId="p1" draft={draft()} onDone={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Submit for approval" })).toBeDisabled();
    const fetchMock = stubFetch(200, { submitted: true });
    const onDone = vi.fn();
    rerender(<SubmitDraft policyId="p1" draft={draft({ copy })} onDone={onDone} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Submit for approval" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(call(fetchMock)[0]).toBe("/api/organization/policies/p1/versions/d1/submit");
    expect(call(fetchMock)[1].method).toBe("POST");
  });

  it("shows the server's refusal", async () => {
    stubFetch(400, { error: "Attach the retained copy of the document before submitting" });
    render(<SubmitDraft policyId="p1" draft={draft({ copy })} onDone={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Submit for approval" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Attach the retained copy");
  });
});

describe("DecisionForm (#611)", () => {
  it("approves with the revision mark and an optional publication day", async () => {
    const fetchMock = stubFetch(200, { state: "APPROVED", label: "1.1" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<DecisionForm policyId="p1" versionId="v2" onDone={onDone} />);
    await user.selectOptions(screen.getByLabelText("Revision"), "MINOR");
    await user.type(screen.getByLabelText(/Publish on/), "2027-01-05");
    await user.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [url, init] = call(fetchMock);
    expect(url).toBe("/api/organization/policies/p1/versions/v2/decision");
    expect(JSON.parse(init.body as string)).toEqual({ decision: "APPROVE", revision: "MINOR", publishedOn: "2027-01-05" });
  });

  it("needs a reason to send a version back", async () => {
    const fetchMock = stubFetch(200, { state: "DRAFT", label: null });
    const user = userEvent.setup();
    render(<DecisionForm policyId="p1" versionId="v2" onDone={vi.fn()} />);
    await user.click(screen.getByLabelText("Send back to draft"));
    await user.click(screen.getByRole("button", { name: "Send back" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Reason"), "Section 3 is unclear");
    await user.click(screen.getByRole("button", { name: "Send back" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(call(fetchMock)[1].body as string)).toEqual({ decision: "SEND_BACK", reason: "Section 3 is unclear" });
  });

  it("shows a refusal such as a decision that already landed", async () => {
    stubFetch(409, { error: "This version has already been decided" });
    const onDone = vi.fn();
    render(<DecisionForm policyId="p1" versionId="v2" onDone={onDone} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already been decided");
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("PolicyDetail approval (#611)", () => {
  it("shows a reader the current version with its link, retained copy and dates, and nothing else", () => {
    render(<PolicyDetail policy={view({ canEditDraft: false, current: version() })} choices={null} />);
    const section = screen.getByRole("region", { name: "Current version" });
    expect(within(section).getByText("1.0")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: "https://docs.example/aup-v1" })).toHaveAttribute("href", "https://docs.example/aup-v1");
    expect(within(section).getByRole("link", { name: "Acceptable use.pdf" })).toHaveAttribute("href", "/api/organization/policies/p1/versions/v1/file");
    expect(within(section).getByText("2027-12-19")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Draft version" })).not.toBeInTheDocument();
    expect(screen.queryByText("Waiting for approval")).not.toBeInTheDocument();
  });

  it("shows the draft with its copy, the submit button and why an Admin sent it back", () => {
    render(<PolicyDetail policy={view({ draft: draft({ copy, returnReason: "Section 3 is unclear" }) })} choices={null} />);
    expect(screen.getByRole("status")).toHaveTextContent("Section 3 is unclear");
    expect(screen.getByRole("link", { name: "Acceptable use.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit for approval" })).toBeEnabled();
  });

  it("keeps unsaved draft edits when the copy changes and the page refreshes", async () => {
    const { rerender } = render(<PolicyDetail policy={view({ draft: draft() })} choices={null} />);
    const summary = screen.getByRole("textbox", { name: "What changed" });
    await userEvent.type(summary, "Clarified section 3");
    // The copy upload bumps updatedAt and adds the copy; the saved text is unchanged.
    rerender(<PolicyDetail policy={view({ draft: draft({ copy, updatedAt: "2026-12-19T11:00:00.000Z" }) })} choices={null} />);
    expect(screen.getByRole("textbox", { name: "What changed" })).toHaveValue("Clarified section 3");
  });

  it("shows an Admin other than the author the decision form, and the author only a note", () => {
    const submitted = (canDecide: boolean) => view({ submitted: version({ id: "v2", status: "AWAITING", label: null, revision: null, approvedByName: null, approvedAt: null, publishedOn: null, nextReviewOn: null, canDecide }) });
    const { unmount } = render(<PolicyDetail policy={submitted(true)} choices={null} />);
    expect(screen.getByRole("form", { name: "Decide on this version" })).toBeInTheDocument();
    // No new draft can be started while a version waits.
    expect(screen.queryByRole("form", { name: "Draft version" })).not.toBeInTheDocument();
    unmount();
    render(<PolicyDetail policy={submitted(false)} choices={null} />);
    expect(screen.queryByRole("form", { name: "Decide on this version" })).not.toBeInTheDocument();
    expect(screen.getByText(/An Admin other than the one who submitted this version/)).toBeInTheDocument();
  });

  it("lists the approved versions for those who edit the draft", () => {
    render(<PolicyDetail policy={view({ current: version({ id: "v2", label: "1.1" }), approved: [version({ id: "v2", label: "1.1" }), version({ id: "v1", label: "1.0", status: "SUPERSEDED" })] })} choices={null} />);
    const list = screen.getByRole("region", { name: "Versions" });
    expect(within(list).getByText(/1\.1 · 2026-12-19 · current/)).toBeInTheDocument();
    expect(within(list).getByText(/1\.0 · 2026-12-19 · replaced/)).toBeInTheDocument();
  });
});

describe("the Policy approval row in My tasks (#611)", () => {
  it("shows what to decide, with the policy as the title and a link to it", () => {
    render(
      <TaskTable
        rows={[
          {
            id: "v2:policy-approval",
            kind: "Policy approval",
            title: "Acceptable use policy",
            subtitle: "New version submitted by Olive Owner",
            tone: "accent",
            status: "To decide",
            updatedAt: new Date(),
            href: "/organization/policies/p1",
          },
        ]}
      />,
    );
    expect(screen.getByText("Policy approval")).toBeInTheDocument();
    expect(screen.getByText("Acceptable use policy")).toBeInTheDocument();
    expect(screen.getByText("New version submitted by Olive Owner")).toBeInTheDocument();
    expect(screen.getByText("To decide")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View →" })).toHaveAttribute("href", "/organization/policies/p1");
  });

  it("says so on the author's own row when no other Admin can approve", () => {
    const row = policyApprovalRowFor("a1", { submittedById: "a1", submitterName: "Ada" }, false);
    render(<TaskTable rows={[{ id: "v2:policy-approval", kind: "Policy approval", title: "Acceptable use policy", href: "/organization/policies/p1", ...row }]} />);
    expect(screen.getByText("No other Admin can approve this")).toBeInTheDocument();
    expect(screen.getByText(/add another Admin/)).toBeInTheDocument();
  });
});
