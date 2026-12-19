/**
 * Comparing two stored OSCAL Releases of one System (#467, PRD #440). Pure: it reads the two releases' stored documents (parsed
 * from their zips) and the status-history rows handed in, never the live System, so the answer is the same whenever it is asked.
 *
 * Subjects are joined by the stable identifiers of ADR 0017: Controls by OSCAL control id, SSP by-components, Evidence resources,
 * Assessment Results, findings, Risks and POA&M milestones by uuid. A document a release lacks (Assessment Plan and Results before
 * a closed Internal Audit, POA&M without an open or accepted Risk) counts as empty on that side.
 *
 * The "why" of a change is the System's status history (ADR 0019) between the two releases' creation times: who changed a
 * Control Assessment's or a Risk's status and when. A history row with no matching package change still appears, on a Control or Risk
 * of its own, so nothing recorded is hidden.
 */
import { strFromU8 } from "fflate";
import { oscalUuid } from "@/lib/oscal/ids";
import { PACKAGE_FILES } from "@/lib/oscal/package-builder";
import { releaseDocument } from "@/lib/oscal/releases";

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x !== null && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : {});
const arr = (x: unknown): Obj[] => (Array.isArray(x) ? x.map(obj) : []);
const str = (x: unknown): string | null => (typeof x === "string" ? x : null);
const prop = (x: unknown, name: string): string | null => str(arr(obj(x).props).find((p) => p.name === name)?.value);

/** The documents of a release, parsed. `null` when the release has no such document. */
export type ParsedRelease = {
  number: number;
  createdAt: Date;
  catalog: Obj | null;
  profile: Obj | null;
  ssp: Obj | null;
  assessmentResults: Obj | null;
  poam: Obj | null;
};

/** Parses the documents the comparison reads out of a stored release's zip. */
export function parseRelease(release: { number: number; createdAt: Date; zip: Uint8Array }): ParsedRelease {
  const read = (name: string): Obj | null => {
    const bytes = releaseDocument(release.zip, name);
    return bytes ? obj(JSON.parse(strFromU8(bytes))) : null;
  };
  return {
    number: release.number,
    createdAt: release.createdAt,
    catalog: read(PACKAGE_FILES.catalog),
    profile: read(PACKAGE_FILES.profile),
    ssp: read(PACKAGE_FILES.ssp),
    assessmentResults: read(PACKAGE_FILES.assessmentResults),
    poam: read(PACKAGE_FILES.poam),
  };
}

/** One row of the System's status history, as the page reads it. `actorName` is null when the app did not record a person. */
export type StatusChangeRow = {
  id: string;
  subjectType: "RISK" | "CONTROL_ASSESSMENT";
  subjectId: string;
  controlId: string | null;
  fromStatus: string | null;
  toStatus: string;
  changedAt: Date;
  actorName: string | null;
};

export type HistoryLine = { at: string; by: string | null; from: string | null; to: string };
/** One line of what changed; `from` and `to` are given for a value that moved, neither for a plain statement. */
export type Detail = { text: string; from?: string | null; to?: string | null };
export type Change = { key: string; label: string; kind: "added" | "removed" | "changed"; details: Detail[]; history: HistoryLine[] };
export type SectionName = "scope" | "implementation" | "evidence" | "assessment" | "remediation";
export type Comparison = { from: number; to: number; sections: Record<SectionName, Change[]>; total: number };

