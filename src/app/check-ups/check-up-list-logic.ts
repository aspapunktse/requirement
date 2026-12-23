import type { CheckUpOutcome } from "@prisma/client";
import { CHECK_UP_OUTCOME_LABEL } from "@/lib/check-up-evaluation-rules";
import type { CheckUpListRow } from "@/lib/check-up-list";
import { checkUpOutcomeTone, type ChipTone } from "@/lib/status-tones";

/** The pure side of the Check-ups list (#506): the chip a Check-up wears, the stat-card filters and the due line. */

export function checkUpChip(checkUp: {
  withdrawn: boolean;
  outcome: CheckUpOutcome | null;
  answered: boolean;
  overdue: boolean;
  open: boolean;
}): { tone: ChipTone; label: string } {
  if (checkUp.withdrawn) return { tone: "neutral", label: "Withdrawn" };
  if (checkUp.outcome) return { tone: checkUpOutcomeTone(checkUp.outcome), label: CHECK_UP_OUTCOME_LABEL[checkUp.outcome] };
  if (checkUp.answered) return { tone: "success", label: "Answered" };
  if (checkUp.overdue) return { tone: "danger", label: "Overdue" };
  return { tone: "accent", label: checkUp.open ? "Open" : "Not answered" };
}

export type CheckUpFilter = "all" | "todo" | "overdue" | "answered" | "evaluated";

/** `answered` is answered and not yet evaluated: the Internal Auditor's "Awaiting evaluation". */
export function matchesCheckUpFilter(row: CheckUpListRow, filter: CheckUpFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "todo":
      return row.open;
    case "overdue":
      return row.overdue;
    case "answered":
      return row.answered && row.outcome === null && !row.withdrawn;
    case "evaluated":
      return row.outcome !== null;
  }
}

export function filtersFor(seesAll: boolean): { key: CheckUpFilter; label: string; tone?: "ok" | "warn" | "danger" }[] {
  return seesAll
    ? [
        { key: "all", label: "All" },
        { key: "answered", label: "Awaiting evaluation", tone: "warn" },
        { key: "overdue", label: "Overdue", tone: "danger" },
        { key: "evaluated", label: "Evaluated", tone: "ok" },
      ]
    : [
        { key: "all", label: "All" },
        { key: "todo", label: "To answer", tone: "warn" },
        { key: "overdue", label: "Overdue", tone: "danger" },
        { key: "answered", label: "Answered", tone: "ok" },
        { key: "evaluated", label: "Evaluated" },
      ];
}

/** "due in 3 days", "due today", "2 days late". */
export function dueText(daysLeft: number): string {
  if (daysLeft === 0) return "due today";
  const n = Math.abs(daysLeft);
  const days = `${n} ${n === 1 ? "day" : "days"}`;
  return daysLeft < 0 ? `${days} late` : `due in ${days}`;
}
