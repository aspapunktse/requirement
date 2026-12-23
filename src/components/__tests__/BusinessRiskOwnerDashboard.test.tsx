import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessRiskOwnerDashboard } from "../BusinessRiskOwnerDashboard";

const iso = { id: "iso", name: "ISO/IEC 27001", version: "2022" };
const nis2 = { id: "nis2", name: "NIS2", version: "2022" };

const complianceFor = (framework: typeof iso, isBase: boolean) => ({
  framework: { ...framework, isBase },
  met: 6,
  applicable: 9,
  percentage: 66.7,
  bySystem: [
    { systemId: "s1", systemName: "Jira", met: 5, applicable: 6, percentage: 83.3 },
    { systemId: "s2", systemName: "CATIA", met: 1, applicable: 3, percentage: 33.3 },
    { systemId: "s3", systemName: "Unily", met: 0, applicable: 0, percentage: null },
  ],
});

const portfolio = [
  { id: "s1", name: "Jira", vendor: null, status: "ONBOARDED", compliancePercentage: 83.3, requirementsMet: 5, requirementsApplicable: 6, openRiskCount: 0 },
  { id: "s3", name: "Unily", vendor: null, status: "DRAFT", compliancePercentage: null, requirementsMet: 0, requirementsApplicable: 0, openRiskCount: 2 },
];

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
// The Risk appetite roll-up (#636) has its own tests; these ones only need it out of the way.
const EMPTY_ROLLUP = { threshold: 12, businessUnits: [], businessAreas: [], area: null };

describe("BusinessRiskOwnerDashboard compliance copy (#90)", () => {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes("/risk-appetite")) return json(EMPTY_ROLLUP);
    if (url.includes("/compliance")) {
      return json({ compliance: complianceFor(url.includes("frameworkId=nis2") ? nis2 : iso, !url.includes("frameworkId=nis2")) });
    }
    if (url.includes("/portfolio")) return json({ portfolio });
    return json({ risks: [] });
  });

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("with no Framework filter the headline is the base Framework's Requirements met, and says so", async () => {
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[iso, nis2]} />);

    expect(await screen.findByText(/6\/9 applicable Requirements met/)).toBeInTheDocument();
    expect(screen.getByText(/6\/9 applicable Requirements met, pooled across Systems/)).toBeInTheDocument();
    expect(screen.getByText(/ISO\/IEC 27001:2022 \(base Framework: the headline figure when no Framework is selected\)/)).toBeInTheDocument();
    // The old Control-based wording is gone, and so is the "Organizational Requirements aren't counted yet" note (#122).
    expect(screen.queryByText(/mandatory Controls resolved/)).not.toBeInTheDocument();
    expect(screen.queryByText(/aren't counted yet/)).not.toBeInTheDocument();
  });

  it("lists each System's own figure with its Met and applicable counts, an em dash when nothing applies", async () => {
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[iso, nis2]} />);
    await screen.findByText(/6\/9 applicable Requirements met/);

    expect(screen.getByText("83.3% (5/6)")).toBeInTheDocument();
    expect(screen.getByText("33.3% (1/3)")).toBeInTheDocument();
    expect(screen.getByText("— (0/0)")).toBeInTheDocument();
  });

  it("names the filtered Framework instead of the base one when a Framework is selected", async () => {
    const user = userEvent.setup();
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[iso, nis2]} />);
    await screen.findByText(/6\/9 applicable Requirements met/);

    await user.selectOptions(screen.getByLabelText("Filter by Framework"), "nis2");
    await waitFor(() => expect(screen.getByText("NIS2:2022", { selector: "p" })).toBeInTheDocument());
    expect(screen.queryByText(/base Framework: the headline figure/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/business-risk-owner/compliance?frameworkId=nis2");
    expect(fetchMock).toHaveBeenCalledWith("/api/business-risk-owner/portfolio?frameworkId=nis2");
  });

  it("shows each Risk's source and filters the Risks alone by a source tab, with counts (#322, #506)", async () => {
    const adHoc = { id: "r1", title: "Weak passwords", description: "d", severity: "HIGH", likelihood: "LOW", status: "OPEN", source: "AD_HOC", system: { id: "s1", name: "Jira" }, controlAssessment: null };
    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/risk-appetite")) return json(EMPTY_ROLLUP);
      if (url.includes("/compliance")) return json({ compliance: complianceFor(iso, true) });
      if (url.includes("/portfolio")) return json({ portfolio });
      return json({ risks: [adHoc, { ...adHoc, id: "r2", title: "Finding", source: "AUDIT_FINDING" }] });
    });
    const user = userEvent.setup();
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[iso, nis2]} />);
    expect(await screen.findByText("Finding")).toBeInTheDocument();
    expect(screen.getByText("Source: Audit finding")).toBeInTheDocument();

    expect(screen.getByRole("tab", { name: /All sources/ })).toHaveTextContent("2");
    await user.click(screen.getByRole("tab", { name: /Ad hoc/ }));
    expect(screen.getByRole("tab", { name: /Ad hoc/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("Finding")).not.toBeInTheDocument();
    expect(screen.getByText("Weak passwords")).toBeInTheDocument();
    // Arrow keys move along the tabs, taking focus and selection with them.
    await user.keyboard("{ArrowRight}");
    const next = screen.getByRole("tab", { selected: true });
    expect(next).not.toHaveTextContent("Ad hoc");
    expect(next).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: /Ad hoc/ })).toHaveFocus();
  });

  it("puts the Framework's percentage on the portfolio cards", async () => {
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[iso, nis2]} />);
    await screen.findByText(/6\/9 applicable Requirements met/);

    const jira = within(screen.getByRole("link", { name: /Jira/ }));
    expect(jira.getByText(/83\.3% Requirements met/)).toBeInTheDocument();
    const unily = within(screen.getByRole("link", { name: /Unily/ }));
    expect(unily.getByText(/— Requirements met/)).toBeInTheDocument();
    expect(screen.getByText(/Percentages are the share of applicable ISO\/IEC 27001:2022 Requirements met/)).toBeInTheDocument();
  });
});

