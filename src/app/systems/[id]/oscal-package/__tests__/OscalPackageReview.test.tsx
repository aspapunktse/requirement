import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OscalPackage } from "@/lib/oscal/package-builder";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { OscalPackageReview } from "../OscalPackageReview";
import { buildReviewModel, buildReviewNotes, type PoamReview, type ReviewRow } from "../review-model";

afterEach(cleanup);

const NS = "https://github.com/aspapunktse/requirement/ns/oscal";
const GAP = "No implementation description recorded.";
const prop = (value: string) => ({ name: "control-assessment-status", ns: NS, value });
const app = (name: string, value: string) => ({ name, ns: NS, value });

const pkg = {
  catalog: {
    catalog: {
      controls: [
        { id: "a-5-15", title: "Access control", props: [{ name: "label", value: "A.5.15" }] },
        { id: "a-8-2", title: "Privileged access", props: [{ name: "label", value: "A.8.2" }] },
        { id: "a-8-9", title: "Configuration management", props: [{ name: "label", value: "A.8.9" }] },
        { id: "a-5-1", title: "Policies", props: [{ name: "label", value: "A.5.1" }] },
      ],
    },
  },
  profile: {},
  ssp: {
    "system-security-plan": {
      metadata: { "last-modified": "2026-11-24T10:00:00.000Z", version: "unreleased", "document-ids": [{ scheme: `${NS}/document-id`, identifier: "11111111-1111-5111-8111-111111111111" }] },
      "system-characteristics": { "system-name": "Test Payroll", status: { state: "operational" } },
      "system-implementation": {
        components: [
          { uuid: "c-system", title: "Test Payroll" },
          { uuid: "c-provider", title: "Test Hosting Provider", type: "service" },
          { uuid: "c-shared", title: "Test Shared Provider", type: "service" },
        ],
      },
      "control-implementation": {
        "implemented-requirements": [
          {
            uuid: "req-1",
            "control-id": "a-5-15",
            "by-components": [
              { "component-uuid": "c-system", description: "Roles are reviewed quarterly.", props: [prop("FULFILLED")], "implementation-status": { state: "implemented" } },
              { "component-uuid": "c-provider", description: "Hosting access is managed by the Provider.", props: [prop("IN_PROGRESS")], "implementation-status": { state: "partial" } },
            ],
          },
          {
            uuid: "req-3",
            "control-id": "a-8-9",
            props: [app("effective-status", "IN_PROGRESS"), app("effective-source", "SYSTEM")],
            "by-components": [
              { "component-uuid": "c-shared", description: GAP, props: [app("provider-status", "FULFILLED")], "implementation-status": { state: "implemented" }, inherited: [{ "provided-uuid": "p-1" }] },
              { "component-uuid": "c-system", description: "Customer responsibility: configure the tenant.", props: [prop("IN_PROGRESS")], "implementation-status": { state: "partial" }, satisfied: [{ "responsibility-uuid": "r-1" }] },
            ],
          },
          {
            uuid: "req-4",
            "control-id": "a-5-1",
            props: [app("effective-status", "WAIVED"), app("effective-source", "SYSTEM"), app("overrides-inherited", "true")],
            "by-components": [{ "component-uuid": "c-system", description: GAP, props: [prop("WAIVED"), app("risk", "risk-uuid-1")] }],
          },
          { uuid: "req-2", "control-id": "a-8-2", "by-components": [{ "component-uuid": "c-system", description: GAP, props: [prop("NOT_STARTED")] }] },
        ],
      },
    },
  },
} as unknown as OscalPackage;

