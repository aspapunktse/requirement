import type { ChipTone } from "@/components/ui/StatusChip";
import type { CorrectiveActionLane } from "@/lib/corrective-action-rules";
import type { CorrectiveActionQueueItem } from "@/lib/corrective-action-queue";
import { CORRECTIVE_ACTION_STATUS_LABEL } from "@/lib/corrective-action-rules";

/** What the queue page (#595) says about each lane: proposal A's wording, and its colour on the Register tokens. */
export const LANES: { key: CorrectiveActionLane; title: string; note: string; color: string; tone?: "danger" | "warn" }[] = [
  { key: "TO_VERIFY", title: "To verify", note: "Submitted, waiting for an Internal Auditor", color: "var(--rg-accent)" },
  { key: "NEEDS_TEAM", title: "Needs the audit team", note: "Unassigned, no due date or needs reassignment", color: "var(--rg-danger)", tone: "danger" },
  { key: "WITH_ASSIGNEE", title: "With the assignee", note: "To fix or returned, overdue first", color: "var(--rg-gold)", tone: "warn" },
  { key: "PAUSED", title: "Paused", note: "The System is closed; read-only", color: "var(--rg-muted)" },
  { key: "VERIFIED", title: "Verified", note: "Closed by an Internal Auditor", color: "var(--rg-success)" },
];

/** The four lanes with a stat card that filters the queue; Verified has none. */
export const FILTER_LANES = LANES.slice(0, 4);

export type QueueFilter = (typeof FILTER_LANES)[number]["key"];

export function laneCounts(items: CorrectiveActionQueueItem[]): Record<CorrectiveActionLane, number> {
  const counts: Record<CorrectiveActionLane, number> = { TO_VERIFY: 0, NEEDS_TEAM: 0, WITH_ASSIGNEE: 0, PAUSED: 0, VERIFIED: 0 };
  for (const item of items) counts[item.lane] += 1;
  return counts;
}

export function targetName(item: CorrectiveActionQueueItem): string {
  return item.target.kind === "system" ? item.target.name : "Organization";
}

/** The status chip of a row: the action's own state, or Paused while its System is closed. */
export function statusChip(item: CorrectiveActionQueueItem): { tone: ChipTone; label: string } {
  if (item.lane === "PAUSED") return { tone: "neutral", label: "Paused" };
  return {
    tone: item.status === "VERIFIED" ? "success" : item.status === "RETURNED" ? "warn" : item.status === "SUBMITTED" ? "accent" : "neutral",
    label: CORRECTIVE_ACTION_STATUS_LABEL[item.status],
  };
}

/** The due chip of a row, or null when there is nothing to say (a Verified action's date is history). */
export function dueChip(item: CorrectiveActionQueueItem): { tone: ChipTone; label: string } | null {
  if (item.lane === "VERIFIED") return null;
  if (item.dueDate === null) return { tone: "warn", label: "No due date" };
  return item.overdue ? { tone: "danger", label: `Overdue · due ${item.dueDate}` } : { tone: "neutral", label: `Due ${item.dueDate}` };
}

/** The flag chip of a row for what the audit team has to fix first, or null. An unassigned action says so in the row's text. */
export function flagChip(item: CorrectiveActionQueueItem): { tone: ChipTone; label: string } | null {
  if (item.lane === "NEEDS_TEAM" && item.reason === "NEEDS_REASSIGNMENT") return { tone: "danger", label: "Needs reassignment" };
  if (item.lane === "NEEDS_TEAM" && item.reason === "UNASSIGNED") return { tone: "warn", label: "Unassigned" };
  return null;
}

export const queueHref = (id: string) => `/corrective-actions?action=${encodeURIComponent(id)}`;
