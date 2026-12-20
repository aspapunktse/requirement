import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RiskRegisterRow } from "@/lib/risk-register";
import { RiskRegister } from "../RiskRegister";

const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const NOT_RATED = { state: "legacy", inherent: null, residual: null, inProgress: false } as const;
const rated = (inherent: [number, number], residual: [number, number]): RiskRegisterRow["rating"] => ({
  state: "rated",
  inherent: { likelihood: inherent[0], impact: inherent[1] },
  residual: { likelihood: residual[0], impact: residual[1] },
  inProgress: false,
});

const row = (over: Partial<RiskRegisterRow> & { id: string; title: string }): RiskRegisterRow => ({
  system: { id: "s1", name: "Jira" },
  source: "AD_HOC",
  severity: "MEDIUM",
  likelihood: "LOW",
  status: "OPEN",
  owner: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  rating: NOT_RATED,
  breach: null,
  canRate: true,
  ...over,
});

const RUBRIC = { version: 1, likelihood: ["Rare", "Unlikely", "Possible", "Likely", "Almost certain"], impact: ["Negligible", "Minor", "Moderate", "Major", "Severe"] };

const ROWS: RiskRegisterRow[] = [
  row({ id: "r1", title: "Weak passwords", severity: "CRITICAL", owner: { id: "u1", name: "Elena Voss" } }),
  row({ id: "r2", title: "Unpatched server", source: "REQUIREMENT_NONCONFORMANCE", status: "MITIGATED", system: { id: "s2", name: "CATIA" } }),
  row({ id: "r3", title: "Audit gap", source: "AUDIT_FINDING", system: null }),
];

// Appetite 12. r10 is above it (residual 4x4 = 16), r11 within (2x3 = 6), r12 is half rated, r13 is rated but closed.
const APPETITE_ROWS: RiskRegisterRow[] = [
  row({ id: "r10", title: "Card data exposed", rating: rated([5, 5], [4, 4]), breach: { score: 16, threshold: 12 } }),
  row({ id: "r11", title: "Late payroll", rating: rated([4, 3], [2, 3]) }),
  row({ id: "r12", title: "Half rated", rating: { state: "not-rated", inherent: null, residual: null, inProgress: true } }),
  row({ id: "r13", title: "Old closed one", status: "CLOSED", rating: rated([5, 5], [5, 5]) }),
  row({ id: "r14", title: "Old severity only", severity: "HIGH", canRate: false }),
];

const renderRegister = (props: Partial<React.ComponentProps<typeof RiskRegister>> = {}) =>
  render(<RiskRegister rows={ROWS} threshold={12} rubric={RUBRIC} canReadOrganizationRisks initialFilters={{ source: "", status: "", severity: "" }} {...props} />);
const titles = () => within(screen.getByRole("table")).getAllByRole("button").map((button) => button.textContent);

