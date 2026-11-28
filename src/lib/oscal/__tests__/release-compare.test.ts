// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildOscalPackage, type OscalEvidence, type OscalSnapshot } from "@/lib/oscal/package-builder";
import type { OscalPoamRisk } from "@/lib/oscal/poam-builder";
import { packageFileBytes, zipFiles } from "@/lib/oscal/package-zip";
import { compareReleases, parseRelease, type ParsedRelease, type StatusChangeRow } from "@/lib/oscal/release-compare";

/** Pure comparison of two stored releases (#467): packages built from hand-made snapshots, zipped and parsed like a stored release. */
const SYSTEM = "sys";
const C1 = { id: "c1", code: "A.1", title: "Access", description: "D", applicability: "PER_SYSTEM" as const, evidenceValidityMonths: null };
const C2 = { id: "c2", code: "A.2", title: "Backups", description: "D", applicability: "PER_SYSTEM" as const, evidenceValidityMonths: null };
const file = (sha: string): OscalEvidence => ({
  id: "ev1",
  kind: "DOCUMENT",
  url: null,
  title: "Access review",
  description: null,
  collectedAt: new Date("2026-02-01T00:00:00Z"),
  expiresAt: null,
  document: { documentRequirementId: "dr1", link: null, file: { fileName: "review.pdf", contentType: "application/pdf", sha256: sha.repeat(32) } },
});

function snapshot(o: { status?: "NOT_STARTED" | "FULFILLED"; controls?: (typeof C1)[]; sha?: string; poamRisks?: OscalPoamRisk[] } = {}): OscalSnapshot {
  const controls = o.controls ?? [C1];
  return {
    system: { id: SYSTEM, name: "Payroll", description: null, status: "ONBOARDED", informationTypes: [], deploymentFacets: [], dataLocation: null, integrityImpactLevel: null, availabilityImpactLevel: null, owner: { id: "u1", name: "Owner" }, businessSystemOwner: null },
    exportedBy: { id: "u1", name: "Owner" },
    controls: [C1, C2],
    applicableControlIds: controls.map((c) => c.id),
    assessments: [{ id: "a1", controlId: "c1", status: o.status ?? "NOT_STARTED", notes: null, evidence: null, evidenceItems: [file(o.sha ?? "aa")], personSet: true }],
    organizationImplementations: [],
    providers: [],
    providerSources: [],
    assessmentRisks: [],
    ...(o.poamRisks && { poamRisks: o.poamRisks }),
  };
}
function release(number: number, createdAt: string, s: OscalSnapshot): ParsedRelease {
  const pkg = buildOscalPackage(s, new Date(createdAt), undefined, { version: String(number), published: new Date(createdAt), previous: [] });
  return parseRelease({ number, createdAt: new Date(createdAt), zip: zipFiles(packageFileBytes(pkg)) });
}
const risk = (id: string, o: Partial<OscalPoamRisk> = {}): OscalPoamRisk => ({
  id,
  title: `Risk ${id}`,
  description: "d",
  severity: "HIGH",
  likelihood: "LOW",
  status: "OPEN",
  source: "AD_HOC",
  mitigationPlan: null,
  checkUpId: null,
  deadline: new Date("2026-12-15T00:00:00Z"),
  milestones: [],
  history: [],
  ...o,
});
const change = (o: Partial<StatusChangeRow>): StatusChangeRow => ({ id: "h1", subjectType: "CONTROL_ASSESSMENT", subjectId: "a1", controlId: "c1", fromStatus: "NOT_STARTED", toStatus: "FULFILLED", changedAt: new Date("2026-11-10T10:00:00Z"), actorName: "Elena Voss", ...o });

const R1 = "2026-11-04T10:00:00Z";
const R2 = "2026-11-24T10:00:00Z";

