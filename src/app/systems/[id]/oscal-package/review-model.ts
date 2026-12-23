import type { OscalPackage } from "@/lib/oscal/package-builder";

/** The app's own prop that carries the Control Assessment status, and the Control's code on its Catalog control (#442). */
export const APP_STATUS_PROP = "control-assessment-status";
export const CODE_PROP = "label";
/** The status props a by-component may carry, by who does the work: the System itself, the Organization, a Provider (#443). */
export const ENTRY_STATUS_PROPS = ["control-assessment-status", "organization-status", "provider-status"] as const;

type Prop = { name: string; ns?: string; value: string };
type ByComponent = {
  "component-uuid": string;
  uuid?: string;
  description?: string;
  props?: Prop[];
  "implementation-status"?: { state: string };
  remarks?: string;
  inherited?: { "provided-uuid": string }[];
  satisfied?: { "responsibility-uuid": string }[];
};

export type ReviewEntry = {
  /** The component that does the work, titled from the SSP's `system-implementation.components`. */
  componentTitle: string;
  componentUuid: string;
  /** OSCAL `implementation-status` state, or null when the package makes no claim. */
  implementationStatus: string | null;
  /** The app's Control Assessment status (an app prop), or null when absent. */
  appStatus: string | null;
  /** How many items the entry inherits (`inherited`) and how many responsibilities it satisfies (`satisfied`), via the Component Definitions (#469). */
  inherited: number;
  satisfied: number;
  /** The UUID of the Risk a Waived Control points at; null when none. */
  risk: string | null;
  description: string;
  remarks: string | null;
};

export type ReviewRow = {
  requirementUuid: string;
  controlId: string;
  /** The Control's code as the Catalog writes it (its `label` prop), falling back to the OSCAL id. */
  code: string;
  title: string;
  /** Statuses on the implemented requirement itself, if the package carries any. */
  implementationStatus: string | null;
  appStatus: string | null;
  /** The effective status (after inheritance), where it comes from, and whether the System's own status overrides an inherited one. */
  effectiveStatus: string | null;
  effectiveSource: string | null;
  overridesInherited: boolean;
  entries: ReviewEntry[];
  /** Who does the work, from the effective source; the System itself when the package names none. */
  group: ReviewGroupKind;
  /** The Providers (SSP components of type `service`) with an entry on the Control. */
  providers: string[];
  /** The effective status, or the first status the package states for the Control; null when it states none. */
  status: string | null;
  /** The Internal Auditor's findings on the Control, from the Assessment Results. */
  findings: ReviewRowFinding[];
};

export type ReviewGroupKind = "SYSTEM" | "ORGANIZATION" | "PROVIDER";
export type ReviewRowFinding = { uuid: string; audit: string; state: string; outcome: string | null; description: string; risks: string[] };
export type ReviewGroup = { kind: ReviewGroupKind; providers: string[]; rows: ReviewRow[] };
/** One thing worth a look before handing the package over: what it is, and the Control codes it is about. */
export type ReviewNote = { key: "unfulfilled" | "no-entry" | "nonconformity" | "override"; codes: string[]; inPoam: boolean };

export type ReviewModel = {
  systemName: string;
  state: string;
  generatedAt: string;
  /** The SSP's `metadata.version` ("unreleased" for a download) and its document id (same in every export of this System). */
  documentVersion: string;
  documentId: string | null;
  rows: ReviewRow[];
  /** The rows grouped by who does the work, in the order System, Organization, Provider; empty groups are left out. */
  groups: ReviewGroup[];
  /** Computed from the package, never stored; a note with nothing to say is left out. */
  notes: ReviewNote[];
  /** How many Provider Component Definitions the package holds (the Organization's is always there). */
  providerDefinitions: number;
  /** The Assessment Plan and Assessment Results (#454); null when the package has neither. */
  assessment: AssessmentReview | null;
  /** The Plan of Action and Milestones (#456); null when the package has none (no open or accepted Risk). */
  poam: PoamReview | null;
};

