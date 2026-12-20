import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RiskAppetiteRollup } from "../RiskAppetiteRollup";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const unit = (id: string, name: string, rated: number, notRated: number, inBreach: number) => ({
  id,
  name,
  rated,
  notRated,
  inBreach,
  systems: [{ id: `${id}-s`, name: `${name} System`, rated, notRated, inBreach }],
});
const UNITS = [unit("u1", "Finance", 3, 2, 2), unit("u2", "Retail", 1, 0, 0)];
const base = { threshold: 12, businessUnits: UNITS, businessAreas: [], area: null };
const AREA = {
  id: "a1",
  name: "Commerce",
  units: [unit("u1", "Finance", 3, 2, 2), unit("u3", "Webshop", 1, 1, 1)],
  total: { rated: 3, notRated: 2, inBreach: 2, systemCount: 2 },
};
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RiskAppetiteRollup (#636)", () => {
  it("shows a loading state, then a card per Business Unit with its above-appetite, rated and not rated counts", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json(base)));
    render(<RiskAppetiteRollup />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    const finance = within(await screen.findByRole("listitem", { name: "Business Unit Finance" }));
    expect(finance.getByText("above appetite").previousElementSibling).toHaveTextContent("2");
    expect(finance.getByText("rated").previousElementSibling).toHaveTextContent("3");
    expect(finance.getByText("not rated").previousElementSibling).toHaveTextContent("2");
    expect(finance.getByRole("img")).toHaveAccessibleName("1 within appetite, 2 not rated, 2 above appetite");
    expect(screen.getByText(/Risk appetite 12 of 25/)).toBeInTheDocument();
    expect(screen.getByRole("listitem", { name: "Business Unit Retail" })).toBeInTheDocument();
    // The Systems of a unit are listed under it, each linking to its page.
    expect(finance.getByRole("link", { name: "Finance System" })).toHaveAttribute("href", "/systems/u1-s");
  });

  it("offers no Business Area view to someone with no Business Area", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json(base)));
    render(<RiskAppetiteRollup />);
    await screen.findByRole("listitem", { name: "Business Unit Finance" });
    expect(screen.queryByRole("button", { name: "Business Area" })).toBeNull();
  });

  it("narrows to the Business Unit picked in the dashboard's filter", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json(base)));
    render(<RiskAppetiteRollup businessUnitId="u2" />);
    await screen.findByRole("listitem", { name: "Business Unit Retail" });
    expect(screen.queryByRole("listitem", { name: "Business Unit Finance" })).toBeNull();
  });

  it("says so when the portfolio has no Business Units", async () => {
    vi.stubGlobal("fetch", vi.fn(() => json({ ...base, businessUnits: [] })));
    render(<RiskAppetiteRollup />);
    expect(await screen.findByText("No Business Units in your portfolio.")).toBeInTheDocument();
  });

  it("switches to the Business Area: a total over its Systems with the one-line note, and a card per unit", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetchMock = vi.fn((url: string) =>
      url.includes("businessAreaId=a1")
        ? gate.then(() => json({ ...base, businessAreas: [{ id: "a1", name: "Commerce" }], area: AREA }))
        : json({ ...base, businessAreas: [{ id: "a1", name: "Commerce" }] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<RiskAppetiteRollup />);
    await user.click(await screen.findByRole("button", { name: "Business Area" }));
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    release();
    const total = within(await screen.findByLabelText("Business Area Commerce total"));
    expect(total.getByText("rated").previousElementSibling).toHaveTextContent("3");
    expect(total.getByText(/counts each System once, so it can be less than the sum of the Business Units below/)).toBeInTheDocument();
    expect(total.getByText(/2 Systems/)).toBeInTheDocument();
    expect(screen.getByRole("listitem", { name: "Business Unit Webshop" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/business-risk-owner/risk-appetite?businessAreaId=a1");

    await user.click(screen.getByRole("button", { name: "Business Units" }));
    expect(await screen.findByRole("listitem", { name: "Business Unit Retail" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Business Area Commerce total")).toBeNull();
  });

  it("lets someone with several Business Areas pick between them", async () => {
    const areas = [{ id: "a1", name: "Commerce" }, { id: "a2", name: "Operations" }];
    const fetchMock = vi.fn((url: string) => json(url.includes("a2") ? { ...base, businessAreas: areas, area: { ...AREA, id: "a2", name: "Operations", units: [], total: { rated: 0, notRated: 0, inBreach: 0, systemCount: 0 } } } : { ...base, businessAreas: areas, area: url.includes("a1") ? AREA : null }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<RiskAppetiteRollup />);
    await user.click(await screen.findByRole("button", { name: "Business Area" }));
    await screen.findByLabelText("Business Area Commerce total");
    await user.selectOptions(screen.getByLabelText("Business Area"), "a2");
    expect(await screen.findByLabelText("Business Area Operations total")).toBeInTheDocument();
    expect(screen.getByText("This Business Area has no Business Units yet.")).toBeInTheDocument();
  });

  it("shows an error state, with a way to try again, when the figures can't be loaded", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(() => (++calls === 1 ? json({ error: "Not assigned to that Business Area" }, 403) : json(base))));
    const user = userEvent.setup();
    render(<RiskAppetiteRollup />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Not assigned to that Business Area");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("listitem", { name: "Business Unit Finance" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("falls back to a plain message when the request itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError(""))));
    render(<RiskAppetiteRollup />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Failed to load the Risk appetite figures"));
  });
});