beforeEach(() => {
  replace.mockClear();
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const levels = [1, 2, 3, 4, 5].flatMap((level) => [
  { axis: "LIKELIHOOD", level, label: `L${level}` },
  { axis: "IMPACT", level, label: `I${level}` },
]);
const ratingRow = (over: Record<string, unknown> = {}) => ({
  id: "g1",
  inherentLikelihood: 5,
  inherentImpact: 5,
  residualLikelihood: 4,
  residualImpact: 4,
  treatment: "MITIGATE",
  treatmentDecidedOn: "2026-12-01T00:00:00.000Z",
  ratedAt: "2026-12-02T10:00:00.000Z",
  rubric: { version: 1 },
  actor: { name: "Johan Berg" },
  controls: [{ controlId: "c1", controlCode: "SEC-1" }],
  ...over,
});
const panelBody = (ratings: unknown[]) => ({ ratings, rubric: { version: 1, levels }, controlOptions: [{ id: "c1", code: "SEC-1", title: "Patching" }], appetite: { threshold: 12, breach: null } });
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

describe("the Risk register (#322)", () => {
  it("lists title, System (Organization for a System-less Risk), Risk Source, ratings, appetite, status, owner and opened date", () => {
    renderRegister();
    const table = within(screen.getByRole("table"));
    expect(table.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Risk", "System", "Risk Source", "Inherent", "Residual", "Appetite", "Status", "Owner", "Opened",
    ]);
    const first = within(table.getByRole("button", { name: "Weak passwords" }).closest("tr")!);
    for (const text of ["Jira", "Ad hoc", "Open", "Elena Voss", "2026-11-01", "Legacy · Critical"]) expect(first.getByText(text)).toBeInTheDocument();
    const org = within(table.getByRole("button", { name: "Audit gap" }).closest("tr")!);
    expect(org.getByText("Organization")).toBeInTheDocument();
    expect(org.getByText("Audit finding")).toBeInTheDocument();
    expect(org.getByText("Unassigned")).toBeInTheDocument();
  });

  it("links the picked Risk to where it is managed", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(() => json(panelBody([]))));
    renderRegister();
    await user.click(screen.getByRole("button", { name: "Weak passwords" }));
    expect(screen.getByRole("link", { name: "Open where this Risk is managed" })).toHaveAttribute("href", "/systems/s1#risk-r1");
    await user.click(screen.getByRole("button", { name: "Unpatched server" }));
    expect(screen.getByRole("link", { name: "Open where this Risk is managed" })).toHaveAttribute("href", "/systems/s2#risk-r2");
    await user.click(screen.getByRole("button", { name: "Audit gap" }));
    expect(within(screen.getByRole("heading", { name: "Risk" }).closest("section")!).getByRole("link", { name: "Open where this Risk is managed" })).toHaveAttribute("href", "/risks/organization");
  });

  it("filters by source, status and severity and keeps them in the URL", async () => {
    const user = userEvent.setup();
    renderRegister();
    await user.selectOptions(screen.getByLabelText("Filter by Risk Source"), "REQUIREMENT_NONCONFORMANCE");
    expect(titles()).toEqual(["Unpatched server"]);
    expect(replace).toHaveBeenLastCalledWith("/risks?source=REQUIREMENT_NONCONFORMANCE", { scroll: false });

    await user.selectOptions(screen.getByLabelText("Filter by Risk Source"), "");
    await user.selectOptions(screen.getByLabelText("Filter by status"), "OPEN");
    expect(titles()).toEqual(["Weak passwords", "Audit gap"]);
    await user.selectOptions(screen.getByLabelText("Filter by severity"), "CRITICAL");
    expect(titles()).toEqual(["Weak passwords"]);
    expect(replace).toHaveBeenLastCalledWith("/risks?status=OPEN&severity=CRITICAL", { scroll: false });

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(titles()).toHaveLength(3);
    expect(replace).toHaveBeenLastCalledWith("/risks", { scroll: false });
  });

  it("starts from the filters in the URL and ignores values it doesn't know", () => {
    renderRegister({ initialFilters: { source: "AUDIT_FINDING", status: "bogus", severity: "" } });
    expect(titles()).toEqual(["Audit gap"]);
    expect(screen.getByLabelText("Filter by status")).toHaveValue("");
  });

  it("follows the URL when a navigation changes its filters, such as the header's Risks link dropping them", async () => {
    const user = userEvent.setup();
    const props = { rows: ROWS, threshold: 12, rubric: RUBRIC, canReadOrganizationRisks: true };
    const { rerender } = renderRegister({ initialFilters: { source: "AUDIT_FINDING", status: "", severity: "" } });
    await user.selectOptions(screen.getByLabelText("Filter by severity"), "MEDIUM");
    expect(titles()).toEqual(["Audit gap"]);

    rerender(<RiskRegister {...props} initialFilters={{ source: "", status: "", severity: "" }} />);
    expect(titles()).toHaveLength(3);
    expect(screen.getByLabelText("Filter by Risk Source")).toHaveValue("");
    expect(screen.getByLabelText("Filter by severity")).toHaveValue("");

    rerender(<RiskRegister {...props} initialFilters={{ source: "", status: "MITIGATED", severity: "" }} />);
    expect(titles()).toEqual(["Unpatched server"]);
  });

  it("says so when nothing matches or there are no Risks, and links Organization Risks only to roles that read them", async () => {
    const user = userEvent.setup();
    const { rerender } = renderRegister();
    expect(screen.getByRole("link", { name: "Organization Risks" })).toHaveAttribute("href", "/risks/organization");
    await user.selectOptions(screen.getByLabelText("Filter by Risk Source"), "REQUIREMENT_NONCONFORMANCE");
    await user.selectOptions(screen.getByLabelText("Filter by severity"), "CRITICAL");
    expect(screen.getByText("No Risks match these filters.")).toBeInTheDocument();
    rerender(<RiskRegister rows={[]} threshold={12} rubric={RUBRIC} canReadOrganizationRisks={false} initialFilters={{ source: "", status: "", severity: "" }} />);
    expect(screen.queryByRole("link", { name: "Organization Risks" })).not.toBeInTheDocument();
  });
});