const appProp = (props: Prop[] | undefined, appNs: string, name: string): string | null => props?.find((p) => p.name === name && p.ns === appNs)?.value ?? null;

/**
 * The review page's rows, read only from the package the builder returns, so the page and the download can't disagree. Generic over
 * components: a requirement's `by-components` are listed in the order the package holds them, each titled from the SSP's component
 * list (a component the list doesn't name shows its UUID).
 */
export function buildReviewModel(pkg: OscalPackage, appNs: string): ReviewModel {
  const ssp = pkg.ssp["system-security-plan"];
  const catalogControls = pkg.catalog.catalog.controls as { id: string; title: string; props?: Prop[] }[];
  const controls = new Map(catalogControls.map((c) => [c.id, c]));
  const sspComponents = ssp["system-implementation"].components as { uuid: string; title: string; type?: string }[];
  const components = new Map(sspComponents.map((c) => [c.uuid, c.title]));
  const providerIds = new Set(sspComponents.filter((c) => c.type === "service").map((c) => c.uuid));
  const assessment = buildAssessmentReview(pkg, appNs);
  const poam = buildPoamReview(pkg, appNs);
  const findings = new Map<string, ReviewRowFinding[]>();
  for (const result of assessment?.results?.results ?? []) {
    // A self-assessment is not the Internal Auditor's word.
    if (result.kind === "self-assessment") continue;
    for (const f of result.findings) {
      if (!f.control) continue;
      const mine = findings.get(f.control.controlId) ?? [];
      mine.push({ uuid: f.uuid, audit: result.title, state: f.state, outcome: f.outcome, description: f.description, risks: f.risks });
      findings.set(f.control.controlId, mine);
    }
  }
  const requirements = ssp["control-implementation"]["implemented-requirements"] as unknown as {
    uuid: string;
    "control-id": string;
    props?: Prop[];
    "implementation-status"?: { state: string };
    "by-components"?: ByComponent[];
  }[];

  const rows = requirements.map((req): ReviewRow => {
    const control = controls.get(req["control-id"]);
    const byComponent = req["by-components"] ?? [];
    const effectiveStatus = appProp(req.props, appNs, "effective-status");
    const effectiveSource = appProp(req.props, appNs, "effective-source");
    const entries = byComponent.map((b) => ({
      componentTitle: components.get(b["component-uuid"]) ?? b["component-uuid"],
      componentUuid: b["component-uuid"],
      implementationStatus: b["implementation-status"]?.state ?? null,
      appStatus: ENTRY_STATUS_PROPS.map((name) => appProp(b.props, appNs, name)).find((v) => v !== null) ?? null,
      inherited: b.inherited?.length ?? 0,
      satisfied: b.satisfied?.length ?? 0,
      risk: appProp(b.props, appNs, "risk"),
      description: b.description ?? "",
      remarks: b.remarks ?? null,
    }));
    return {
      requirementUuid: req.uuid,
      controlId: req["control-id"],
      code: control?.props?.find((p) => p.name === CODE_PROP)?.value ?? req["control-id"],
      title: control?.title ?? "",
      implementationStatus: req["implementation-status"]?.state ?? null,
      appStatus: appProp(req.props, appNs, APP_STATUS_PROP),
      effectiveStatus,
      effectiveSource,
      overridesInherited: appProp(req.props, appNs, "overrides-inherited") === "true",
      entries,
      group: effectiveSource === "ORGANIZATION" || effectiveSource === "PROVIDER" ? effectiveSource : "SYSTEM",
      providers: byComponent.filter((e) => providerIds.has(e["component-uuid"])).map((e) => components.get(e["component-uuid"]) ?? e["component-uuid"]),
      status: effectiveStatus ?? appProp(req.props, appNs, APP_STATUS_PROP) ?? entries.find((e) => e.appStatus !== null)?.appStatus ?? null,
      findings: findings.get(req["control-id"]) ?? [],
    };
  });

  const groups = (["SYSTEM", "ORGANIZATION", "PROVIDER"] as const).flatMap((kind): ReviewGroup[] => {
    const mine = rows.filter((r) => r.group === kind);
    return mine.length === 0 ? [] : [{ kind, providers: kind === "PROVIDER" ? [...new Set(mine.flatMap((r) => r.providers))] : [], rows: mine }];
  });

  return {
    systemName: ssp["system-characteristics"]["system-name"],
    state: ssp["system-characteristics"].status.state,
    generatedAt: ssp.metadata["last-modified"],
    documentVersion: ssp.metadata.version ?? "",
    documentId: ssp.metadata["document-ids"]?.[0]?.identifier ?? null,
    rows,
    groups,
    notes: buildReviewNotes(rows, poam),
    providerDefinitions: pkg.providerComponentDefinitions?.length ?? 0,
    assessment,
    poam,
  };
}

