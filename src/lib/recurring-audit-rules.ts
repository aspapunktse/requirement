import type { AuditFrequency } from "@prisma/client";

/**
 * Recurring Internal Audits (#475, CONTEXT.md): the pure rules. A template makes one run (a draft Internal Audit) per
 * calendar period. Who may manage templates is the Internal Auditor alone, as for Internal Audits
 * (`internal-audit-rules.ts`). Prisma-free, so the routes, the cron, the pages and the unit tests share one definition.
 */

export const AUDIT_FREQUENCIES: AuditFrequency[] = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"];

export const AUDIT_FREQUENCY_LABEL: Record<AuditFrequency, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  HALF_YEARLY: "Half-yearly",
  YEARLY: "Yearly",
};

export function isAuditFrequency(value: string): value is AuditFrequency {
  return (AUDIT_FREQUENCIES as string[]).includes(value);
}

export const MIN_DUE_AFTER_DAYS = 1;
export const MAX_DUE_AFTER_DAYS = 365;
export const DEFAULT_DUE_AFTER_DAYS = 30;
export const MAX_TEMPLATE_TITLE_LENGTH = 200;

const MONTHS_PER_PERIOD: Record<AuditFrequency, number> = { MONTHLY: 1, QUARTERLY: 3, HALF_YEARLY: 6, YEARLY: 12 };

/** The first day (UTC midnight) of the calendar period of `frequency` that contains `now`: the key of a run. */
export function periodStartFor(frequency: AuditFrequency, now: Date): Date {
  const months = MONTHS_PER_PERIOD[frequency];
  const month = Math.floor(now.getUTCMonth() / months) * months;
  return new Date(Date.UTC(now.getUTCFullYear(), month, 1));
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "November 2026", "2026 Q4", "2026 H2" or "2026": what a run is called after its title. */
export function periodLabel(frequency: AuditFrequency, periodStart: Date): string {
  const year = periodStart.getUTCFullYear();
  const month = periodStart.getUTCMonth();
  switch (frequency) {
    case "MONTHLY":
      return `${MONTH_NAMES[month]} ${year}`;
    case "QUARTERLY":
      return `${year} Q${Math.floor(month / 3) + 1}`;
    case "HALF_YEARLY":
      return `${year} H${Math.floor(month / 6) + 1}`;
    case "YEARLY":
      return String(year);
  }
}

/** The title of a run: the template's title and the period, so the runs of one template tell apart in the list. */
export function runTitle(title: string, frequency: AuditFrequency, periodStart: Date): string {
  return `${title.trim()} · ${periodLabel(frequency, periodStart)}`;
}

/** The run's due date ("YYYY-MM-DD", UTC): the day it is made plus `dueAfterDays`. */
export function runDueDate(now: Date, dueAfterDays: number): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dueAfterDays)).toISOString().slice(0, 10);
}

/**
 * The OSCAL `at-frequency` of an Assessment Plan task for a frequency (#475): `period` and `unit` are the schema's.
 * Quarterly and half-yearly are 3 and 6 months, since OSCAL has no finer unit than months and years.
 */
export function oscalAtFrequency(frequency: AuditFrequency): { period: number; unit: "months" | "years" } {
  return frequency === "YEARLY" ? { period: 1, unit: "years" } : { period: MONTHS_PER_PERIOD[frequency], unit: "months" };
}

export type RecurringTemplateDraft = { title: string; controlIds: string[]; dueAfterDays: number };

/** What a template still lacks, one message per problem (empty when valid). */
export function validateRecurringTemplate(draft: RecurringTemplateDraft): string[] {
  const problems: string[] = [];
  if (draft.title.trim() === "") problems.push("A title is required");
  if (draft.title.trim().length > MAX_TEMPLATE_TITLE_LENGTH) problems.push(`The title can be at most ${MAX_TEMPLATE_TITLE_LENGTH} characters`);
  if (draft.controlIds.length === 0) problems.push("Pick at least one Control");
  if (!Number.isInteger(draft.dueAfterDays) || draft.dueAfterDays < MIN_DUE_AFTER_DAYS || draft.dueAfterDays > MAX_DUE_AFTER_DAYS) {
    problems.push(`The due date must be ${MIN_DUE_AFTER_DAYS} to ${MAX_DUE_AFTER_DAYS} days after the run is made`);
  }
  return problems;
}