describe("the Risk appetite page (#636)", () => {
  it("shows the appetite and the rubric version, and counts the open Risks by appetite lane", () => {
    renderRegister({ rows: APPETITE_ROWS });
    expect(screen.getByTestId("appetite-chip")).toHaveTextContent("Risk appetite 12 of 25 · rubric version 1");
    const lanes = within(screen.getByRole("region", { name: "Open Risks by appetite" }));
    expect(lanes.getByRole("button", { name: /Above appetite/ })).toHaveTextContent("1");
    expect(lanes.getByRole("button", { name: /Within appetite/ })).toHaveTextContent("1");
    expect(lanes.getByRole("button", { name: /Not rated/ })).toHaveTextContent("1");
    // A closed Risk is in no lane, so the legacy lane counts only r14.
    expect(lanes.getByRole("button", { name: /Legacy assessment/ })).toHaveTextContent("1");
  });

  it("lists breaches first with the breach marker, and shows inherent and residual scores", () => {
    renderRegister({ rows: APPETITE_ROWS });
    expect(titles()[0]).toBe("Card data exposed");
    const breach = within(screen.getByRole("button", { name: "Card data exposed" }).closest("tr")!);
    expect(breach.getByText("Above appetite")).toBeInTheDocument();
    expect(breach.getByText("25")).toBeInTheDocument();
    expect(breach.getByText("16")).toBeInTheDocument();
    const within12 = within(screen.getByRole("button", { name: "Late payroll" }).closest("tr")!);
    expect(within12.getByText("Within appetite")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: "Half rated" }).closest("tr")!).getByText("Not rated", { selector: "span:not(.muted)" })).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: "Old closed one" }).closest("tr")!).getByText("Not open")).toBeInTheDocument();
  });

  it("filters the register by an appetite lane", async () => {
    const user = userEvent.setup();
    renderRegister({ rows: APPETITE_ROWS });
    const lanes = within(screen.getByRole("region", { name: "Open Risks by appetite" }));
    await user.click(lanes.getByRole("button", { name: /Above appetite/ }));
    expect(titles()).toEqual(["Card data exposed"]);
    expect(lanes.getByRole("button", { name: /Above appetite/ })).toHaveAttribute("aria-pressed", "true");
    await user.click(lanes.getByRole("button", { name: /Above appetite/ }));
    expect(titles()).toHaveLength(5);
  });

  it("puts rated open Risks on the heat map, hatches cells above the appetite and filters by a cell", async () => {
    const user = userEvent.setup();
    renderRegister({ rows: APPETITE_ROWS });
    const map = within(screen.getByRole("group", { name: "Likelihood by impact" }));
    const over = map.getByRole("button", { name: "Likelihood 4, impact 4, score 16, 1 Risk, above the appetite" });
    expect(over).toHaveClass("over");
    // Residual by default: the 2x3 = 6 cell holds r11. The closed Risk at 5x5 is not on the map.
    expect(map.getByRole("button", { name: "Likelihood 2, impact 3, score 6, 1 Risk" })).toBeInTheDocument();
    expect(map.getByRole("button", { name: "Likelihood 5, impact 5, score 25, 0 Risks, above the appetite" })).toBeInTheDocument();
    expect(map.getByText("Rare")).toBeInTheDocument();
    await user.click(over);
    expect(titles()).toEqual(["Card data exposed"]);
    await user.click(over);
    expect(titles()).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "Inherent" }));
    expect(map.getByRole("button", { name: "Likelihood 5, impact 5, score 25, 1 Risk, above the appetite" })).toBeInTheDocument();
    expect(map.getByRole("button", { name: "Likelihood 4, impact 3, score 12, 1 Risk" })).toBeInTheDocument();
  });

  it("opens a Risk's rating with its history, the breach note and the rating form for someone who may rate", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(() => json(panelBody([ratingRow()])));
    vi.stubGlobal("fetch", fetchMock);
    renderRegister({ rows: APPETITE_ROWS });
    await user.click(screen.getByRole("button", { name: "Card data exposed" }));
    expect(fetchMock).toHaveBeenCalledWith("/api/systems/s1/risks/r10/ratings");
    expect(await screen.findByRole("list", { name: "Rating history" })).toHaveTextContent("Johan Berg");
    expect(screen.getByRole("list", { name: "Rating history" })).toHaveTextContent("Controls: SEC-1");
    expect(screen.getByRole("status")).toHaveTextContent("Appetite breach: above risk appetite (residual 16, appetite 12)");
    expect(screen.getByRole("form", { name: "Rate this Risk" })).toBeInTheDocument();
  });

  it("reads the page again after a rating is saved", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => (init?.method === "POST" ? json({ rating: ratingRow() }, 201) : json(panelBody([]))));
    vi.stubGlobal("fetch", fetchMock);
    renderRegister({ rows: APPETITE_ROWS });
    await user.click(screen.getByRole("button", { name: "Card data exposed" }));
    await user.click(await screen.findByRole("button", { name: "Save rating" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
  });

  it("shows no rating form to someone who may not rate, and reads an Organization Risk through its own route", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(() => json(panelBody([])));
    vi.stubGlobal("fetch", fetchMock);
    renderRegister({ rows: [...APPETITE_ROWS, row({ id: "r20", title: "Org gap", system: null, canRate: false })] });
    await user.click(screen.getByRole("button", { name: "Old severity only" }));
    expect(await screen.findByText(/Legacy assessment: not yet rated/)).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Rate this Risk" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Org gap" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/risks/r20/ratings"));
  });

  it("has a loading state and an error state with a retry for the rating", async () => {
    const user = userEvent.setup();
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(() => (++calls === 1 ? json({ error: "x" }, 500) : json(panelBody([])))));
    renderRegister({ rows: APPETITE_ROWS });
    await user.click(screen.getByRole("button", { name: "Late payroll" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load the rating");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Legacy assessment: not yet rated/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
