import type { ControlAssessmentStatus, OnboardingStatus, RiskSeverity, RiskStatus } from "@prisma/client";
import type { EffectiveSource } from "@/lib/effective-status";
import { formatDay } from "@/lib/format";
import {
  RISK_LEVELS,
  TAB_KEYS,
  type AttentionItem,
  type DecisionStep,
  type NextStep,
  type SourceKey,
  type TabKey,
} from "./system-page-types";

export { formatDay };

/**
 * The rules behind the System page (design proposal A "Cockpit", issue #243), pure so the server loader
 * and the client component share them and tests can run every case.
 */

/**
 * What a URL hash names: a tab (`#controls`), and on the Controls tab optionally one Control whose drawer
 * is open (`#controls/A.5.13`, the code URL-encoded). Anything unknown is the Overview; a Control code on
 * any other tab, or one that can't be decoded, is ignored.
 */
export function parseHash(hash: string): { tab: TabKey; controlCode: string | null } {
  const [key, ...rest] = hash.replace(/^#/, "").split("/");
  // A Risk's deep link (`#risk-<id>`, #360) is on the Risks tab.
  if (riskIdFromHash(hash) !== null) return { tab: "risks", controlCode: null };
  if (!(TAB_KEYS as readonly string[]).includes(key)) return { tab: "overview", controlCode: null };
  const tab = key as TabKey;
  if (tab !== "controls" || rest.length === 0) return { tab, controlCode: null };
  try {
    const code = decodeURIComponent(rest.join("/"));
    return { tab, controlCode: code === "" ? null : code };
  } catch {
    return { tab, controlCode: null };
  }
}

/** The Risk a deep link names (`#risk-<id>`, #360), or null. Opens the Risks tab with that Risk's row expanded. */
export function riskIdFromHash(hash: string): string | null {
  const match = /^#?risk-(.+)$/.exec(hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/** The tabs a System shows: the Evaluation tab only for a staged one. */
export function visibleTabs(staged: boolean): TabKey[] {
  return TAB_KEYS.filter((key) => key !== "evaluation" || staged);
}

/** The tab a URL hash names (`#controls`); anything else is the Overview. */
export function tabFromHash(hash: string): TabKey {
  return parseHash(hash).tab;
}

/** The hash that opens a Control's drawer on the Controls tab: `#controls/A.5.13`. */
export function controlHash(code: string): string {
  return `#controls/${encodeURIComponent(code)}`;
}

/**
 * The link to one Assessment Query (#695): the Controls tab with the Control's drawer open, and `?query=` naming
 * which of the Control's Queries to bring into view. Every task that stands for a Query links here.
 */
export function queryHref(systemId: string, controlCode: string, queryId: string): string {
  return `/systems/${systemId}?query=${encodeURIComponent(queryId)}${controlHash(controlCode)}`;
}

/** The Assessment Query a URL's query string names (`?query=<id>`), or null. */
export function queryIdFromSearch(search: string): string | null {
  return new URLSearchParams(search).get("query") || null;
}

/** Done means Fulfilled, Waived or Not applicable: nothing is left to do on the Control. */
export function controlIsDone(status: ControlAssessmentStatus): boolean {
  return status === "FULFILLED" || status === "WAIVED" || status === "NOT_APPLICABLE";
}

/** Where a Control's effective status comes from, for the "Where the status comes from" bars. */
export function sourceKeyOf(source: EffectiveSource): SourceKey {
  switch (source.kind) {
    case "SYSTEM":
      return "system";
    case "ORGANIZATION":
    case "ORGANIZATION_DIRECT":
      return "organization";
    case "PROVIDER":
      return source.type === "SHARED" ? "provider-shared" : "provider-full";
  }
}

/**
 * The one action that comes next for the acting user in the header (decision 2a on #243), by the very
 * rules the APIs enforce, so it never offers an action the API would refuse and never hides one it allows:
 * - Submit for review: a Draft, for whoever `canSubmit` (`POST /api/systems/[id]/submit`); shown but disabled
 *   (`blockedBy` > 0) while mandatory Controls are not addressed or the System has no Sensitivity Level, as the route refuses then (decision 6a on #243, #290);
 * - Approve… / Reject: an In Review System with an open Review Step the user may decide
 *   (`userCanDecideStep`, which `GET /api/systems/[id]/approvals` reports as `canDecide`);
 * - Mark Onboarded: an ATO System, for whoever `canMarkOnboarded` (`POST .../onboard`).
 * Nothing for a Rejected, Not selected or Onboarded System, whose APIs refuse every one of them.
 */
export function nextStepFor(input: {
  status: OnboardingStatus;
  canSubmit: boolean;
  canMarkOnboarded: boolean;
  /** The open Review Steps of the current round the user may decide. */
  decidableSteps: DecisionStep[];
  /** Mandatory Controls not yet addressed (`getUnaddressedMandatoryControls`): the submit route refuses while there are any. */
  unaddressedMandatory?: number;
  /** The System has no Sensitivity Level: the submit route refuses (#290). */
  missingSensitivityLevel?: boolean;
  /** The level is below the System's Information Types: the submit route refuses (ADR 0012). */
  belowInformationTypes?: boolean;
  /** A staged System (#328) has its own submit on the Evaluation tab; the classic routes refuse it, so the header offers nothing. */
  staged?: boolean;
}): NextStep {
  // A staged System has its own steps on the Evaluation tab; the one classic action left is Mark Onboarded, once OG3 authorized it (#330).
  if (input.staged) return input.status === "APPROVED" && input.canMarkOnboarded ? { kind: "onboard" } : { kind: "none" };
  switch (input.status) {
    case "DRAFT":
      return input.canSubmit
        ? { kind: "submit", blockedBy: input.unaddressedMandatory ?? 0, ...(input.missingSensitivityLevel && { needsSensitivityLevel: true as const }), ...(input.belowInformationTypes && { belowInformationTypes: true as const }) }
        : { kind: "none" };
    case "IN_REVIEW":
      return input.decidableSteps.length > 0 ? { kind: "decide", steps: input.decidableSteps } : { kind: "none" };
    case "APPROVED":
      return input.canMarkOnboarded ? { kind: "onboard" } : { kind: "none" };
    case "REJECTED":
    case "ONBOARDED":
    case "NOT_SELECTED":
      return { kind: "none" };
  }
}

export type LifecycleStage = { key: "DRAFT" | "IN_REVIEW" | "APPROVED" | "ONBOARDED"; label: string; state: "past" | "now" | "todo"; tone?: "danger" };

/**
 * Draft → In review → ATO → Onboarded, with the steps before the current one marked past. A Rejected
 * System stands on the In review step, labelled Rejected. An Onboarded System has finished all four.
 */
export function lifecycleStages(status: OnboardingStatus): LifecycleStage[] {
  const order = ["DRAFT", "IN_REVIEW", "APPROVED", "ONBOARDED"] as const;
  const labels = { DRAFT: "Draft", IN_REVIEW: "In review", APPROVED: "ATO", ONBOARDED: "Onboarded" };
  // A Not selected System (#376) stands on the Draft step, labelled Not selected: the stage it keeps is on the Evaluation tab.
  const at = status === "REJECTED" ? 1 : status === "NOT_SELECTED" ? 0 : order.indexOf(status);
  return order.map((key, index): LifecycleStage => {
    if (status === "REJECTED" && key === "IN_REVIEW") return { key, label: "Rejected", state: "now", tone: "danger" };
    if (status === "NOT_SELECTED" && key === "DRAFT") return { key, label: "Not selected", state: "now" };
    const state = status === "ONBOARDED" ? "past" : index < at ? "past" : index === at ? "now" : "todo";
    return { key, label: labels[key], state };
  });
}

/** The line under the stepper: who submitted it and when, and what it is waiting for. */
export function lifecycleNote(input: {
  status: OnboardingStatus;
  ownerName: string;
  /** When the latest Review Round was submitted, and by whom (null when unknown). */
  submittedAt: string | null;
  submittedBy: string | null;
  /** When the last Review Step approved it, when known. */
  approvedAt: string | null;
  onboardedAt: string | null;
  /** The System has been through a Review Round before. */
  hasEarlierRound: boolean;
  stepsApproved: number;
  stepsTotal: number;
}): string {
  switch (input.status) {
    case "DRAFT":
      return input.hasEarlierRound
        ? `Returned to Draft after a review · waiting for ${input.ownerName}'s resubmission`
        : `Not submitted yet · ${input.ownerName} is still assembling the System`;
    case "IN_REVIEW": {
      const submitted = input.submittedAt
        ? `Submitted ${formatDay(input.submittedAt)}${input.submittedBy ? ` by ${input.submittedBy}` : ""}`
        : "Submitted for review";
      const progress = input.stepsTotal > 1 ? ` (${input.stepsApproved} of ${input.stepsTotal} Review Steps approved)` : "";
      return `${submitted} · waiting for a Reviewer's decision${progress}`;
    }
    case "REJECTED":
      return `Rejected${input.submittedAt ? ` after the review submitted ${formatDay(input.submittedAt)}` : ""} · waiting for ${input.ownerName}'s resubmission`;
    case "APPROVED":
      return `ATO${input.approvedAt ? ` ${formatDay(input.approvedAt)}` : ""} · waiting for ${input.ownerName} or an Admin to mark it Onboarded`;
    case "NOT_SELECTED":
      return "Not selected: it lost a Comparison and is closed · an Admin can reopen it";
    case "ONBOARDED":
      return input.onboardedAt ? `Onboarded ${formatDay(input.onboardedAt)}` : "Onboarded";
  }
}

const cap = (text: string) => text.charAt(0) + text.slice(1).toLowerCase();
const QUERY_TITLE_LIMIT = 90;

/**
 * What needs attention on the System, most pressing first: the open Assessment Queries the user can act
 * on, then the mandatory Controls this System assesses itself that are still Not started, then the open
 * Risks, worst first. Each item says which tab its Open button goes to.
 */
export function buildAttention(input: {
  queries: { id: string; controlCode: string; controlTitle: string; body: string }[];
  controls: { id: string; code: string; title: string; mandatory: boolean; status: ControlAssessmentStatus; source: SourceKey }[];
  risks: { id: string; title: string; severity: RiskSeverity; status: RiskStatus }[];
}): AttentionItem[] {
  const queries = input.queries.map(
    (query): AttentionItem => ({
      id: `query-${query.id}`,
      kind: "query",
      title: query.body.length > QUERY_TITLE_LIMIT ? `${query.body.slice(0, QUERY_TITLE_LIMIT - 1).trimEnd()}…` : query.body || `Question on ${query.controlCode}`,
      note: `Open question on ${query.controlCode} ${query.controlTitle}`,
      tone: "warn",
      tab: "controls",
      controlCode: query.controlCode,
    }),
  );
  const controls = input.controls
    .filter((control) => control.mandatory && control.source === "system" && control.status === "NOT_STARTED")
    .map(
      (control): AttentionItem => ({
        id: `control-${control.id}`,
        kind: "control",
        title: `${control.code} ${control.title}`,
        note: "Mandatory, no Assessment yet",
        tone: "danger",
        tab: "controls",
        controlCode: control.code,
      }),
    );
  const risks = input.risks
    .filter((risk) => risk.status === "OPEN")
    .sort((a, b) => RISK_LEVELS.indexOf(b.severity) - RISK_LEVELS.indexOf(a.severity) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    .map(
      (risk): AttentionItem => ({
        id: `risk-${risk.id}`,
        kind: "risk",
        title: risk.title,
        note: `${cap(risk.severity)} Risk, open`,
        tone: risk.severity === "CRITICAL" || risk.severity === "HIGH" ? "danger" : "warn",
        tab: "risks",
      }),
    );
  return [...queries, ...controls, ...risks];
}

/** Open Risks counted by severity (row) and likelihood (column), both indexed by `RISK_LEVELS`. */
export function riskGridOf(risks: { severity: RiskSeverity; likelihood: RiskSeverity; status: RiskStatus }[]): number[][] {
  const grid = RISK_LEVELS.map(() => RISK_LEVELS.map(() => 0));
  for (const risk of risks) {
    if (risk.status === "OPEN") grid[RISK_LEVELS.indexOf(risk.severity)][RISK_LEVELS.indexOf(risk.likelihood)] += 1;
  }
  return grid;
}