describe("the OSCAL Package review page (#445)", () => {
  const control = (code: string) => screen.getByRole("article", { name: code });

  it("shows the System, its state and version, the generation time, the document id and the download and Requirements links", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    expect(screen.getByRole("heading", { level: 1, name: "OSCAL Package review" })).toBeInTheDocument();
    expect(screen.getByText("Test Payroll · operational · version unreleased")).toBeInTheDocument();
    expect(screen.getByText("2026-11-24T10:00:00.000Z")).toBeInTheDocument();
    expect(screen.getByText("11111111-1111-5111-8111-111111111111").closest(".op-ids")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Download this OSCAL Package" })).toHaveAttribute("href", "/api/systems/s1/oscal-package");
    expect(screen.getByRole("link", { name: "System's Requirements" })).toHaveAttribute("href", "/systems/s1#requirements");
    expect(screen.getByRole("button", { name: "Print / Save as PDF" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Show identifiers" })).not.toBeChecked();
    expect(screen.getByText(/See what an auditor will receive/)).toBeInTheDocument();
  });

  it("speaks to the Internal Auditor in its own lede", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} auditor />);
    expect(screen.getByText(/Read it the way you would test it/)).toBeInTheDocument();
  });

  it("lists what is in the package, and says what is not", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const card = screen.getByRole("region", { name: "What is in the package" });
    expect(card).toHaveTextContent("Covers 4 Controls");
    expect(card).toHaveTextContent("The Organization's; none from a Provider");
    expect(within(card).getAllByText("Included")).toHaveLength(2);
    expect(within(card).getAllByText("Not included")).toHaveLength(2);
    cleanup();
    render(<OscalPackageReview pkg={{ ...pkg, providerComponentDefinitions: [{ file: "a.json", document: {} }] } as unknown as OscalPackage} systemId="s1" appNs={NS} />);
    expect(screen.getByRole("region", { name: "What is in the package" })).toHaveTextContent("The Organization's and 1 Provider's");
  });

  it("computes the notes from the package and leaves out the ones with nothing to say", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const notes = within(screen.getByRole("region", { name: "Worth a look before you hand it over" })).getAllByRole("listitem");
    expect(notes.map((n) => n.textContent)).toEqual(["NoteNot Started or In Progress: A.8.9, A.8.2", "NoteOwn status overrides an inherited one: A.5.1"]);
    expect(buildReviewModel(pkg, NS).notes.map((n) => n.key)).toEqual(["unfulfilled", "override"]);
  });

  it("says plainly when there is nothing to flag", () => {
    const clean = structuredClone(pkg) as unknown as { ssp: { "system-security-plan": { "control-implementation": { "implemented-requirements": unknown[] } } } };
    const requirements = clean.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"];
    clean.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"] = requirements.slice(0, 1);
    render(<OscalPackageReview pkg={clean as unknown as OscalPackage} systemId="s1" appNs={NS} />);
    expect(screen.getByText("There is nothing to flag.")).toBeInTheDocument();
  });

  it("groups the Controls by who does the work, naming the Providers", () => {
    const grouped = structuredClone(pkg) as unknown as { ssp: { "system-security-plan": { "control-implementation": { "implemented-requirements": { props?: unknown[] }[] } } } };
    const requirements = grouped.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"];
    requirements[1].props = [app("effective-status", "FULFILLED"), app("effective-source", "PROVIDER")];
    requirements[2].props = [app("effective-status", "FULFILLED"), app("effective-source", "ORGANIZATION")];
    render(<OscalPackageReview pkg={grouped as unknown as OscalPackage} systemId="s1" appNs={NS} />);
    expect(within(screen.getByRole("region", { name: "Done by the System itself" })).getAllByRole("article")).toHaveLength(2);
    expect(within(screen.getByRole("region", { name: "Provided by the Organization" })).getByRole("article", { name: "A.5.1" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Provided by a Provider (Test Shared Provider)" })).getByRole("article", { name: "A.8.9" })).toBeInTheDocument();
  });

  it("shows code, title, status and every component for a Control, with the identifiers behind the toggle", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const row = control("A.5.15");
    expect(within(row).getByRole("heading", { name: "A.5.15 Access control" })).toBeInTheDocument();
    expect(row).toHaveTextContent("Test Payroll: Fulfilled");
    expect(row).toHaveTextContent("Test Hosting Provider: In Progress");
    expect(within(row).getByText("Roles are reviewed quarterly.")).toBeInTheDocument();
    expect(within(row).getByText("Hosting access is managed by the Provider.")).toBeInTheDocument();
    expect(within(row).getByText("a-5-15").closest(".op-ids")).not.toBeNull();
    expect(within(row).getByText("req-1").closest(".op-ids")).not.toBeNull();
    expect(row).toHaveTextContent("OSCAL status: implemented; app status: FULFILLED");
    expect(row).toHaveTextContent("OSCAL status: partial; app status: IN_PROGRESS");
  });

  it("shows the gap text as the package holds it, and no OSCAL status when the package makes no claim", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const row = control("A.8.2");
    expect(within(row).getByText(GAP)).toBeInTheDocument();
    expect(row).toHaveTextContent("OSCAL status: None; app status: NOT_STARTED");
    expect(within(row).getByText("req-2")).toBeInTheDocument();
  });

  it("shows the effective status and source, the inheritance linkage and the Risk", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const shared = control("A.8.9");
    expect(shared).toHaveTextContent("Effective status: IN_PROGRESS; source: SYSTEM");
    expect(within(shared).getByText("Inherits what the Component Definition provides")).toBeInTheDocument();
    expect(within(shared).getByText("Satisfies the Provider's responsibility")).toBeInTheDocument();

    const waived = control("A.5.1");
    expect(waived).toHaveTextContent("Effective status: WAIVED; source: SYSTEM; overrides an inherited status");
    expect(within(waived).getByText("Waived against a Risk")).toBeInTheDocument();
    expect(within(waived).getByText("risk-uuid-1").closest(".op-ids")).not.toBeNull();
  });

  it("has no Assessment Plan or Assessment Results sections when the package has neither (#454)", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    expect(screen.queryByRole("heading", { name: "Assessment Plan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Assessment Results" })).not.toBeInTheDocument();
    expect(screen.getByText("No closed Internal Audit: no Assessment Plan or Assessment Results")).toBeInTheDocument();
  });

  it("shows the plan, the findings with their state, the observations, the risks and the separate self-assessment (#454)", () => {
    const withAudit = {
      ...pkg,
      assessmentPlan: {
        "assessment-plan": {
          "import-ssp": { href: "ssp.json" },
          "reviewed-controls": { "control-selections": [{ "include-controls": [{ "control-id": "a-5-15", "statement-ids": ["a-5-15_smt"] }] }] },
          tasks: [{ uuid: "t1", type: "action", title: "Internal Audit 2026", timing: { "within-date-range": { start: "2026-11-01T00:00:00.000Z", end: "2026-11-30T23:59:59.000Z" } } }],
        },
      },
      assessmentResults: {
        "assessment-results": {
          metadata: { parties: [{ uuid: "p1", type: "person", name: "Test Owner" }] },
          "import-ap": { href: "assessment-plan.json" },
          results: [
            {
              uuid: "r1",
              title: "Internal Audit 2026",
              description: "Check-ups of the audit.",
              start: "2026-11-01T00:00:00.000Z",
              end: "2026-11-20T00:00:00.000Z",
              props: [app("result-kind", "internal-audit")],
              "reviewed-controls": { "control-selections": [{ "include-controls": [{ "control-id": "a-5-15", "statement-ids": ["a-5-15_smt"] }] }] },
              observations: [{ uuid: "o1", title: "Response", description: "Roles reviewed.", methods: ["INTERVIEW"], collected: "2026-11-10T00:00:00.000Z", origins: [{ actors: [{ type: "party", "actor-uuid": "p1" }] }] }],
              findings: [
                {
                  uuid: "f1",
                  title: "Access control",
                  description: "Conforming.",
                  target: { type: "statement-id", "target-id": "a-5-15_smt", status: { state: "not-satisfied", reason: "fail" } },
                  "related-observations": [{ "observation-uuid": "o1" }],
                },
              ],
            },
            {
              uuid: "r2",
              title: "System Owner self-assessment",
              description: "Answers.",
              start: "2026-11-20T00:00:00.000Z",
              props: [app("result-kind", "self-assessment")],
              "reviewed-controls": { "control-selections": [{ "include-controls": [{ "control-id": "a-5-15" }] }] },
              observations: [{ uuid: "o2", title: "Self-assessment answer", description: "YES", methods: ["INTERVIEW"], collected: "2026-11-10T00:00:00.000Z" }],
            },
          ],
        },
      },
    } as unknown as OscalPackage;
    render(<OscalPackageReview pkg={withAudit} systemId="s1" appNs={NS} />);
    expect(screen.getByRole("heading", { name: "Assessment Plan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Assessment Results" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "What is in the package" })).toHaveTextContent("From Internal Audit 2026");
    const audited = control("A.5.15");
    expect(within(audited).getByText("Auditor:").closest("p")).toHaveTextContent("Conforming. (Internal Audit 2026)");
    expect(screen.getByRole("region", { name: "Worth a look before you hand it over" })).toHaveTextContent("Not satisfied in the Assessment Results: A.5.15");
    expect(screen.queryByText(/in the POA&M/)).not.toBeInTheDocument();
    expect(screen.getAllByText("System Owner self-assessment").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Not satisfied").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Roles reviewed\./).length).toBeGreaterThan(0);
  });

  it("has no POA&M section when the package has none, and lists items, deadline, milestones and the risk log when it has one (#456)", () => {
    const { unmount } = render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    expect(screen.queryByRole("heading", { name: "Plan of Action and Milestones" })).not.toBeInTheDocument();
    expect(screen.getByText("No open or accepted Risk: no Plan of Action and Milestones")).toBeInTheDocument();
    unmount();

    const withPoam = {
      ...pkg,
      poam: {
        "plan-of-action-and-milestones": {
          metadata: { title: "Plan of Action and Milestones of Test Payroll", version: "unreleased", parties: [{ uuid: "p1", name: "Rita Risk" }] },
          "import-ssp": { href: "ssp.json" },
          risks: [
            {
              uuid: "k1",
              status: "open",
              props: [app("risk-status", "OPEN")],
              deadline: "2027-03-31T23:59:59Z",
              remediations: [
                {
                  lifecycle: "planned",
                  tasks: [
                    { title: "Order the patch", props: [app("milestone-status", "planned")], timing: { "on-date": { date: "2027-01-15T23:59:59Z" } } },
                    { title: "Test the patch", props: [app("completed-date", "2027-02-10")], timing: { "on-date": { date: "2027-02-15T23:59:59Z" } } },
                  ],
                },
              ],
              "risk-log": {
                entries: [
                  { start: "2026-11-01T10:00:00.000Z", title: "Risk created as Open", "status-change": "open", "logged-by": [{ "party-uuid": "p1" }] },
                  { start: "2026-11-02T10:00:00.000Z", title: "Status changed from Open to Accepted", "status-change": "deviation-approved" },
                ],
              },
            },
          ],
          "poam-items": [{ uuid: "i1", title: "Unpatched server", description: "Found wanting", "related-risks": [{ "risk-uuid": "k1" }] }],
        },
      },
    } as unknown as OscalPackage;
    render(<OscalPackageReview pkg={withPoam} systemId="s1" appNs={NS} />);
    expect(screen.getByRole("heading", { name: "Plan of Action and Milestones" })).toBeInTheDocument();
    expect(screen.getByText("1 item (open and accepted Risks)")).toBeInTheDocument();
    expect(screen.getByText(/deadline 2027-03-31/)).toBeInTheDocument();
    expect(screen.getByText(/Order the patch: planned 2027-01-15, not completed/)).toBeInTheDocument();
    expect(screen.getByText(/Test the patch: planned 2027-02-15, completed 2027-02-10/)).toBeInTheDocument();
    const log = screen.getByRole("list", { name: "Status history of Unpatched server" });
    expect(within(log).getAllByRole("listitem")).toHaveLength(2);
    expect(within(log).getByText(/Risk created as Open \(by Rita Risk\)/)).toBeInTheDocument();
  });

  it("says each nonconforming Control has a Risk in the POA&M only when the POA&M lists it", () => {
    const row = (code: string, risks: string[]) => ({ code, status: "FULFILLED", entries: [{}], overridesInherited: false, findings: [{ state: "not-satisfied", risks }] }) as unknown as ReviewRow;
    const poam = { items: [{ riskUuid: "k1" }] } as unknown as PoamReview;
    expect(buildReviewNotes([row("A", ["k1"])], poam)).toEqual([{ key: "nonconformity", codes: ["A"], inPoam: true }]);
    expect(buildReviewNotes([row("A", ["k1"]), row("B", ["k2"])], poam)).toEqual([{ key: "nonconformity", codes: ["A", "B"], inPoam: false }]);
    expect(buildReviewNotes([row("A", [])], null)).toEqual([{ key: "nonconformity", codes: ["A"], inPoam: false }]);
  });
});