/** "IN_PROGRESS" as "In progress". */
export const humanize = (value: string): string => {
  const words = value.toLowerCase().replace(/[_-]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const day = (iso: string | null): string | null => (iso ? iso.slice(0, 10) : null);

type ControlInfo = { code: string; title: string };
function catalogControls(release: ParsedRelease): Map<string, ControlInfo> {
  const out = new Map<string, ControlInfo>();
  for (const c of arr(obj(release.catalog?.catalog).controls)) {
    const id = str(c.id);
    if (id) out.set(id, { code: prop({ props: c.props }, "label") ?? id, title: str(c.title) ?? "" });
  }
  return out;
}
const scopeOf = (release: ParsedRelease): string[] =>
  arr(obj(release.profile?.profile).imports).flatMap((i) => arr(i["include-controls"]).flatMap((ic) => (Array.isArray(ic["with-ids"]) ? (ic["with-ids"] as string[]) : [])));

type Component = { uuid: string; title: string; description: string; state: string | null };
type Requirement = { controlId: string; uuid: string; effective: string | null; source: string | null; components: Map<string, Component>; evidence: string[] };
function requirements(release: ParsedRelease): Map<string, Requirement> {
  const ssp = obj(release.ssp?.["system-security-plan"]);
  const titles = new Map(arr(obj(ssp["system-implementation"]).components).map((c) => [str(c.uuid) ?? "", str(c.title) ?? "Component"]));
  const out = new Map<string, Requirement>();
  for (const r of arr(obj(ssp["control-implementation"])["implemented-requirements"])) {
    const controlId = str(r["control-id"]);
    if (!controlId) continue;
    const components = new Map<string, Component>();
    for (const b of arr(r["by-components"])) {
      const uuid = str(b.uuid);
      if (!uuid) continue;
      components.set(uuid, {
        uuid,
        title: titles.get(str(b["component-uuid"]) ?? "") ?? "Component",
        description: str(b.description) ?? "",
        state: str(obj(b["implementation-status"]).state),
      });
    }
    out.set(controlId, {
      controlId,
      uuid: str(r.uuid) ?? "",
      effective: prop(r, "effective-status"),
      source: prop(r, "effective-source"),
      components,
      evidence: arr(r.links).flatMap((l) => (l.rel === "evidence" && str(l.href)?.startsWith("#") ? [str(l.href)!.slice(1)] : [])),
    });
  }
  return out;
}

type EvidenceInfo = { uuid: string; title: string; hash: string | null; expires: string | null; controlId: string | null };
function evidenceOf(release: ParsedRelease, reqs: Map<string, Requirement>): Map<string, EvidenceInfo> {
  const owner = new Map<string, string>();
  for (const r of reqs.values()) for (const e of r.evidence) owner.set(e, r.controlId);
  const out = new Map<string, EvidenceInfo>();
  for (const e of arr(obj(obj(release.ssp?.["system-security-plan"])["back-matter"]).resources)) {
    const uuid = str(e.uuid);
    if (!uuid) continue;
    const hash = str(arr(arr(e.rlinks)[0]?.hashes)[0]?.value);
    out.set(uuid, { uuid, title: str(e.title) ?? "Evidence", hash, expires: day(prop(e, "expires")), controlId: owner.get(uuid) ?? null });
  }
  return out;
}

type Finding = { uuid: string; title: string; state: string | null; outcome: string | null; resultUuid: string };
type ResultInfo = { uuid: string; title: string; kind: string | null; findings: Finding[] };
function resultsOf(release: ParsedRelease): Map<string, ResultInfo> {
  const out = new Map<string, ResultInfo>();
  for (const r of arr(obj(release.assessmentResults?.["assessment-results"]).results)) {
    const uuid = str(r.uuid);
    if (!uuid) continue;
    out.set(uuid, {
      uuid,
      title: str(r.title) ?? "Assessment result",
      kind: prop(r, "result-kind"),
      findings: arr(r.findings).flatMap((f) => (str(f.uuid) ? [{ uuid: str(f.uuid)!, title: str(f.title) ?? "Finding", state: str(obj(obj(f.target).status).state), outcome: prop(f, "check-up-outcome"), resultUuid: uuid }] : [])),
    });
  }
  return out;
}

type Milestone = { uuid: string; title: string; planned: string | null; completed: string | null };
type PoamRisk = { uuid: string; title: string; status: string | null; deadline: string | null; milestones: Map<string, Milestone> };
/** The Risks that are POA&M items, by Risk uuid. */
function poamRisks(release: ParsedRelease): Map<string, PoamRisk> {
  const doc = obj(release.poam?.["plan-of-action-and-milestones"]);
  const onPlan = new Set(arr(doc["poam-items"]).flatMap((i) => arr(i["related-risks"]).map((r) => str(r["risk-uuid"]) ?? "")));
  const out = new Map<string, PoamRisk>();
  for (const r of arr(doc.risks)) {
    const uuid = str(r.uuid);
    if (!uuid || !onPlan.has(uuid)) continue;
    const milestones = new Map<string, Milestone>();
    for (const rem of arr(r.remediations))
      for (const t of arr(rem.tasks)) {
        const id = str(t.uuid);
        if (id) milestones.set(id, { uuid: id, title: str(t.title) ?? "Milestone", planned: day(str(obj(obj(t.timing)["on-date"]).date)), completed: prop(t, "completed-date") });
      }
    out.set(uuid, { uuid, title: str(r.title) ?? "Risk", status: prop(r, "risk-status"), deadline: day(str(r.deadline)), milestones });
  }
  return out;
}

const byLabel = (a: Change, b: Change) => (a.label < b.label ? -1 : a.label > b.label ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

const historyLine = (h: StatusChangeRow): HistoryLine => ({ at: h.changedAt.toISOString(), by: h.actorName, from: h.fromStatus, to: h.toStatus });

/**
 * What changed from `from` to `to` (the older release first; the caller orders them), with `history` the System's status
 * history rows, of which only those between the two creation times (after `from`, up to `to`) are used. Comparing a release with
 * itself gives no change anywhere.
 */
export function compareReleases(systemId: string, from: ParsedRelease, to: ParsedRelease, history: StatusChangeRow[]): Comparison {
  const sections: Record<SectionName, Change[]> = { scope: [], implementation: [], evidence: [], assessment: [], remediation: [] };
  const fromControls = catalogControls(from);
  const toControls = catalogControls(to);
  const controlLabel = (id: string) => {
    const info = toControls.get(id) ?? fromControls.get(id);
    return info ? `${info.code}${info.title ? " " + info.title : ""}` : id;
  };

  const between = history.filter((h) => h.changedAt.getTime() > from.createdAt.getTime() && h.changedAt.getTime() <= to.createdAt.getTime());
  const ordered = [...between].sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime() || (a.id < b.id ? -1 : 1));

  // ---- Scope ----
  const fromScope = new Set(scopeOf(from));
  const toScope = new Set(scopeOf(to));
  for (const id of toScope) if (!fromScope.has(id)) sections.scope.push({ key: `control:${id}`, label: controlLabel(id), kind: "added", details: [{ text: "Added to the Profile" }], history: [] });
  for (const id of fromScope) if (!toScope.has(id)) sections.scope.push({ key: `control:${id}`, label: controlLabel(id), kind: "removed", details: [{ text: "Removed from the Profile" }], history: [] });

  // ---- Implementation ----
  const fromReqs = requirements(from);
  const toReqs = requirements(to);
  sections.implementation = compareImplementation(systemId, fromReqs, toReqs, controlLabel, ordered);

  // ---- Evidence ----
  const fromEvidence = evidenceOf(from, fromReqs);
  const toEvidence = evidenceOf(to, toReqs);
  const evidenceLabel = (e: EvidenceInfo) => (e.controlId ? `${e.title} (${controlLabel(e.controlId)})` : e.title);
  for (const [uuid, e] of toEvidence) {
    const old = fromEvidence.get(uuid);
    if (!old) {
      sections.evidence.push({ key: `evidence:${uuid}`, label: evidenceLabel(e), kind: "added", details: [{ text: "Evidence added" }, ...(e.expires ? [{ text: "Expires", to: e.expires }] : [])], history: [] });
      continue;
    }
    const details: Detail[] = [];
    if (old.hash !== e.hash) details.push({ text: "File hash", from: old.hash ?? "none", to: e.hash ?? "none" });
    if (old.expires !== e.expires) details.push({ text: "Expires", from: old.expires ?? "no date", to: e.expires ?? "no date" });
    if (details.length > 0) sections.evidence.push({ key: `evidence:${uuid}`, label: evidenceLabel(e), kind: "changed", details, history: [] });
  }
  for (const [uuid, e] of fromEvidence) if (!toEvidence.has(uuid)) sections.evidence.push({ key: `evidence:${uuid}`, label: evidenceLabel(e), kind: "removed", details: [{ text: "Evidence removed" }], history: [] });

  // ---- Assessment ----
  sections.assessment = compareAssessment(from, to);

  // ---- Remediation ----
  sections.remediation = compareRemediation(from, to, ordered);

  for (const name of Object.keys(sections) as SectionName[]) sections[name].sort(byLabel);
  return { from: from.number, to: to.number, sections, total: Object.values(sections).reduce((n, s) => n + s.length, 0) };
}

function compareImplementation(
  systemId: string,
  fromReqs: ReadonlyMap<string, Requirement>,
  toReqs: ReadonlyMap<string, Requirement>,
  controlLabel: (id: string) => string,
  ordered: readonly StatusChangeRow[],
): Change[] {
  const implementation = new Map<string, Change>();
  const implOf = (controlId: string): Change => {
    let c = implementation.get(controlId);
    if (!c) implementation.set(controlId, (c = { key: `control:${controlId}`, label: controlLabel(controlId), kind: "changed", details: [], history: [] }));
    return c;
  };
  for (const [controlId, now] of toReqs) {
    const before = fromReqs.get(controlId);
    if (!before) continue;
    if (before.effective !== now.effective) implOf(controlId).details.push({ text: "Effective status", from: before.effective && humanize(before.effective), to: now.effective && humanize(now.effective) });
    if (before.source !== now.source) implOf(controlId).details.push({ text: "Effective source", from: before.source && humanize(before.source), to: now.source && humanize(now.source) });
    for (const [uuid, c] of now.components) {
      const old = before.components.get(uuid);
      if (!old) implOf(controlId).details.push({ text: `By component added: ${c.title}` });
      else {
        if (old.state !== c.state) implOf(controlId).details.push({ text: `${c.title}: implementation status`, from: old.state && humanize(old.state), to: c.state && humanize(c.state) });
        if (old.description !== c.description) implOf(controlId).details.push({ text: `${c.title}: description changed`, from: old.description, to: c.description });
      }
    }
    for (const [uuid, c] of before.components) if (!now.components.has(uuid)) implOf(controlId).details.push({ text: `By component removed: ${c.title}` });
  }
  // The "why": status-history rows of Control Assessments, by the Control's implemented-requirement uuid.
  const controlOfUuid = new Map<string, string>();
  for (const r of [...fromReqs.values(), ...toReqs.values()]) controlOfUuid.set(r.uuid, r.controlId);
  for (const h of ordered.filter((x) => x.subjectType === "CONTROL_ASSESSMENT" && x.controlId)) {
    const controlId = controlOfUuid.get(oscalUuid("ImplementedRequirement", systemId, h.controlId!));
    if (controlId === undefined) {
      const key = `assessment:${h.controlId}`;
      const c = implementation.get(key) ?? { key, label: "A Control Assessment of a Control in neither release", kind: "changed" as const, details: [{ text: "Status changed" }], history: [] };
      c.history.push(historyLine(h));
      implementation.set(key, c);
    } else {
      const c = implOf(controlId);
      if (c.details.length === 0) c.details.push({ text: "Status changed" });
      c.history.push(historyLine(h));
    }
  }
  return [...implementation.values()].filter((c) => c.details.length > 0);
}

function compareAssessment(from: ParsedRelease, to: ParsedRelease): Change[] {
  const assessment: Change[] = [];
  const fromResults = resultsOf(from);
  const toResults = resultsOf(to);
  const findingLine = (f: Finding): Detail => ({ text: `Finding: ${f.title}`, to: f.state && humanize(f.state) });
  for (const [uuid, r] of toResults)
    if (!fromResults.has(uuid)) assessment.push({ key: `result:${uuid}`, label: r.title, kind: "added", details: [{ text: `New assessment result with ${r.findings.length} finding${r.findings.length === 1 ? "" : "s"}` }, ...r.findings.map(findingLine)], history: [] });
  for (const [uuid, r] of fromResults)
    if (!toResults.has(uuid)) assessment.push({ key: `result:${uuid}`, label: r.title, kind: "removed", details: [{ text: "Assessment result no longer in the release" }], history: [] });
  const findings = (m: Map<string, ResultInfo>) => new Map([...m.values()].flatMap((r) => r.findings.map((f) => [f.uuid, f] as const)));
  const fromFindings = findings(fromResults);
  const toFindings = findings(toResults);
  for (const [uuid, f] of toFindings) {
    const old = fromFindings.get(uuid);
    if (old) {
      const details: Detail[] = [];
      if (old.state !== f.state) details.push({ text: "Finding state", from: old.state && humanize(old.state), to: f.state && humanize(f.state) });
      if (old.outcome !== f.outcome) details.push({ text: "Outcome", from: old.outcome && humanize(old.outcome), to: f.outcome && humanize(f.outcome) });
      if (details.length > 0) assessment.push({ key: `finding:${uuid}`, label: f.title, kind: "changed", details, history: [] });
    } else if (fromResults.has(f.resultUuid)) {
      assessment.push({ key: `finding:${uuid}`, label: f.title, kind: "added", details: [findingLine(f)], history: [] });
    }
  }
  for (const [uuid, f] of fromFindings) if (!toFindings.has(uuid) && toResults.has(f.resultUuid)) assessment.push({ key: `finding:${uuid}`, label: f.title, kind: "removed", details: [{ text: "Finding removed" }], history: [] });
  return assessment;
}

function compareRemediation(from: ParsedRelease, to: ParsedRelease, ordered: readonly StatusChangeRow[]): Change[] {
  const fromRisks = poamRisks(from);
  const toRisks = poamRisks(to);
  const remediation = new Map<string, Change>();
  const remOf = (uuid: string, title: string): Change => {
    let c = remediation.get(uuid);
    if (!c) remediation.set(uuid, (c = { key: `risk:${uuid}`, label: title, kind: "changed", details: [], history: [] }));
    return c;
  };
  for (const [uuid, r] of toRisks) {
    const old = fromRisks.get(uuid);
    if (!old) {
      const c = remOf(uuid, r.title);
      c.kind = "added";
      c.details.push({ text: "Opened on the plan" }, ...(r.deadline ? [{ text: "Deadline", to: r.deadline }] : []), ...(r.status ? [{ text: "Status", to: humanize(r.status) }] : []));
      continue;
    }
    const c = remOf(uuid, r.title);
    if (old.status !== r.status) c.details.push({ text: "Status", from: old.status && humanize(old.status), to: r.status && humanize(r.status) });
    if (old.deadline !== r.deadline) c.details.push({ text: "Deadline moved", from: old.deadline ?? "no deadline", to: r.deadline ?? "no deadline" });
    appendMilestoneChanges(c.details, old.milestones, r.milestones);
  }
  for (const [uuid, r] of fromRisks) {
    if (toRisks.has(uuid)) continue;
    const c = remOf(uuid, r.title);
    c.kind = "removed";
    c.details.push({ text: "Left the plan (no longer open or accepted)" });
  }
  const riskTitle = (uuid: string) => toRisks.get(uuid)?.title ?? fromRisks.get(uuid)?.title ?? null;
  for (const h of ordered.filter((x) => x.subjectType === "RISK")) {
    const uuid = oscalUuid("Risk", h.subjectId);
    const c = remOf(uuid, riskTitle(uuid) ?? "A Risk in neither release's plan");
    if (c.details.length === 0) c.details.push({ text: "Status changed" });
    c.history.push(historyLine(h));
  }
  return [...remediation.values()].filter((c) => c.details.length > 0);
}

function appendMilestoneChanges(
  details: Detail[],
  before: ReadonlyMap<string, Milestone>,
  after: ReadonlyMap<string, Milestone>,
): void {
  for (const [mid, m] of after) {
    const prev = before.get(mid);
    if (!prev) details.push({ text: `Milestone added: ${m.title}`, to: m.planned });
    else {
      if (!prev.completed && m.completed) details.push({ text: `Milestone completed: ${m.title}`, to: m.completed });
      else if (prev.completed && !m.completed) details.push({ text: `Milestone reopened: ${m.title}` });
      if (prev.planned !== m.planned) details.push({ text: `Milestone date moved: ${m.title}`, from: prev.planned, to: m.planned });
    }
  }
  for (const [mid, m] of before) if (!after.has(mid)) details.push({ text: `Milestone removed: ${m.title}` });
}
