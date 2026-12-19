import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";
import { formatDay } from "@/lib/format";
import { WAIVER_REMINDER_DAYS, WAIVER_STATE_LABEL, type WaiverState } from "@/lib/waiver-approval-rules";

/**
 * How the Waiver Approval queue, the Control drawer and the reports read a list of Waiver Approvals (#606, slice 4 of #550). Pure and
 * Prisma-free, so client components import it. Nothing here is stored: the lane and the days left are derived on every read from the
 * state (`waiverState`, which already folds in expiry) and the UTC day, and none of it touches a Control Assessment's status or scoring.
 *
 * The database allows at most one APPROVED row and one PENDING row per System and Control, so a Control has at most one current or
 * expired term and at most one request waiting; the other rows are history.
 */

/** The queue's lanes, in the order the page shows them (design proposal A "Approver's queue"). `NONE` holds Waived Assessments with no approval. */
export type WaiverLane = "WAITING" | "EXPIRING" | "EXPIRED" | "CURRENT" | "NONE" | "CLOSED";

export const WAIVER_LANES: { key: WaiverLane; title: string; note: string; color: string; tone?: "danger" | "warn" | "ok" }[] = [
  { key: "WAITING", title: "Waiting for a decision", note: "Pending requests and renewals", color: "var(--rg-accent)" },
  { key: "EXPIRING", title: "Expiring in 30 days", note: "Current, last valid day within 30 days", color: "var(--rg-gold)", tone: "warn" },
  { key: "EXPIRED", title: "Expired, still Waived", note: "Expired with nothing newer", color: "var(--rg-danger)", tone: "danger" },
  { key: "CURRENT", title: "Current", note: "In force, more than 30 days left", color: "var(--rg-success)", tone: "ok" },
  { key: "NONE", title: "Waived, no approval", note: "Waived before approvals existed", color: "var(--rg-gold)" },
  { key: "CLOSED", title: "Closed records", note: "Rejected, withdrawn, revoked, ended, replaced, older terms", color: "var(--rg-muted)" },
];

/** The four lanes that have a stat card, as the prototype's; the other two are listed only. */
export const WAIVER_FILTER_LANES = WAIVER_LANES.slice(0, 4);

export type WaiverLaneItem = {
  id: string;
  systemId: string;
  controlId: string;
  state: WaiverState;
  /** `YYYY-MM-DD`, the last valid UTC day of an approval. */
  expiresOn: string | null;
  requestedAt: string;
  decidedAt: string | null;
  renewsId: string | null;
};

const DAY_MS = 86_400_000;

/** Whole days from `today` to `expiresOn` (both `YYYY-MM-DD`): 0 on the last valid day, negative after it. */
export function waiverDaysLeft(expiresOn: string, today: string): number {
  return Math.round((Date.parse(`${expiresOn.slice(0, 10)}T00:00:00.000Z`) - Date.parse(`${today.slice(0, 10)}T00:00:00.000Z`)) / DAY_MS);
}

export const waiverControlKey = (item: { systemId: string; controlId: string }) => `${item.systemId}:${item.controlId}`;

/** The keys of the Controls that have a request waiting for a decision. */
export function pendingControlKeys(items: WaiverLaneItem[]): Set<string> {
  return new Set(items.filter((item) => item.state === "PENDING").map(waiverControlKey));
}

/**
 * The lane of one record. A request waits; a current approval is Current, or Expiring within the reminder window; an expired one is
 * Expired while nothing newer waits (a request for the same Control moves it to Closed records: the request carries the work);
 * every other state is a closed record.
 */
export function waiverLane(item: WaiverLaneItem, pending: Set<string>, today: string): Exclude<WaiverLane, "NONE"> {
  if (item.state === "PENDING") return "WAITING";
  if (item.state === "APPROVED") return item.expiresOn !== null && waiverDaysLeft(item.expiresOn, today) <= WAIVER_REMINDER_DAYS ? "EXPIRING" : "CURRENT";
  if (item.state === "EXPIRED") return pending.has(waiverControlKey(item)) ? "CLOSED" : "EXPIRED";
  return "CLOSED";
}

/**
 * The record that stands for a Control: its current approval, else the request waiting, else the newest decided or requested one.
 * Used for the single "Waiver Approval" state shown beside a Control (the drawer, the Statement of Applicability).
 */
export function latestPerControl<T extends WaiverLaneItem>(items: T[]): Map<string, T> {
  const best = new Map<string, T>();
  const rank = (item: T) => (item.state === "APPROVED" ? 2 : item.state === "PENDING" ? 1 : 0);
  const stamp = (item: T) => item.decidedAt ?? item.requestedAt;
  for (const item of items) {
    const key = waiverControlKey(item);
    const held = best.get(key);
    if (!held || rank(item) > rank(held) || (rank(item) === rank(held) && (stamp(item) > stamp(held) || (stamp(item) === stamp(held) && item.id > held.id)))) best.set(key, item);
  }
  return best;
}

