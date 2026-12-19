import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PolicyListRow, PolicyView } from "@/lib/organization-policies";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh, back: vi.fn() }) }));
import { DraftForm } from "../DraftForm";
import { PolicyDetail } from "../PolicyDetail";
import { PolicyForm } from "../PolicyForm";
import { PolicyList } from "../PolicyList";

const choices = {
  users: [
    { id: "u1", name: "Olive Owner" },
    { id: "u2", name: "Quinn" },
  ],
  controls: [
    { id: "c1", code: "A.5.10", title: "Acceptable use of information" },
    { id: "c2", code: "A.5.11", title: "Return of assets" },
  ],
};

const row = (over: Partial<PolicyListRow> = {}): PolicyListRow => ({
  id: "p1",
  title: "Acceptable use policy",
  owner: { id: "u1", name: "Olive Owner", deactivated: false },
  audience: "ALL_USERS",
  audienceRoles: [],
  readersLabel: "All active Users",
  cadenceMonths: 12,
  controls: [choices.controls[0]],
  hasApprovedVersion: false,
  hasDraft: false,
  currentLabel: null,
  awaitingApproval: false,
  updatedAt: "2026-12-18T10:00:00.000Z",
  ...over,
});
const view = (over: Partial<PolicyView> = {}): PolicyView => ({ ...row(), canEdit: true, canEditDraft: true, draft: null, current: null, submitted: null, approved: [], history: [], ...over });

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PolicyList (#610)", () => {
  it("lists policies with owner, Controls, readers and cadence, and marks a draft and a deactivated owner", () => {
    render(<PolicyList policies={[row({ hasDraft: true, owner: { id: "u1", name: "Olive Owner", deactivated: true } })]} choices={null} />);
    expect(screen.getByRole("link", { name: "Acceptable use policy" })).toHaveAttribute("href", "/organization/policies/p1");
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getByText("deactivated")).toBeInTheDocument();
    expect(screen.getByText("A.5.10")).toBeInTheDocument();
    expect(screen.getByText("12 months")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a policy" })).not.toBeInTheDocument();
  });

  it("says so when there are no policies", () => {
    render(<PolicyList policies={[]} choices={null} />);
    expect(screen.getByText("No policies yet.")).toBeInTheDocument();
  });

  it("opens the create form for a manager and goes to the new policy", async () => {
    const fetchMock = stubFetch(201, { id: "p9" });
    const user = userEvent.setup();
    render(<PolicyList policies={[]} choices={choices} />);
    await user.click(screen.getByRole("button", { name: "Add a policy" }));
    await user.type(screen.getByLabelText("Title"), "Acceptable use policy");
    await user.selectOptions(screen.getByLabelText("Owner"), "u1");
    await user.click(screen.getByRole("checkbox", { name: /A\.5\.10/ }));
    await user.click(screen.getByRole("button", { name: "Create policy" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/organization/policies/p9"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/organization/policies");
    expect(JSON.parse(init.body as string)).toEqual({ title: "Acceptable use policy", ownerId: "u1", controlIds: ["c1"], readers: { audience: "ALL_USERS" }, cadenceMonths: 12 });
  });
});

describe("PolicyForm (#610)", () => {
  it("offers the roles only for chosen roles and sends them", async () => {
    const fetchMock = stubFetch(200, { id: "p1" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<PolicyForm policy={row()} choices={choices} onDone={onDone} />);
    expect(screen.queryByRole("checkbox", { name: "Viewer" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Chosen roles" }));
    await user.click(screen.getByRole("checkbox", { name: "Viewer" }));
    await user.click(screen.getByRole("button", { name: "Save policy" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith("p1"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/organization/policies/p1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string).readers).toEqual({ audience: "ROLES", roles: ["VIEWER"] });
  });

  it("shows the server's refusal and keeps the form", async () => {
    stubFetch(400, { error: "Only Organizational Controls can be linked to a policy: X is not" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<PolicyForm policy={row()} choices={choices} onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Save policy" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only Organizational Controls");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("keeps a deactivated owner selectable, marked as deactivated", () => {
    render(<PolicyForm policy={row({ owner: { id: "gone", name: "Gone Gary", deactivated: true } })} choices={choices} onDone={vi.fn()} />);
    expect(screen.getByRole("option", { name: "Gone Gary (deactivated)" })).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toHaveValue("gone");
  });
});

describe("DraftForm (#610)", () => {
  it("starts a draft with a POST and edits one with a PATCH", async () => {
    const fetchMock = stubFetch(201, { id: "d1" });
    const onDone = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<DraftForm policyId="p1" draft={null} onDone={onDone} />);
    await user.type(screen.getByLabelText("Link to this version of the document"), "https://docs.example/aup-v2");
    await user.click(screen.getByRole("button", { name: "Start a draft" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe("POST");
    unmount();

    const patch = stubFetch(200, { changed: true });
    render(<DraftForm policyId="p1" draft={{ id: "d1", documentUrl: "https://docs.example/aup-v2", summary: null, authorName: "Olive", createdAt: "", updatedAt: "", copy: null, returnReason: null }} onDone={onDone} />);
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect((patch.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe("PATCH");
  });

  it("shows a refusal", async () => {
    stubFetch(409, { error: "This policy already has a draft" });
    const user = userEvent.setup();
    render(<DraftForm policyId="p1" draft={null} onDone={vi.fn()} />);
    await user.type(screen.getByLabelText("Link to this version of the document"), "https://docs.example/x");
    await user.click(screen.getByRole("button", { name: "Start a draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has a draft");
  });
});

describe("PolicyDetail (#610)", () => {
  it("shows the draft form and the history to those who edit the draft, and Edit only to managers", () => {
    render(
      <PolicyDetail
        policy={view({ canEdit: false, history: [{ id: "h1", kind: "POLICY_CREATED", detail: "Created the policy", actorName: "Ada Admin", createdAt: "2026-12-18T10:00:00.000Z" }] })}
        choices={null}
      />,
    );
    expect(screen.getByRole("form", { name: "Draft version" })).toBeInTheDocument();
    expect(screen.getByText(/Created the policy/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit policy" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "A.5.10" })).toHaveAttribute("href", "/controls/A.5.10");
  });

  it("shows neither the draft nor the history to a reader", () => {
    render(<PolicyDetail policy={view({ canEdit: false, canEditDraft: false })} choices={null} />);
    expect(screen.queryByRole("form", { name: "Draft version" })).not.toBeInTheDocument();
    expect(screen.queryByText("History")).not.toBeInTheDocument();
  });

  it("opens the edit form for a manager", async () => {
    const user = userEvent.setup();
    render(<PolicyDetail policy={view()} choices={choices} />);
    await user.click(screen.getByRole("button", { name: "Edit policy" }));
    expect(screen.getByRole("form", { name: "Edit policy" })).toBeInTheDocument();
  });
});
