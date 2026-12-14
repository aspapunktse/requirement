import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VendorPicker, type PickedVendor } from "../VendorPicker";

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const VENDORS = [
  { id: "v-acme", name: "Acme Cloud", websiteUrl: "https://acme.example", trustUrl: null, retired: false, systemCount: 2 },
  { id: "v-beta", name: "Beta Systems", websiteUrl: null, trustUrl: null, retired: false, systemCount: 0 },
];

let fetchMock: ReturnType<typeof vi.fn>;
let postResponses: Array<() => Promise<Response>>;

beforeEach(() => {
  postResponses = [];
  fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/vendors?status=active" && !init?.method) return respond({ vendors: VENDORS });
    if (url === "/api/vendors" && init?.method === "POST") return (postResponses.shift() ?? (() => respond({ error: "none queued" }, 500)))();
    throw new Error(`Unexpected fetch: ${init?.method ?? "GET"} ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const posted = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(init.body));

function setup(props: Partial<React.ComponentProps<typeof VendorPicker>> = {}) {
  const onChange = vi.fn();
  render(<VendorPicker value={null} onChange={onChange} {...props} />);
  return onChange;
}

describe("VendorPicker", () => {
  it("lists the active Vendors and reports the pick, or none", async () => {
    const onChange = setup();
    const select = await screen.findByRole("combobox", { name: "Vendor" });
    await waitFor(() => expect(select).toBeEnabled());
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["No Vendor", "Acme Cloud", "Beta Systems"]);
    await userEvent.selectOptions(select, "Beta Systems");
    expect(onChange).toHaveBeenCalledWith({ id: "v-beta", name: "Beta Systems" });
    await userEvent.selectOptions(select, "");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("says so when the Vendors can't be loaded", async () => {
    fetchMock.mockImplementation(() => respond({ error: "Boom" }, 500));
    setup();
    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");
  });

  it("keeps showing the Vendor a System is linked to when it has been retired, marked as retired", async () => {
    setup({ value: { id: "v-old", name: "Old Corp", retired: true } });
    const select = await screen.findByRole("combobox", { name: "Vendor" });
    expect(select).toHaveValue("v-old");
    expect(within(select).getByRole("option", { name: "Old Corp (retired)" })).toBeInTheDocument();
    expect(screen.getByText(/This Vendor is retired/)).toBeInTheDocument();
  });

  it("offers no way to add a Vendor unless canCreate", async () => {
    setup();
    await screen.findByRole("combobox", { name: "Vendor" });
    expect(screen.queryByRole("button", { name: /Add a Vendor/ })).not.toBeInTheDocument();
  });

  it("adds a Vendor inline with a name and optional URLs, and picks it", async () => {
    postResponses.push(() => respond({ vendor: { id: "v-new", name: "Gamma Ltd", websiteUrl: "https://gamma.example", trustUrl: null, retired: false } }, 201));
    const onChange = setup({ canCreate: true });
    await userEvent.click(await screen.findByRole("button", { name: /Add a Vendor/ }));
    await userEvent.type(screen.getByLabelText("Vendor name"), "Gamma Ltd");
    await userEvent.type(screen.getByLabelText("Vendor website (optional)"), "https://gamma.example");
    await userEvent.click(screen.getByRole("button", { name: "Add Vendor" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ id: "v-new", name: "Gamma Ltd" }));
    expect(posted()).toEqual([{ name: "Gamma Ltd", websiteUrl: "https://gamma.example", createAnyway: false }]);
    expect(screen.queryByLabelText("Vendor name")).not.toBeInTheDocument();
  });

  it("shows the likely matches on a 409, lets the User use one, and never offers a retired one", async () => {
    postResponses.push(() =>
      respond(
        { error: "similar", matches: [{ id: "v-acme", name: "Acme Cloud", websiteUrl: null, retired: false, match: "close" }, { id: "v-gone", name: "Acme Cloud Old", websiteUrl: null, retired: true, match: "contains" }] },
        409,
      ),
    );
    const onChange = setup({ canCreate: true });
    await userEvent.click(await screen.findByRole("button", { name: /Add a Vendor/ }));
    await userEvent.type(screen.getByLabelText("Vendor name"), "Acme Clod");
    await userEvent.click(screen.getByRole("button", { name: "Add Vendor" }));
    const group = await screen.findByRole("group", { name: "Likely matches" });
    expect(within(group).getByText(/close spelling/)).toBeInTheDocument();
    expect(within(group).getByText(/Can't be used/)).toBeInTheDocument();
    expect(within(group).getAllByRole("button", { name: /^Use / })).toHaveLength(1);
    await userEvent.click(within(group).getByRole("button", { name: "Use Acme Cloud" }));
    expect(onChange).toHaveBeenCalledWith({ id: "v-acme", name: "Acme Cloud" });
    expect(posted()).toHaveLength(1);
  });

  it("creates a distinct Vendor anyway after the prompt, sending createAnyway", async () => {
    postResponses.push(() => respond({ error: "similar", matches: [{ id: "v-acme", name: "Acme Cloud", websiteUrl: null, retired: false, match: "same" }] }, 409));
    postResponses.push(() => respond({ vendor: { id: "v-two", name: "Acme Cloud", websiteUrl: null, trustUrl: null, retired: false } }, 201));
    const onChange = setup({ canCreate: true });
    await userEvent.click(await screen.findByRole("button", { name: /Add a Vendor/ }));
    await userEvent.type(screen.getByLabelText("Vendor name"), "Acme Cloud");
    await userEvent.click(screen.getByRole("button", { name: "Add Vendor" }));
    await userEvent.click(await screen.findByRole("button", { name: /create it anyway/ }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ id: "v-two", name: "Acme Cloud" }));
    expect(posted().map((body) => body.createAnyway)).toEqual([false, true]);
  });

  it("shows the server's refusal and keeps the form", async () => {
    postResponses.push(() => respond({ error: "Vendor website must be a web address" }, 400));
    const onChange = setup({ canCreate: true });
    await userEvent.click(await screen.findByRole("button", { name: /Add a Vendor/ }));
    await userEvent.type(screen.getByLabelText("Vendor name"), "Delta");
    await userEvent.click(screen.getByRole("button", { name: "Add Vendor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Vendor website must be a web address");
    expect(screen.getByLabelText("Vendor name")).toHaveValue("Delta");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables everything while disabled", async () => {
    setup({ canCreate: true, disabled: true, value: { id: "v-acme", name: "Acme Cloud" } as PickedVendor });
    expect(await screen.findByRole("combobox", { name: "Vendor" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Add a Vendor/ })).toBeDisabled();
  });
});
