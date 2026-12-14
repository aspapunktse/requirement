// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LegacyVendors } from "../LegacyVendors";
import { groupLegacySystems } from "@/lib/legacy-vendors";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const report = groupLegacySystems(
  [
    { id: "s1", name: "CRM", status: "ONBOARDED", vendor: "Acme", vendorWebsiteUrl: "https://acme.example", vendorTrustUrl: null },
    { id: "s2", name: "Billing", status: "ONBOARDED", vendor: "ACME", vendorWebsiteUrl: "https://acme.eu", vendorTrustUrl: null },
  ],
  [{ id: "v1", name: "Acme", websiteUrl: null, retired: false }],
);
const vendors = [{ id: "v1", name: "Acme" }];

describe("LegacyVendors", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    refresh.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says so when nothing is left", () => {
    render(<LegacyVendors report={{ groups: [], systemCount: 0, linkableCount: 0 }} vendors={[]} />);
    expect(screen.getByText("No legacy vendor rows are left to link.")).toBeTruthy();
  });

  it("shows the conflict, links only the ticked Systems after a confirmation and refreshes", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ linked: 1 }), { status: 200 }));
    const user = userEvent.setup();
    render(<LegacyVendors report={report} vendors={vendors} />);
    expect(screen.getByText(/Conflicting websites/)).toBeTruthy();
    await user.click(screen.getByLabelText("Link Billing"));
    await user.click(screen.getByRole("button", { name: "Link selected Systems" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ systemIds: ["s1"], vendorId: "v1" });
  });

  it("shows the server's likely matches when creating and offers create anyway", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "x", matches: [{ id: "v9", name: "Acmee", retired: true, match: "close" }] }), { status: 409 }));
    const user = userEvent.setup();
    render(<LegacyVendors report={report} vendors={[]} />);
    await user.click(screen.getByRole("button", { name: "A new Vendor" }));
    await user.click(screen.getByRole("button", { name: "Link selected Systems" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText(/Acmee \(close spelling, retired\)/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /create it anyway/ })).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows an error from the server and keeps the list", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "\"CRM\" is already linked to a Vendor" }), { status: 409 }));
    const user = userEvent.setup();
    render(<LegacyVendors report={report} vendors={vendors} />);
    await user.click(screen.getByRole("button", { name: "Link selected Systems" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect((await screen.findByRole("alert")).textContent).toContain("already linked");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("ticks every remaining System again when the report reloads after a split", () => {
    const three = groupLegacySystems(
      [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Sys ${n}`, status: "ONBOARDED" as const, vendor: "Acme", vendorWebsiteUrl: null, vendorTrustUrl: null })),
      [],
    );
    const { rerender } = render(<LegacyVendors report={three} vendors={vendors} />);
    return userEvent.setup().click(screen.getByLabelText("Link Sys 1")).then(() => {
      expect(screen.getByText(/Link 2 selected Systems/)).toBeTruthy();
      const remaining = { groups: [{ ...three.groups[0], systems: [three.groups[0].systems[0]] }], systemCount: 1, linkableCount: 1 };
      rerender(<LegacyVendors report={remaining} vendors={vendors} />);
      expect(screen.getByText(/Link 1 selected System\b/)).toBeTruthy();
      expect((screen.getByLabelText("Link Sys 1") as HTMLInputElement).checked).toBe(true);
    });
  });

  it("defaults the URL to the first legacy value, keeps None as a choice, and marks the chosen target", async () => {
    const user = userEvent.setup();
    render(<LegacyVendors report={report} vendors={vendors} />);
    expect(screen.getByRole("button", { name: "An existing Vendor" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "A new Vendor" }));
    expect(screen.getByRole("button", { name: "A new Vendor" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "An existing Vendor" }).getAttribute("aria-pressed")).toBe("false");
    expect((screen.getByLabelText("Vendor website: choose from the legacy values") as HTMLSelectElement).value).toBe("https://acme.eu");
    expect((screen.getAllByPlaceholderText("https://")[0] as HTMLInputElement).value).toBe("https://acme.eu");
    await user.selectOptions(screen.getByLabelText("Vendor website: choose from the legacy values"), "");
    expect(screen.getAllByPlaceholderText("https://")[0]).toHaveProperty("value", "");
  });

  it("lists a closed System as read-only: unticked, disabled and not counted", () => {
    const withClosed = groupLegacySystems(
      [
        { id: "k1", name: "Open", status: "ONBOARDED", vendor: "Zed", vendorWebsiteUrl: null, vendorTrustUrl: null },
        { id: "k2", name: "Shut", status: "REJECTED", closed: true, vendor: "Zed", vendorWebsiteUrl: null, vendorTrustUrl: null },
      ],
      [],
    );
    render(<LegacyVendors report={withClosed} vendors={vendors} />);
    const box = screen.getByLabelText("Link Shut") as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(box.disabled).toBe(true);
    expect(screen.getByText(/Evaluation closed: read-only/)).toBeTruthy();
    expect(screen.getByText(/Link 1 selected System\b/)).toBeTruthy();
    expect(screen.getByText(/1 can be linked/)).toBeTruthy();
  });
});
