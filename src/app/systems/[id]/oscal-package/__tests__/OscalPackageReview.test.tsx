import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OscalPackage } from "@/lib/oscal/package-builder";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { OscalPackageReview } from "../OscalPackageReview";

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
          { uuid: "c-provider", title: "Test Hosting Provider" },
          { uuid: "c-shared", title: "Test Shared Provider" },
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
  it("shows the System, its state, the generation time and the download and Requirements links", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    expect(screen.getByText("operational")).toBeInTheDocument();
    expect(screen.getByText("2026-11-24T10:00:00.000Z")).toBeInTheDocument();
    expect(screen.getByText("unreleased")).toBeInTheDocument();
    expect(screen.getByText("11111111-1111-5111-8111-111111111111")).toBeInTheDocument();
    expect(screen.getAllByText("Test Payroll").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Download this OSCAL Package" })).toHaveAttribute("href", "/api/systems/s1/oscal-package");
    expect(screen.getByRole("link", { name: "System's Requirements" })).toHaveAttribute("href", "/systems/s1#requirements");
  });

  it("lists code, control id, UUID, both statuses and every component for a Control", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const row = screen.getByText("A.5.15").closest("tr") as HTMLElement;
    expect(within(row).getByText("Access control")).toBeInTheDocument();
    expect(within(row).getByText("a-5-15")).toBeInTheDocument();
    expect(within(row).getByText("req-1")).toBeInTheDocument();
    expect(within(row).getByText("Test Payroll")).toBeInTheDocument();
    expect(within(row).getByText("Test Hosting Provider")).toBeInTheDocument();
    expect(within(row).getByText("OSCAL status: implemented; app status: FULFILLED")).toBeInTheDocument();
    expect(within(row).getByText("OSCAL status: partial; app status: IN_PROGRESS")).toBeInTheDocument();
    expect(within(row).getByText("Roles are reviewed quarterly.")).toBeInTheDocument();
    expect(within(row).getByText("Hosting access is managed by the Provider.")).toBeInTheDocument();
  });

  it("shows the gap text as the package holds it, and no OSCAL status when the package makes no claim", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const row = screen.getByText("A.8.2").closest("tr") as HTMLElement;
    expect(within(row).getByText(GAP)).toBeInTheDocument();
    expect(within(row).getByText("OSCAL status: None; app status: NOT_STARTED")).toBeInTheDocument();
    expect(within(row).getByText("req-2")).toBeInTheDocument();
  });

  it("shows the effective status and source, each part's own status, the inheritance linkage and the Risk", () => {
    render(<OscalPackageReview pkg={pkg} systemId="s1" appNs={NS} />);
    const shared = screen.getByText("A.8.9").closest("tr") as HTMLElement;
    expect(within(shared).getByText("Effective status: IN_PROGRESS; source: SYSTEM")).toBeInTheDocument();
    expect(within(shared).getByText("OSCAL status: implemented; app status: FULFILLED")).toBeInTheDocument();
    expect(within(shared).getByText("OSCAL status: partial; app status: IN_PROGRESS")).toBeInTheDocument();
    expect(within(shared).getByText("Test Shared Provider")).toBeInTheDocument();
    expect(within(shared).getByText("Inherits what the Component Definition provides")).toBeInTheDocument();
    expect(within(shared).getByText("Satisfies the Provider's responsibility")).toBeInTheDocument();

    const waived = screen.getByText("A.5.1").closest("tr") as HTMLElement;
    expect(within(waived).getByText("Effective status: WAIVED; source: SYSTEM; overrides an inherited status")).toBeInTheDocument();
    expect(within(waived).getByText("risk-uuid-1")).toBeInTheDocument();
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
    expect(screen.getByText("Assessment Plan and Assessment Results included")).toBeInTheDocument();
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
});
