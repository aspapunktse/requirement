import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReviewGroupRegister } from "../ReviewGroupRegister";
import type { ReviewGroupRegisterData } from "../review-group-data";
import { ReviewGroupEditor, type ReviewGroupDetail } from "../ReviewGroupEditor";
import { FrameworkReviewGroup } from "@/components/FrameworkReviewGroup";

const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

const WARNING = /no members: only an Admin can decide its Review Step/;

type Call = { url: string; method: string; body?: unknown };

/** Stubs fetch with `routes` keyed "METHOD url"; returns the calls made. */
function stubFetch(routes: Record<string, () => Response>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined });
      const route = routes[`${method} ${url}`];
      if (!route) throw new Error(`Unexpected fetch: ${method} ${url}`);
      return Promise.resolve(route());
    }),
  );
  return calls;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockClear();
  refresh.mockClear();
});

const member = { id: "u1", name: "Rita Reviewer", email: "rita@example.com", role: "REVIEWER" as const };
const framework = (id: string, name: string, version: string) => ({ id, name, version, status: "PUBLISHED" as const, isBase: false });
const registerGroups: ReviewGroupRegisterData["groups"] = [
  { id: "g1", name: "GDPR Review Group", description: "Privacy", createdAt: new Date(0), members: [member], frameworks: [framework("f1", "GDPR", "2016")] },
  { id: "g2", name: "NIS2 Review Group", description: null, createdAt: new Date(0), members: [], frameworks: [framework("f2", "NIS2", "2022")] },
  { id: "g3", name: "Spare Review Group", description: null, createdAt: new Date(0), members: [], frameworks: [] },
];
const registerData = (groups = registerGroups): ReviewGroupRegisterData => ({
  groups,
  users: [member],
  frameworks: [
    { id: "f1", name: "GDPR", version: "2016", reviewGroupId: "g1" },
    { id: "f2", name: "NIS2", version: "2022", reviewGroupId: "g2" },
    { id: "f3", name: "DORA", version: "2022", reviewGroupId: null },
  ],
  systemsByGroup: { g1: 4, g2: 1, g3: 0 },
  systemsByFramework: { f1: 4, f2: 1, f3: 0 },
});
const rowOf = (name: string) => screen.getByRole("link", { name }).closest("tr")!;

