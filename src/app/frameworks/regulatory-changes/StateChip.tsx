import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { ChangeState } from "@/lib/regulatory-change-register-rules";

/** Where a change stands, in words. */
export function StateChip({ change }: { change: ChangeState }) {
  if (change.closedAt !== null) {
    return <StatusChip tone={change.status === "NOT_APPLICABLE" ? "neutral" : "success"}>{change.status === "NOT_APPLICABLE" ? "Not applicable · closed" : "Closed on publication"}</StatusChip>;
  }
  if (change.overdue) return <StatusChip tone="danger">Overdue</StatusChip>;
  return change.status === "AWAITING_DECISION" ? (
    <StatusChip tone="warn">Needs a decision</StatusChip>
  ) : (
    <StatusChip tone="accent">Applies · waiting for publication</StatusChip>
  );
}

export const dueText = (change: { closedAt: string | null; actionDeadline: string }) =>
  change.closedAt ? `closed ${formatDay(change.closedAt)}` : `deadline ${formatDay(change.actionDeadline)}`;
