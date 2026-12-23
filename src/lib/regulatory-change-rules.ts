import { z } from "zod";
import { calendarDate } from "@/lib/calendar-date";
import { utcDay } from "@/lib/utc-day";
import { URL_MAX, isHttpUrl } from "@/lib/vendor-detail-labels";

/**
 * The Regulatory Change (#630, slice 1 of #553; working name): what a request may say, and the words for it. Client-safe. Who may read
 * and write one is in `src/lib/regulatory-changes.ts`.
 */

export const REGULATORY_CHANGE_STATUSES = ["AWAITING_DECISION", "APPLIES", "NOT_APPLICABLE"] as const;
export type RegulatoryChangeStatusValue = (typeof REGULATORY_CHANGE_STATUSES)[number];
export const STATUS_LABELS: Record<RegulatoryChangeStatusValue, string> = { AWAITING_DECISION: "Awaiting decision", APPLIES: "Applies", NOT_APPLICABLE: "Not applicable" };

export const DECISIONS = ["APPLIES", "NOT_APPLICABLE"] as const;
export type DecisionValue = (typeof DECISIONS)[number];

export const TITLE_MAX = 200;
export const SUMMARY_MAX = 5000;
export const REASON_MAX = 2000;

/** Overdue: still open after the action deadline day, counted in UTC (the deadline day itself is not overdue). */
export function isOverdue(change: { actionDeadline: Date; closedAt: Date | null }, now: Date): boolean {
  return change.closedAt === null && change.actionDeadline < utcDay(now);
}

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} is at most ${max} characters`);

const id = (label: string) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`);

const day = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .pipe(calendarDate);

const fields = {
  sourceUrl: text("The source link", URL_MAX).refine(isHttpUrl, "The source link must be a web address starting with http:// or https://"),
  title: text("The title", TITLE_MAX),
  summary: text("The summary", SUMMARY_MAX),
  publicationDate: day("The publication date"),
  effectiveDate: day("The effective date"),
  ownerId: id("An owner"),
  actionDeadline: day("The action deadline"),
};

/** Creating: everything is required. No ordering rule between the dates. The Framework is chosen once and never changes. */
export const changeCreateSchema = z.object({ frameworkId: id("A Framework"), ...fields }).strict();

/** Changing: any of the fields except the Framework. */
export const changeUpdateSchema = z
  .object({
    sourceUrl: fields.sourceUrl.optional(),
    title: fields.title.optional(),
    summary: fields.summary.optional(),
    publicationDate: fields.publicationDate.optional(),
    effectiveDate: fields.effectiveDate.optional(),
    ownerId: fields.ownerId.optional(),
    actionDeadline: fields.actionDeadline.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), { message: "Nothing to change" });

export const decisionSchema = z
  .object({
    decision: z.enum(DECISIONS, { error: "The decision must be Applies or Not applicable" }),
    reason: text("A reason", REASON_MAX),
  })
  .strict();

/** Linking the answering Framework version (#631). Unlinking has no body. */
export const versionLinkSchema = z.object({ frameworkId: id("A Framework") }).strict();

export type ChangeCreateInput = z.infer<typeof changeCreateSchema>;
export type ChangeUpdateInput = z.infer<typeof changeUpdateSchema>;
export type DecisionInput = z.infer<typeof decisionSchema>;
