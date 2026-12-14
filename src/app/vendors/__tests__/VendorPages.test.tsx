import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VendorListItem, VendorProfile } from "@/lib/vendors";
import { VendorRegister } from "../VendorRegister";
import { VendorProfileView } from "../[id]/VendorProfileView";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn(() => respond({ vendor: {} }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const view = (over: Partial<VendorListItem>): VendorListItem => ({ id: "v1", name: "Acme Cloud", websiteUrl: "https://acme.example", trustUrl: null, retired: false, retiredAt: null, retiredReason: null, retiredByName: null, systemCount: 2, ...over });

describe("VendorRegister", () => {
  const vendors = [view({}), view({ id: "v2", name: "Beta Systems", websiteUrl: null, systemCount: 0 }), view({ id: "v3", name: "Old Corp", retired: true, systemCount: 1 })];

  it("lists the active Vendors with their visible System counts, and links each to its profile", () => {
    render(<VendorRegister vendors={vendors} canCreate={false} />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(["Acme Cloudhttps://acme.exampleActive2", "Beta SystemsNot setActive0"]);
    expect(screen.getByRole("link", { name: "Acme Cloud" })).toHaveAttribute("href", "/vendors/v1");
    expect(screen.queryByRole("button", { name: "Add a Vendor" })).not.toBeInTheDocument();
  });

  it("filters by status and searches names ignoring case and punctuation", async () => {
    const user = userEvent.setup();
    render(<VendorRegister vendors={vendors} canCreate />);
    await user.click(screen.getByRole("button", { name: "Retired (1)" }));
    expect(screen.getByRole("link", { name: "Old Corp" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Acme Cloud" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.type(screen.getByRole("searchbox", { name: "Search Vendors" }), "ACME-cloud");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    await user.clear(screen.getByRole("searchbox", { name: "Search Vendors" }));
    await user.type(screen.getByRole("searchbox", { name: "Search Vendors" }), "zzz");
    expect(screen.getByText("No Vendor matches.")).toBeInTheDocument();
  });

  it("adds a Vendor through the shared form and refreshes the list", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(() => respond({ vendor: { id: "v9", name: "Gamma" } }, 201));
    render(<VendorRegister vendors={[]} canCreate />);
    expect(screen.getByText("No Vendors yet.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add a Vendor" }));
    await user.type(screen.getByLabelText("Vendor name"), "Gamma");
    await user.click(screen.getByRole("button", { name: "Add Vendor" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});

const profile = (over: Partial<VendorProfile> = {}): VendorProfile => ({
  vendor: view({}),
  createdAt: "2026-12-01T00:00:00.000Z",
  createdByName: "Ada",
  systems: [{ id: "s1", name: "Payroll", status: "ONBOARDED", sensitivityLevel: 3, sensitivityLabel: "Confidential", movesWithDuplicate: true }],
  systemCount: 1,
  statusCounts: { ONBOARDED: 1 },
  contracts: [],
  history: [{ id: "h1", kind: "CREATED", detail: 'Created the Vendor "Acme Cloud"', who: "Ada", at: "2026-12-01T10:00:00.000Z" }],
  ...over,
});

describe("VendorProfileView", () => {
  it("shows the Systems the viewer can see with status and level, the count and the history, and no curation to a non-curator", () => {
    render(<VendorProfileView profile={profile()} canCurate={false} />);
    expect(screen.getByRole("heading", { name: "Acme Cloud" })).toBeInTheDocument();
    expect(screen.getByText(/Linked to 1 System you can see/)).toBeInTheDocument();
    const systems = within(screen.getByRole("region", { name: /Systems/ }));
    expect(systems.getByRole("link", { name: "Payroll" })).toHaveAttribute("href", "/systems/s1");
    expect(systems.getByText("Confidential")).toBeInTheDocument();
    expect(screen.getByText(/Created the Vendor/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retire" })).not.toBeInTheDocument();
  });

  it("says so when no linked System is visible", () => {
    render(<VendorProfileView profile={profile({ systems: [], systemCount: 0, statusCounts: {} })} canCurate={false} />);
    expect(screen.getByText("No Systems you can see are linked to this Vendor.")).toBeInTheDocument();
  });

  it("lets a curator edit, then sends only a PATCH with the new values", async () => {
    const user = userEvent.setup();
    render(<VendorProfileView profile={profile()} canCurate />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByLabelText("Vendor name"));
    await user.type(screen.getByLabelText("Vendor name"), "Acme Corp");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/vendors/v1", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ name: "Acme Corp", websiteUrl: "https://acme.example", trustUrl: null }) }));
  });

  it("drops a cancelled draft: reopening Edit starts from the saved values", async () => {
    const user = userEvent.setup();
    render(<VendorProfileView profile={profile()} canCurate />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByLabelText("Vendor name"));
    await user.type(screen.getByLabelText("Vendor name"), "Renamed by mistake");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Vendor name")).toHaveValue("Acme Cloud");
    await user.clear(screen.getByLabelText("Vendor website"));
    await user.type(screen.getByLabelText("Vendor website"), "https://new.example");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/vendors/v1", expect.objectContaining({ body: JSON.stringify({ name: "Acme Cloud", websiteUrl: "https://new.example", trustUrl: null }) }));
  });

  it("holds Retire until a reason is given, then posts it", async () => {
    const user = userEvent.setup();
    render(<VendorProfileView profile={profile()} canCurate />);
    expect(screen.getByRole("button", { name: "Retire" })).toBeDisabled();
    await user.type(screen.getByLabelText("Reason for retiring"), "Contract ended");
    await user.click(screen.getByRole("button", { name: "Retire" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/vendors/v1/status", expect.objectContaining({ method: "POST", body: JSON.stringify({ status: "RETIRED", reason: "Contract ended" }) }));
  });

  it("offers Reactivate on a retired Vendor and shows the retirement reason", async () => {
    const user = userEvent.setup();
    render(<VendorProfileView profile={profile({ vendor: view({ retired: true, retiredReason: "Contract ended", retiredByName: "Ada" }) })} canCurate />);
    expect(screen.getByText(/Contract ended \(Ada\)/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Reason for reactivating"), "Renewed");
    await user.click(screen.getByRole("button", { name: "Reactivate" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/vendors/v1/status", expect.objectContaining({ body: JSON.stringify({ status: "ACTIVE", reason: "Renewed" }) })));
  });

  it("previews what moves and what stays, then posts the duplicate with the chosen Vendor and reason", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((url: string) =>
      url.startsWith("/api/vendors?") ? respond({ vendors: [{ id: "v1", name: "Acme Cloud" }, { id: "v2", name: "Beta Systems" }] }) : respond({ target: { name: "Beta Systems" }, movedCount: 1, stayedCount: 1 }),
    );
    const systems = [
      { id: "s1", name: "Payroll", status: "ONBOARDED" as const, sensitivityLevel: 3, sensitivityLabel: "Confidential", movesWithDuplicate: true },
      { id: "s2", name: "Archive", status: "ONBOARDED" as const, sensitivityLevel: null, sensitivityLabel: null, movesWithDuplicate: false },
    ];
    render(<VendorProfileView profile={profile({ systems, systemCount: 2 })} canCurate />);
    await user.click(screen.getByRole("button", { name: "Mark as duplicate of…" }));
    const picker = await screen.findByLabelText("Vendor to keep");
    await waitFor(() => expect(within(picker).getAllByRole("option")).toHaveLength(2)); // placeholder + Beta only, not itself
    expect(screen.getByText(/Moves to the kept Vendor \(1 you can see\): Payroll/)).toBeInTheDocument();
    expect(screen.getByText(/Stays on this Vendor \(1 you can see\): Archive/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Reason for retiring this duplicate" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Vendor to keep" })).toBe(picker);
    const confirm = screen.getByRole("button", { name: "Move Systems and retire" });
    expect(confirm).toBeDisabled();
    await user.selectOptions(picker, "v2");
    await user.type(screen.getByLabelText("Reason for retiring this duplicate"), "Same supplier");
    await user.click(confirm);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/vendors/v1/duplicate", expect.objectContaining({ method: "POST", body: JSON.stringify({ targetVendorId: "v2", reason: "Same supplier" }) }));
    expect(screen.getByRole("status")).toHaveTextContent("1 System moved, 1 stayed");
  });

  it("offers no duplicate action to a non-curator or on a retired Vendor", () => {
    const { unmount } = render(<VendorProfileView profile={profile()} canCurate={false} />);
    expect(screen.queryByRole("button", { name: "Mark as duplicate of…" })).not.toBeInTheDocument();
    unmount();
    render(<VendorProfileView profile={profile({ vendor: view({ retired: true }) })} canCurate />);
    expect(screen.queryByRole("button", { name: "Mark as duplicate of…" })).not.toBeInTheDocument();
  });

  it("shows the server's refusal and does not refresh", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(() => respond({ error: "The Vendor is already retired" }, 409));
    render(<VendorProfileView profile={profile()} canCurate />);
    await user.type(screen.getByLabelText("Reason for retiring"), "x");
    await user.click(screen.getByRole("button", { name: "Retire" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already retired");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("VendorProfileView contracts", () => {
  it("shows each System's renewal date, notice months and deadline, with Unknown for what is missing", () => {
    const contracts = [
      { systemId: "s1", systemName: "Payroll", renewalDate: "2027-05-31", noticePeriodMonths: 3, noticeDeadline: "2027-02-28" },
      { systemId: "s2", systemName: "Chat", renewalDate: "2027-09-30", noticePeriodMonths: 1, noticeDeadline: "2027-08-30" },
      { systemId: "s3", systemName: "Wiki", renewalDate: null, noticePeriodMonths: null, noticeDeadline: null },
    ];
    render(<VendorProfileView profile={profile({ contracts })} canCurate={false} />);
    const section = within(screen.getByRole("region", { name: "Contracts" }));
    expect(section.getAllByRole("row").slice(1).map((r) => r.textContent)).toEqual([
      "Payroll31 May 20273 months28 Feb 2027",
      "Chat30 Sep 20271 month30 Aug 2027",
      "WikiUnknownUnknownUnknown",
    ]);
    expect(section.getByRole("link", { name: "Wiki" })).toHaveAttribute("href", "/systems/s3");
  });

  it("says so in one line when there are no Systems to show", () => {
    render(<VendorProfileView profile={profile({ contracts: [] })} canCurate={false} />);
    expect(within(screen.getByRole("region", { name: "Contracts" })).getByText("No Systems to show contract dates for.")).toBeInTheDocument();
  });
});