describe("BusinessRiskOwnerDashboard portfolio status labels (#333)", () => {
  it("shows an Approved System as ATO, under its own group, and the other statuses by their label", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/risk-appetite")) return json(EMPTY_ROLLUP);
        if (url.includes("/compliance")) return json({ compliance: complianceFor(iso, true) });
        if (url.includes("/portfolio")) {
          return json({
            portfolio: [
              { id: "s1", name: "Okta", vendor: null, status: "APPROVED", compliancePercentage: null, requirementsMet: 0, requirementsApplicable: 0, openRiskCount: 0 },
              { id: "s2", name: "Jira", vendor: null, status: "IN_REVIEW", compliancePercentage: null, requirementsMet: 0, requirementsApplicable: 0, openRiskCount: 0 },
            ],
          });
        }
        return json({ risks: [] });
      }),
    );
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[iso, nis2]} />);
    expect(await screen.findByRole("heading", { name: "ATO (1)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "In Review (1)" })).toBeInTheDocument();
    expect(screen.queryByText("APPROVED")).not.toBeInTheDocument();
    expect(screen.queryByText(/Approved/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("BusinessRiskOwnerDashboard layout (#506)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const stub = () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes("/risk-appetite")) return json(EMPTY_ROLLUP);
      if (url.includes("/compliance")) return json({ compliance: complianceFor(url.includes("frameworkId=nis2") ? nis2 : iso, !url.includes("frameworkId=nis2")) });
      if (url.includes("/portfolio")) return json({ portfolio });
      return json({ risks: [] });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("asks the compliance route for each other assigned Framework, within the picked Business Unit", async () => {
    const fetchMock = stub();
    const user = userEvent.setup();
    render(<BusinessRiskOwnerDashboard businessUnits={[{ id: "bu1", name: "Finance" }]} frameworks={[iso, nis2]} />);
    const perFramework = within(await screen.findByRole("list", { name: "Compliance per Framework" }));
    expect(perFramework.getAllByRole("listitem")).toHaveLength(1);
    expect(perFramework.getByText("NIS2:2022")).toBeInTheDocument();
    expect(screen.getByText("Limited to your assigned scope: Finance · ISO/IEC 27001, NIS2")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Filter by Business Unit"), "bu1");
    await screen.findByRole("list", { name: "Compliance per Framework" });
    expect(fetchMock).toHaveBeenCalledWith("/api/business-risk-owner/compliance?businessUnitId=bu1&frameworkId=nis2");
    expect(fetchMock).toHaveBeenCalledWith("/api/business-risk-owner/risks?businessUnitId=bu1");
  });

  it("tells an Admin they see every System", async () => {
    stub();
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[]} unrestricted />);
    expect(screen.getByText("As an Admin you see every System.")).toBeInTheDocument();
    await screen.findByText(/6\/9 applicable Requirements met/);
  });

  it("shows a failed load as an alert and loads again on Try again", async () => {
    let fail = true;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/risk-appetite")) return json(EMPTY_ROLLUP);
        if (url.includes("/compliance")) {
          return fail ? Promise.resolve(new Response(JSON.stringify({ error: "Not assigned to that Framework" }), { status: 403 })) : json({ compliance: complianceFor(iso, true) });
        }
        if (url.includes("/portfolio")) return json({ portfolio });
        return json({ risks: [] });
      }),
    );
    const user = userEvent.setup();
    render(<BusinessRiskOwnerDashboard businessUnits={[]} frameworks={[]} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Not assigned to that Framework");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/6\/9 applicable Requirements met/)).toBeInTheDocument();
  });
});