describe("compareReleases (#467)", () => {
  it("shows no change when a release is compared with itself, whatever the history holds", () => {
    const r = release(1, R1, snapshot({ poamRisks: [risk("r1")] }));
    const result = compareReleases(SYSTEM, r, r, [change({})]);
    expect(result.total).toBe(0);
    expect(Object.values(result.sections).every((s) => s.length === 0)).toBe(true);
  });

  it("shows one status change, one added Control and one replaced evidence file as exactly those three", () => {
    const a = release(1, R1, snapshot());
    const b = release(2, R2, snapshot({ status: "FULFILLED", controls: [C1, C2], sha: "bb" }));
    const result = compareReleases(SYSTEM, a, b, [change({})]);
    expect(result.total).toBe(3);
    expect(result.sections.scope).toMatchObject([{ label: "A.2 Backups", kind: "added" }]);
    expect(result.sections.implementation).toHaveLength(1);
    expect(result.sections.implementation[0].label).toBe("A.1 Access");
    expect(result.sections.implementation[0].details[0]).toEqual({ text: "Effective status", from: "Not started", to: "Fulfilled" });
    expect(result.sections.implementation[0].history).toEqual([{ at: "2026-11-10T10:00:00.000Z", by: "Elena Voss", from: "NOT_STARTED", to: "FULFILLED" }]);
    expect(result.sections.evidence).toHaveLength(1);
    expect(result.sections.evidence[0]).toMatchObject({ kind: "changed", details: [{ text: "File hash", from: "aa".repeat(32), to: "bb".repeat(32) }] });
    expect(result.sections.assessment).toEqual([]);
    expect(result.sections.remediation).toEqual([]);
  });

  it("uses only history rows between the two releases and keeps one with no package change", () => {
    const a = release(1, R1, snapshot());
    const b = release(2, R2, snapshot());
    const before = change({ id: "h0", changedAt: new Date("2026-11-01T00:00:00Z") });
    const after = change({ id: "h2", changedAt: new Date("2026-11-30T00:00:00Z") });
    const inside = change({ id: "h3", fromStatus: "FULFILLED", toStatus: "FULFILLED", changedAt: new Date("2026-11-12T00:00:00Z") });
    const result = compareReleases(SYSTEM, a, b, [before, after, inside]);
    expect(result.sections.implementation).toHaveLength(1);
    expect(result.sections.implementation[0].history).toHaveLength(1);
    expect(result.sections.implementation[0].details).toEqual([{ text: "Status changed" }]);
  });

  it("reads Risks of the plan: opened, closed, deadline moved, milestone completed, and an absent POA&M on one side", () => {
    const milestone = (id: string, completed: boolean) => ({ id, title: `M ${id}`, plannedDate: new Date("2026-12-01T00:00:00Z"), completedDate: completed ? new Date("2026-11-20T00:00:00Z") : null });
    const a = release(1, R1, snapshot({ poamRisks: [risk("keep", { milestones: [milestone("m1", false)] }), risk("gone")] }));
    const b = release(
      2,
      R2,
      snapshot({ poamRisks: [risk("keep", { deadline: new Date("2027-02-28T00:00:00Z"), milestones: [milestone("m1", true)] }), risk("new")] }),
    );
    const result = compareReleases(SYSTEM, a, b, [change({ id: "h9", subjectType: "RISK", subjectId: "gone", controlId: null, fromStatus: "OPEN", toStatus: "MITIGATED" })]);
    const byLabel = Object.fromEntries(result.sections.remediation.map((c) => [c.label, c]));
    expect(byLabel["Risk new"].kind).toBe("added");
    expect(byLabel["Risk gone"].kind).toBe("removed");
    expect(byLabel["Risk gone"].history).toMatchObject([{ from: "OPEN", to: "MITIGATED", by: "Elena Voss" }]);
    expect(byLabel["Risk keep"].details).toEqual([
      { text: "Deadline moved", from: "2026-12-15", to: "2027-02-28" },
      { text: "Milestone completed: M m1", to: "2026-11-20" },
    ]);

    const none = release(3, R2, snapshot());
    const opened = compareReleases(SYSTEM, none, b, []);
    expect(opened.sections.remediation.map((c) => c.kind)).toEqual(["added", "added"]);
    const closed = compareReleases(SYSTEM, a, none, []);
    expect(closed.sections.remediation.map((c) => c.kind)).toEqual(["removed", "removed"]);
  });

  it("is the same whichever time it is asked (reads only the two parsed releases and the history)", () => {
    const a = release(1, R1, snapshot());
    const b = release(2, R2, snapshot({ status: "FULFILLED" }));
    expect(compareReleases(SYSTEM, a, b, [change({})])).toEqual(compareReleases(SYSTEM, a, b, [change({})]));
  });

  it("reports a new assessment result and a finding that changed state, and nothing when the Assessment Results are absent on both sides", () => {
    const finding = (state: string) => ({ uuid: "f1", title: "A.1: Conforming", props: [], target: { status: { state } } });
    const results = (uuid: string, state: string) => ({ "assessment-results": { results: [{ uuid, title: `Internal Audit ${uuid}`, props: [], findings: [finding(state)] }] } });
    const base = release(1, R1, snapshot());
    const withAr = (r: ParsedRelease, ar: Record<string, unknown>): ParsedRelease => ({ ...r, assessmentResults: ar });
    expect(compareReleases(SYSTEM, base, release(2, R2, snapshot()), []).sections.assessment).toEqual([]);
    const added = compareReleases(SYSTEM, base, withAr(release(2, R2, snapshot()), results("r1", "satisfied")), []);
    expect(added.sections.assessment).toMatchObject([{ kind: "added", label: "Internal Audit r1" }]);
    const changed = compareReleases(SYSTEM, withAr(base, results("r1", "not-satisfied")), withAr(release(2, R2, snapshot()), results("r1", "satisfied")), []);
    expect(changed.sections.assessment).toMatchObject([{ kind: "changed", details: [{ text: "Finding state", from: "Not satisfied", to: "Satisfied" }] }]);
  });
});