/** The notes worth a look, computed from the rows and the POA&M only. */
export function buildReviewNotes(rows: ReviewRow[], poam: PoamReview | null): ReviewNote[] {
  const inPoam = new Set((poam?.items ?? []).flatMap((i) => i.riskUuid ?? []));
  const nonconforming = rows.filter((r) => r.findings.some((f) => f.state === "not-satisfied"));
  const note = (key: ReviewNote["key"], matching: ReviewRow[], also = false): ReviewNote => ({ key, codes: matching.map((r) => r.code), inPoam: also });
  return [
    note("unfulfilled", rows.filter((r) => r.status === "NOT_STARTED" || r.status === "IN_PROGRESS")),
    note("no-entry", rows.filter((r) => r.entries.length === 0)),
    // "Also in the POA&M" is said only when every one of them relates a Risk the POA&M really lists.
    note("nonconformity", nonconforming, nonconforming.every((r) => r.findings.filter((f) => f.state === "not-satisfied").every((f) => f.risks.some((u) => inPoam.has(u))))),
    note("override", rows.filter((r) => r.overridesInherited)),
  ].filter((n) => n.codes.length > 0);
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const text = (v: unknown): string => (typeof v === "string" ? v : "");

export type ReviewControlRef = { controlId: string; code: string; title: string };
export type ReviewObservation = { uuid: string; title: string; description: string; methods: string[]; collected: string; origins: string[]; evidence: string[]; kind: string | null };
export type ReviewFinding = {
  uuid: string;
  title: string;
  description: string;
  /** OSCAL finding-target state: satisfied or not-satisfied. */
  state: string;
  /** The app's Check-up outcome (an app prop), or null. */
  outcome: string | null;
  statementId: string;
  control: ReviewControlRef | null;
  observations: ReviewObservation[];
  risks: string[];
  origins: string[];
};
export type ReviewRisk = { uuid: string; title: string; description: string; state: string; appStatus: string | null; source: string | null };
export type ReviewResult = {
  uuid: string;
  title: string;
  description: string;
  start: string;
  end: string | null;
  /** "internal-audit" or "self-assessment" (an app prop), or null. */
  kind: string | null;
  controls: ReviewControlRef[];
  findings: ReviewFinding[];
  /** Observations no finding relates (a withdrawal, a Self-Assessment answer). */
  otherObservations: ReviewObservation[];
  risks: ReviewRisk[];
};
export type AssessmentReview = {
  plan: {
    title: string;
    version: string;
    importSsp: string;
    controls: ReviewControlRef[];
    subjects: string[];
    tasks: { title: string; description: string; start: string | null; end: string | null }[];
    activities: { title: string; steps: string[] }[];
  } | null;
  results: { title: string; version: string; importAp: string; results: ReviewResult[] } | null;
};

/**
 * The Assessment Plan and Assessment Results of the package (#454), read only from the package object like the SSP rows: nothing
 * when the package has neither (the System has no closed Internal Audit). Generic: results are listed in package order, whatever
 * their kind, and observations are tied to findings only through `related-observations`.
 */
export function buildAssessmentReview(pkg: OscalPackage, appNs: string): AssessmentReview | null {
  const planDoc = "assessmentPlan" in pkg ? obj(obj(pkg.assessmentPlan)["assessment-plan"]) : null;
  const resultsDoc = "assessmentResults" in pkg ? obj(obj(pkg.assessmentResults)["assessment-results"]) : null;
  if (!planDoc && !resultsDoc) return null;

  const catalogControls = pkg.catalog.catalog.controls as { id: string; title: string; props?: Prop[] }[];
  const controls = new Map(catalogControls.map((c) => [c.id, c]));
  const controlRef = (id: string): ReviewControlRef => {
    const c = controls.get(id);
    return { controlId: id, code: c?.props?.find((p) => p.name === CODE_PROP)?.value ?? id, title: c?.title ?? "" };
  };
  const reviewed = (block: unknown): ReviewControlRef[] =>
    list(obj(block)["control-selections"]).flatMap((sel) => list(sel["include-controls"]).map((inc) => controlRef(text(inc["control-id"]))));
  const components = new Map((pkg.ssp["system-security-plan"]["system-implementation"].components as { uuid: string; title: string }[]).map((c) => [c.uuid, c.title]));
  const prop = (props: unknown, name: string) => list(props).find((p) => p.name === name && p.ns === appNs)?.value as string | undefined;

  const plan: AssessmentReview["plan"] = planDoc && {
    title: text(obj(planDoc.metadata).title),
    version: text(obj(planDoc.metadata).version),
    importSsp: text(obj(planDoc["import-ssp"]).href),
    controls: reviewed(planDoc["reviewed-controls"]),
    subjects: list(planDoc["assessment-subjects"]).flatMap((s) => list(s["include-subjects"]).map((r) => components.get(text(r["subject-uuid"])) ?? text(r["subject-uuid"]))),
    tasks: list(planDoc.tasks).map((t) => {
      const range = obj(obj(t.timing)["within-date-range"]);
      return { title: text(t.title), description: text(t.description), start: text(range.start) || null, end: text(range.end) || null };
    }),
    activities: list(obj(planDoc["local-definitions"]).activities).map((a) => ({ title: text(a.title), steps: list(a.steps).map((st) => text(st.description)) })),
  };

  let results: AssessmentReview["results"] = null;
  if (resultsDoc) {
    const parties = new Map(list(obj(resultsDoc.metadata).parties).map((p) => [text(p.uuid), text(p.name)]));
    const names = (origins: unknown) => list(origins).flatMap((o) => list(o.actors).map((a) => parties.get(text(a["actor-uuid"])) ?? text(a["actor-uuid"])));
    results = {
      title: text(obj(resultsDoc.metadata).title),
      version: text(obj(resultsDoc.metadata).version),
      importAp: text(obj(resultsDoc["import-ap"]).href),
      results: list(resultsDoc.results).map((r): ReviewResult => {
        const observations = new Map(
          list(r.observations).map((o): [string, ReviewObservation] => [
            text(o.uuid),
            {
              uuid: text(o.uuid),
              title: text(o.title),
              description: text(o.description),
              methods: (Array.isArray(o.methods) ? o.methods : []).map(String),
              collected: text(o.collected),
              origins: names(o.origins),
              evidence: list(o["relevant-evidence"]).map((e) => text(e.href)),
              kind: prop(o.props, "observation-kind") ?? null,
            },
          ]),
        );
        const statements = new Map(list(obj(r["reviewed-controls"])["control-selections"]).flatMap((sel) => list(sel["include-controls"]).flatMap((inc) => (Array.isArray(inc["statement-ids"]) ? inc["statement-ids"] : []).map((sid): [string, string] => [String(sid), text(inc["control-id"])]))));
        const risks = new Map(list(r.risks).map((k): [string, ReviewRisk] => [text(k.uuid), { uuid: text(k.uuid), title: text(k.title), description: text(k.description), state: text(k.status), appStatus: prop(k.props, "risk-status") ?? null, source: prop(k.props, "risk-source") ?? null }]));
        const related = new Set<string>();
        const findings = list(r.findings).map((f): ReviewFinding => {
          const target = obj(f.target);
          const mine = list(f["related-observations"]).flatMap((ref) => observations.get(text(ref["observation-uuid"])) ?? []);
          mine.forEach((o) => related.add(o.uuid));
          const statementId = text(target["target-id"]);
          const controlId = statements.get(statementId);
          return {
            uuid: text(f.uuid),
            title: text(f.title),
            description: text(f.description),
            state: text(obj(target.status).state),
            outcome: prop(f.props, "check-up-outcome") ?? null,
            statementId,
            control: controlId ? controlRef(controlId) : null,
            observations: mine,
            risks: list(f["related-risks"]).map((ref) => text(ref["risk-uuid"])),
            origins: names(f.origins),
          };
        });
        return {
          uuid: text(r.uuid),
          title: text(r.title),
          description: text(r.description),
          start: text(r.start),
          end: text(r.end) || null,
          kind: prop(r.props, "result-kind") ?? null,
          controls: reviewed(r["reviewed-controls"]),
          findings,
          otherObservations: [...observations.values()].filter((o) => !related.has(o.uuid)),
          risks: [...risks.values()],
        };
      }),
    };
  }
  return { plan, results };
}

export type PoamReviewItem = {
  uuid: string;
  title: string;
  description: string;
  /** OSCAL status of the item's Risk, and the app's own status (an app prop). */
  state: string;
  appStatus: string | null;
  /** The Risk's deadline as a calendar date, or null. */
  deadline: string | null;
  lifecycle: string | null;
  milestones: { title: string; planned: string; completed: string | null }[];
  log: { start: string; title: string; state: string; by: string | null }[];
  findings: string[];
  riskUuid: string | null;
};
export type PoamReview = { title: string; version: string; importSsp: string; items: PoamReviewItem[] };

/** The POA&M of the package (#456), read only from the package object: nothing when the package has none. */
export function buildPoamReview(pkg: OscalPackage, appNs: string): PoamReview | null {
  const doc = "poam" in pkg ? obj(obj(pkg.poam)["plan-of-action-and-milestones"]) : null;
  if (!doc) return null;
  const parties = new Map(list(obj(doc.metadata).parties).map((p) => [text(p.uuid), text(p.name)]));
  const risks = new Map(list(doc.risks).map((r): [string, Obj] => [text(r.uuid), r]));
  const findings = new Map(list(doc.findings).map((f): [string, string] => [text(f.uuid), text(f.title)]));
  const prop = (props: unknown, name: string) => list(props).find((p) => p.name === name && p.ns === appNs)?.value as string | undefined;
  const day = (v: unknown) => text(v).slice(0, 10);
  return {
    title: text(obj(doc.metadata).title),
    version: text(obj(doc.metadata).version),
    importSsp: text(obj(doc["import-ssp"]).href),
    items: list(doc["poam-items"]).map((item): PoamReviewItem => {
      const risk = risks.get(text(list(item["related-risks"])[0]?.["risk-uuid"])) ?? {};
      const remediation = list(risk.remediations)[0] ?? {};
      return {
        uuid: text(item.uuid),
        riskUuid: text(list(item["related-risks"])[0]?.["risk-uuid"]) || null,
        title: text(item.title),
        description: text(item.description),
        state: text(risk.status),
        appStatus: prop(risk.props, "risk-status") ?? null,
        deadline: day(risk.deadline) || null,
        lifecycle: text(remediation.lifecycle) || null,
        milestones: list(remediation.tasks).map((t) => ({
          title: text(t.title),
          planned: day(obj(obj(t.timing)["on-date"]).date),
          completed: prop(t.props, "completed-date") ?? null,
        })),
        log: list(obj(risk["risk-log"]).entries).map((e) => ({
          start: text(e.start),
          title: text(e.title),
          state: text(e["status-change"]),
          by: list(e["logged-by"]).map((b) => parties.get(text(b["party-uuid"])) ?? text(b["party-uuid"])).join(", ") || null,
        })),
        findings: list(item["related-findings"]).map((f) => findings.get(text(f["finding-uuid"])) ?? text(f["finding-uuid"])),
      };
    }),
  };
}