const tookEffect = (item: { state: WaiverState }) => item.state !== "PENDING" && item.state !== "REJECTED" && item.state !== "WITHDRAWN";

/**
 * The renewal history of the Waiver Approval family `id` belongs to (`renewsId` links a request to the approval it renews). It is the
 * same whichever record of the family is selected: `terms` are the records that took effect (approved, later replaced, revoked,
 * ended or expired), oldest first, chained from the root ancestor; `attempts` are every other request of the family (rejected,
 * withdrawn or still waiting), which are never terms, oldest first. Both are empty when `id` isn't among `items`.
 */
export function renewalLine<T extends { id: string; state: WaiverState; renewsId: string | null; requestedAt?: string }>(items: T[], id: string): { terms: T[]; attempts: T[] } {
  const byId = new Map(items.map((item) => [item.id, item]));
  const selected = byId.get(id);
  if (!selected) return { terms: [], attempts: [] };
  const children = (parent: string) => items.filter((item) => item.renewsId === parent);
  let root = selected;
  const climbed = new Set([root.id]);
  for (let up = root.renewsId ? byId.get(root.renewsId) : undefined; up && !climbed.has(up.id); up = up.renewsId ? byId.get(up.renewsId) : undefined) {
    root = up;
    climbed.add(up.id);
  }
  const family: T[] = [];
  const seen = new Set<string>();
  for (const queue = [root]; queue.length > 0; ) {
    const next = queue.shift()!;
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    family.push(next);
    queue.push(...children(next.id));
  }
  const terms: T[] = [];
  const chained = new Set<string>();
  for (let next: T | undefined = tookEffect(root) ? root : undefined; next && !chained.has(next.id); next = children(next.id).find(tookEffect)) {
    terms.push(next);
    chained.add(next.id);
  }
  const attempts = family.filter((item) => !chained.has(item.id)).sort((x, y) => (x.requestedAt ?? "").localeCompare(y.requestedAt ?? ""));
  return { terms, attempts };
}

/** Counts of the records that matter in a report: waiting, current (Approved and not expired) and expired with nothing waiting. */
export type WaiverCounts = { pending: number; current: number; expired: number };

export const NO_WAIVER_COUNTS: WaiverCounts = { pending: 0, current: 0, expired: 0 };

export function countWaiverApprovals(items: WaiverLaneItem[]): WaiverCounts {
  const pending = pendingControlKeys(items);
  const counts: WaiverCounts = { pending: 0, current: 0, expired: 0 };
  for (const item of items) {
    if (item.state === "PENDING") counts.pending += 1;
    else if (item.state === "APPROVED") counts.current += 1;
    else if (item.state === "EXPIRED" && !pending.has(waiverControlKey(item))) counts.expired += 1;
  }
  return counts;
}

/** What a report says about one Control's Waiver Approval: the state, or none (a Waived Assessment with no time-limited approval). */
export function waiverStateText(state: WaiverState | "NONE", expiresOn: string | null): string {
  if (state === "NONE") return "Waived, no time-limited approval";
  const label = WAIVER_STATE_LABEL[state];
  return expiresOn && (state === "APPROVED" || state === "EXPIRED") ? `${label}, through ${expiresOn}` : label;
}

export type WaiverTimelineEvent = { key: string; at: string | null; title: string; who: string | null; reason: string | null };

/** The record of one Waiver Approval as the panel and the Control drawer list it: who did what, when and why, oldest first. */
export function waiverTimeline(approval: WaiverApprovalDetail): WaiverTimelineEvent[] {
  const events: WaiverTimelineEvent[] = [
    { key: "requested", at: approval.requestedAt, title: approval.renewsId ? "Renewal requested" : "Requested", who: approval.requestedBy.name, reason: approval.rationale },
  ];
  if (approval.decidedBy && approval.decidedAt) {
    const rejected = approval.status === "REJECTED";
    events.push({ key: "decided", at: approval.decidedAt, title: rejected ? "Rejected" : "Approved", who: approval.decidedBy.name, reason: approval.decisionReason });
    if (!rejected && approval.termReason) events.push({ key: "shortened", at: approval.decidedAt, title: "Term shortened", who: approval.decidedBy.name, reason: approval.termReason });
  }
  if (approval.endedAt) {
    const title = approval.status === "WITHDRAWN" ? "Withdrawn" : approval.status === "REVOKED" ? "Revoked" : "Ended";
    events.push({
      key: "ended",
      at: approval.endedAt,
      title,
      who: approval.status === "ENDED" ? null : (approval.endedBy?.name ?? null),
      reason: approval.status === "ENDED" ? (approval.endCauseLabel ?? approval.endReason) : approval.endReason,
    });
  }
  if (approval.state === "EXPIRED" && approval.expiresOn) events.push({ key: "expired", at: null, title: `Expired after ${formatDay(`${approval.expiresOn}T00:00:00.000Z`)}`, who: null, reason: null });
  if (approval.state === "SUPERSEDED" && approval.supersededById) events.push({ key: "superseded", at: null, title: "Replaced by its renewal", who: null, reason: null });
  return events;
}
