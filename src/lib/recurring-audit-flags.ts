import type { AuditFrequency, Prisma } from "@prisma/client";
import { periodLabel } from "@/lib/recurring-audit-rules";

/**
 * The open-run flag of a Recurring Internal Audit (#475, product-owner decision): an open run (draft or launched) never blocks
 * the next one, but it is flagged, on the template and on every later run. Kept apart from `recurring-audits.ts` so the audit
 * loaders can use it without a cycle.
 */

/** Runs of a template that are not closed, as `earlierRunOpen` needs them. */
export type OpenRun = { recurringTemplateId: string | null; periodStart: Date | null };

/** Is an earlier run (an older period) of the same template still open? The flag on a run (#475): it never blocks anything. */
export function earlierRunOpen(run: { recurringTemplateId: string | null; periodStart: Date | null }, openRuns: OpenRun[]): boolean {
  if (!run.recurringTemplateId || !run.periodStart) return false;
  return openRuns.some((open) => open.recurringTemplateId === run.recurringTemplateId && open.periodStart !== null && open.periodStart < run.periodStart!);
}

/** The open runs among `templateIds`, for `earlierRunOpen`. */
export async function loadOpenRuns(tx: Prisma.TransactionClient, templateIds: string[]): Promise<OpenRun[]> {
  if (templateIds.length === 0) return [];
  return tx.internalAudit.findMany({
    where: { recurringTemplateId: { in: templateIds }, status: { not: "CLOSED" } },
    select: { recurringTemplateId: true, periodStart: true },
  });
}

/** What an audit page and card show about the run it is, or null for an ad-hoc audit. */
export type RecurringRunInfo = {
  templateId: string | null;
  templateTitle: string | null;
  frequency: AuditFrequency;
  /** "2026 Q4", "November 2026"... */
  period: string;
  /** An earlier run of the same template is still open. */
  earlierRunOpen: boolean;
};

/** The run info of an audit row read with its template, or null when it is not a run. */
export function recurringRunInfo(
  audit: { recurringTemplateId: string | null; periodStart: Date | null; frequency: AuditFrequency | null; recurringTemplate: { title: string } | null },
  openRuns: OpenRun[],
): RecurringRunInfo | null {
  if (!audit.frequency || !audit.periodStart) return null;
  return {
    templateId: audit.recurringTemplateId,
    templateTitle: audit.recurringTemplate?.title ?? null,
    frequency: audit.frequency,
    period: periodLabel(audit.frequency, audit.periodStart),
    earlierRunOpen: earlierRunOpen(audit, openRuns),
  };
}