describe("ReviewGroupRegister", () => {
  it("lists groups with members, ties, Systems and state, and warns only on a tied group with no members", () => {
    render(<ReviewGroupRegister data={registerData()} />);
    expect(screen.getByRole("link", { name: "GDPR Review Group" })).toHaveAttribute("href", "/admin/review-groups/g1");
    expect(rowOf("GDPR Review Group")).toHaveTextContent(/1 member.*GDPR:2016.*4.*Covering/);
    expect(rowOf("NIS2 Review Group")).toHaveTextContent(/0 members.*NIS2:2022.*Needs members/);
    expect(rowOf("Spare Review Group")).toHaveTextContent(/Not tied to a Framework.*Not tied/);
    expect(screen.getAllByText(WARNING)).toHaveLength(1);
    expect(screen.getByRole("img", { name: "1 of 3 non-base Frameworks covered by a group with members" })).toBeInTheDocument();
  });

  it("filters with the stat cards and the search", async () => {
    render(<ReviewGroupRegister data={registerData()} />);
    const need = screen.getByRole("button", { name: /Need members/ });
    await userEvent.click(need);
    expect(need).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("link", { name: "GDPR Review Group" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "NIS2 Review Group" })).toBeInTheDocument();
    await userEvent.click(need);
    await userEvent.type(screen.getByLabelText("Search Review Groups"), "gdpr:2016");
    expect(screen.queryByRole("link", { name: "NIS2 Review Group" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "GDPR Review Group" })).toBeInTheDocument();
  });

  it("creates a group in a dialog and adds it to the register", async () => {
    const created = { id: "g4", name: "DORA Review Group", description: null, members: [], frameworks: [] };
    const calls = stubFetch({ "POST /api/review-groups": () => json({ reviewGroup: created }, 201) });
    render(<ReviewGroupRegister data={registerData([])} />);
    expect(screen.getByText("No Review Groups yet.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New Review Group" }));
    const dialog = screen.getByRole("dialog", { name: "New Review Group" });
    await userEvent.type(within(dialog).getByLabelText("Name"), "DORA Review Group");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("link", { name: "DORA Review Group" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls[0].body).toEqual({ name: "DORA Review Group" });
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["a refusal", () => Promise.resolve(json({ error: "A Review Group with that name already exists" }, 409)), /already exists/],
    ["a network failure", () => Promise.reject(new TypeError("network")), /could not be reached/],
  ])("keeps the create dialog open and says so after %s", async (_, result, message) => {
    vi.stubGlobal("fetch", vi.fn(result));
    render(<ReviewGroupRegister data={registerData([])} />);
    await userEvent.click(screen.getByRole("button", { name: "New Review Group" }));
    await userEvent.type(screen.getByLabelText("Name"), "Dup");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("dialog", { name: "New Review Group" })).toBeInTheDocument();
  });

  it("opens a group's editor from the register, updates the row, and offers only untied Frameworks", async () => {
    stubFetch({ "DELETE /api/frameworks/f2/review-group": () => json({ framework: { reviewGroup: null } }) });
    render(<ReviewGroupRegister data={registerData()} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit NIS2 Review Group" }));
    const dialog = screen.getByRole("dialog", { name: "NIS2 Review Group" });
    const options = () => Array.from(within(dialog).getByLabelText("Framework to tie").querySelectorAll("option")).map((o) => o.textContent);
    expect(options()).toEqual(["Tie a Framework…", "DORA:2022"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Untie NIS2:2022" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(rowOf("NIS2 Review Group")).toHaveTextContent("Not tied to a Framework");
    expect(replace).not.toHaveBeenCalled();
  });

  it("opens the deep-linked group, and closing it goes back to the register's address", async () => {
    render(<ReviewGroupRegister data={registerData()} initialOpenId="g2" />);
    expect(screen.getByRole("dialog", { name: "NIS2 Review Group" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/admin/review-groups", { scroll: false });
  });

  it("removes a deleted group from the register", async () => {
    stubFetch({ "DELETE /api/review-groups/g3": () => new Response(null, { status: 204 }) });
    render(<ReviewGroupRegister data={registerData()} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit Spare Review Group" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Review Group" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Spare Review Group" })).not.toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("ReviewGroupEditor", () => {
  const empty: ReviewGroupDetail = {
    id: "g1",
    name: "GDPR Review Group",
    description: null,
    members: [],
    frameworks: [{ id: "f1", name: "GDPR", version: "2016" }],
  };
  const users = [
    { id: "u1", name: "Rita Reviewer", email: "rita@example.com" },
    { id: "u2", name: "Sam Owner", email: "sam@example.com" },
  ];
  const frameworks = [
    { id: "f1", name: "GDPR", version: "2016", reviewGroupId: "g1" },
    { id: "f2", name: "NIS2", version: "2022", reviewGroupId: null },
    { id: "f3", name: "DORA", version: "2022", reviewGroupId: "other" },
  ];

  it("warns when the group is tied and has no members, and not once it has one", async () => {
    const withMember = { ...empty, members: [{ id: "u1", name: "Rita Reviewer", email: "rita@example.com" }] };
    const calls = stubFetch({
      "POST /api/review-groups/g1/members": () => json({ reviewGroup: withMember }, 201),
      "GET /api/review-groups/g1": () => json({ reviewGroup: withMember }),
    });
    render(<ReviewGroupEditor initialGroup={empty} users={users} frameworks={frameworks} />);
    expect(screen.getByRole("status")).toHaveTextContent(WARNING);

    await userEvent.selectOptions(screen.getByLabelText("User to add"), "u1");
    await userEvent.click(screen.getByRole("button", { name: "Add member" }));

    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(screen.getByText("Rita Reviewer")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ userId: "u1" });
  });

  it("shows no warning for an untied group with no members", () => {
    render(<ReviewGroupEditor initialGroup={{ ...empty, frameworks: [] }} users={users} frameworks={frameworks} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offers only users not yet members, and only Frameworks that are untied or already this group's", () => {
    render(
      <ReviewGroupEditor
        initialGroup={{ ...empty, members: [{ id: "u1", name: "Rita Reviewer", email: "rita@example.com" }] }}
        users={users}
        frameworks={frameworks}
      />,
    );
    const userOptions = Array.from(screen.getByLabelText("User to add").querySelectorAll("option")).map((o) => o.textContent);
    expect(userOptions).toEqual(["Add a member…", "Sam Owner (sam@example.com)"]);
    const frameworkOptions = Array.from(screen.getByLabelText("Framework to tie").querySelectorAll("option")).map(
      (o) => o.textContent,
    );
    expect(frameworkOptions).toEqual(["Tie a Framework…", "NIS2:2022"]);
  });

  it("removes a member, even the last one", async () => {
    const one = { ...empty, members: [{ id: "u1", name: "Rita Reviewer", email: "rita@example.com" }] };
    stubFetch({
      "DELETE /api/review-groups/g1/members/u1": () => json({ reviewGroup: empty }),
      "GET /api/review-groups/g1": () => json({ reviewGroup: empty }),
    });
    render(<ReviewGroupEditor initialGroup={one} users={users} frameworks={frameworks} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove Rita Reviewer" }));
    expect(await screen.findByText("No members yet.")).toBeInTheDocument();
  });

  it("unties a Framework and ties another", async () => {
    let state: ReviewGroupDetail = empty;
    const calls = stubFetch({
      "DELETE /api/frameworks/f1/review-group": () => {
        state = { ...empty, frameworks: [] };
        return json({ framework: { reviewGroup: null } });
      },
      "PUT /api/frameworks/f2/review-group": () => {
        state = { ...empty, frameworks: [{ id: "f2", name: "NIS2", version: "2022" }] };
        return json({ framework: { reviewGroup: { id: "g1", name: empty.name } } });
      },
      "GET /api/review-groups/g1": () => json({ reviewGroup: state }),
    });
    render(<ReviewGroupEditor initialGroup={empty} users={users} frameworks={frameworks} />);

    await userEvent.click(screen.getByRole("button", { name: "Untie GDPR:2016" }));
    expect(await screen.findByText("Not tied to any Framework.")).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Framework to tie"), "f2");
    await userEvent.click(screen.getByRole("button", { name: "Tie Framework" }));
    expect(await screen.findByRole("button", { name: "Untie NIS2:2022" })).toBeInTheDocument();
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ reviewGroupId: "g1" });
  });

  it("shows the refusal and stays put when deleting a tied group is refused, and leaves the page when it works", async () => {
    let refuse = true;
    stubFetch({
      "DELETE /api/review-groups/g1": () =>
        refuse ? json({ error: "This Review Group is tied to one or more Frameworks" }, 409) : new Response(null, { status: 204 }),
    });
    const onDeleted = vi.fn();
    render(<ReviewGroupEditor initialGroup={empty} users={users} frameworks={frameworks} onDeleted={onDeleted} />);

    await userEvent.click(screen.getByRole("button", { name: "Delete Review Group" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("tied to one or more Frameworks");
    expect(onDeleted).not.toHaveBeenCalled();

    refuse = false;
    await userEvent.click(screen.getByRole("button", { name: "Delete Review Group" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it("renames the group", async () => {
    const renamed = { ...empty, name: "Privacy Review Group" };
    const calls = stubFetch({ "PATCH /api/review-groups/g1": () => json({ reviewGroup: renamed }) });
    render(<ReviewGroupEditor initialGroup={empty} users={users} frameworks={frameworks} />);
    const name = screen.getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Privacy Review Group");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ name: "Privacy Review Group", description: "" }));
  });

  it("takes the group from the member responses and makes no follow-up GET", async () => {
    const withMember = { ...empty, members: [{ id: "u1", name: "Rita Reviewer", email: "rita@example.com" }] };
    const calls = stubFetch({
      "POST /api/review-groups/g1/members": () => json({ reviewGroup: withMember }, 201),
      "DELETE /api/review-groups/g1/members/u1": () => json({ reviewGroup: empty }),
    });
    render(<ReviewGroupEditor initialGroup={empty} users={users} frameworks={frameworks} />);
    await userEvent.selectOptions(screen.getByLabelText("User to add"), "u1");
    await userEvent.click(screen.getByRole("button", { name: "Add member" }));
    await userEvent.click(await screen.findByRole("button", { name: "Remove Rita Reviewer" }));
    expect(await screen.findByText("No members yet.")).toBeInTheDocument();
    expect(calls.map((c) => c.method)).toEqual(["POST", "DELETE"]);
  });

  it("shows an error and keeps the screen when a request fails to reach the server", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("network"))));
    render(<ReviewGroupEditor initialGroup={empty} users={users} frameworks={frameworks} />);

    await userEvent.selectOptions(screen.getByLabelText("User to add"), "u1");
    await userEvent.click(screen.getByRole("button", { name: "Add member" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be reached/);
    expect(screen.getByText("No members yet.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Untie GDPR:2016" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Failed to untie the Framework/));
    expect(screen.getByRole("button", { name: "Untie GDPR:2016" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Failed to save/));
  });
});

describe("FrameworkReviewGroup", () => {
  const groups = [
    { id: "g1", name: "GDPR Review Group", memberCount: 2 },
    { id: "g2", name: "NIS2 Review Group", memberCount: 0 },
  ];

  it("explains that the base Framework can't be tied", () => {
    render(<FrameworkReviewGroup frameworkId="b" isBase groups={groups} initialReviewGroupId={null} canOpenGroup />);
    expect(screen.getByText(/can't be tied to a Review Group/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the tied group, linking to it only for an Admin", () => {
    const { rerender } = render(
      <FrameworkReviewGroup frameworkId="f1" isBase={false} groups={groups} initialReviewGroupId="g1" canOpenGroup />,
    );
    expect(screen.getByRole("link", { name: "GDPR Review Group" })).toHaveAttribute("href", "/admin/review-groups/g1");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    rerender(<FrameworkReviewGroup frameworkId="f1" isBase={false} groups={groups} initialReviewGroupId="g1" canOpenGroup={false} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("GDPR Review Group")).toBeInTheDocument();
  });

  it("warns when the tied group has no members", () => {
    render(<FrameworkReviewGroup frameworkId="f1" isBase={false} groups={groups} initialReviewGroupId="g2" canOpenGroup={false} />);
    expect(screen.getByRole("status")).toHaveTextContent(WARNING);
  });

  it("ties a group from the picker, then unties it", async () => {
    const calls = stubFetch({
      "PUT /api/frameworks/f1/review-group": () => json({ framework: { reviewGroup: { id: "g2", name: "NIS2 Review Group" } } }),
      "DELETE /api/frameworks/f1/review-group": () => json({ framework: { reviewGroup: null } }),
    });
    render(<FrameworkReviewGroup frameworkId="f1" isBase={false} groups={groups} initialReviewGroupId={null} canOpenGroup />);
    expect(screen.getByText(/fall to the base Review Step/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tie" })).toBeDisabled();

    await userEvent.selectOptions(screen.getByLabelText("Review Group to tie"), "g2");
    await userEvent.click(screen.getByRole("button", { name: "Tie" }));
    expect(await screen.findByRole("status")).toHaveTextContent(WARNING);
    expect(calls[0].body).toEqual({ reviewGroupId: "g2" });

    await userEvent.click(screen.getByRole("button", { name: "Untie" }));
    expect(await screen.findByLabelText("Review Group to tie")).toBeInTheDocument();
  });

  it("shows the refusal when tying fails", async () => {
    stubFetch({ "PUT /api/frameworks/f1/review-group": () => json({ error: "This Framework is already tied to a Review Group" }, 409) });
    render(<FrameworkReviewGroup frameworkId="f1" isBase={false} groups={groups} initialReviewGroupId={null} canOpenGroup />);
    await userEvent.selectOptions(screen.getByLabelText("Review Group to tie"), "g1");
    await userEvent.click(screen.getByRole("button", { name: "Tie" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already tied");
    expect(screen.getByLabelText("Review Group to tie")).toBeInTheDocument();
  });

  it("shows an error when the request fails to reach the server", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("network"))));
    render(<FrameworkReviewGroup frameworkId="f1" isBase={false} groups={groups} initialReviewGroupId={null} canOpenGroup />);
    await userEvent.selectOptions(screen.getByLabelText("Review Group to tie"), "g1");
    await userEvent.click(screen.getByRole("button", { name: "Tie" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be reached/);
    expect(screen.getByLabelText("Review Group to tie")).toBeInTheDocument();
  });
});
