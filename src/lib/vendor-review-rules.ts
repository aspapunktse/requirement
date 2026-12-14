import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { VENDOR_REASON_MAX } from "@/lib/vendor-rules";

/**
 * The plain rules of Vendor reviews (#568, slice 2 of #549), free of server code so the Vendor page can import them in the
 * browser: the schedule maths, who may do what, and the request bodies.
 *
 * Dates are calendar dates held as UTC midnight (`@db.Date` columns read back that way). "Today" is the UTC date, the day the
 * nightly job (02:00 UTC) runs on.
 */

/** A review opens (and the owner's My tasks item appears) when its due date is this many calendar days away or less. */
export const REVIEW_OPENS_DAYS_BEFORE = 30;
/** The schedule repeats every this many months from the first due date. */
export const REVIEW_CYCLE_MONTHS = 12;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC calendar date of `now`, as UTC midnight. */
export function utcToday(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** `YYYY-MM-DD` of a calendar date. */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Parses `YYYY-MM-DD` into a calendar date (UTC midnight), or null for anything that is not a real date. */
export function parseDate(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/**
 * The `k`-th date of the series that starts at `first` and repeats every 12 months: same month and day, `k` years on, with the day
 * clamped to the month's end (29 Feb is 28 Feb in a non-leap year). Always counted from `first`, never from a clamped date, so
 * 29 Feb 2028 gives 28 Feb 2029 and then 29 Feb 2032, not the 28th for ever.
 */
export function seriesDate(first: Date, k: number): Date {
  const months = first.getUTCFullYear() * 12 + first.getUTCMonth() + k * REVIEW_CYCLE_MONTHS;
  const year = Math.floor(months / 12);
  const month = months - year * 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(first.getUTCDate(), lastDay)));
}

/**
 * The first date of the series `first + k * 12 months` (k = 0, 1, 2...) that falls strictly after `after`: the next future due date
 * on the original cycle, with no catch-up dates for the years skipped. Completing a review passes the later of today and the
 * completed review's own due date, so completing early moves on to the next year rather than back to the same date.
 */
export function nextDueDateAfter(first: Date, after: Date): Date {
  // Start a year short and walk forward (at most a couple of steps): the series date of a year never lies in another year.
  let k = Math.max(0, after.getUTCFullYear() - first.getUTCFullYear() - 1);
  while (seriesDate(first, k).getTime() <= after.getTime()) k += 1;
  return seriesDate(first, k);
}

/** True when a review due on `dueDate` has opened by `today`: the due date is 30 calendar days away or less. */
export function hasOpened(dueDate: Date, today: Date): boolean {
  return addDays(today, REVIEW_OPENS_DAYS_BEFORE).getTime() >= dueDate.getTime();
}

/** An open review is Overdue once its due date has passed. It stays open, including past the next annual date. */
export function isOverdue(dueDate: Date, today: Date): boolean {
  return today.getTime() > dueDate.getTime();
}

type Person = { id: string; role: UserRole; deactivatedAt: Date | null };

/** Whether `person` can act as reviewer: an active Compliance Manager. */
export function isEligibleReviewer(person: Person): boolean {
  return person.deactivatedAt === null && person.role === "COMPLIANCE_MANAGER";
}

/**
 * Derived, never stored: the owner is deactivated, or the reviewer is deactivated or no longer a Compliance Manager. Each makes a
 * "Reassign Vendor review" item for every Compliance Manager.
 */
export function unavailablePeople(owner: Pick<Person, "deactivatedAt">, reviewer: Person): { owner: boolean; reviewer: boolean } {
  return { owner: owner.deactivatedAt !== null, reviewer: !isEligibleReviewer(reviewer) };
}

/** Who sets or clears the Critical flag: the Vendor curators (Admin, Compliance Manager). */
export function canSetCritical(user: { role: UserRole }) {
  return user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER";
}

/**
 * Who manages the review programme: sets it, reassigns the owner or reviewer, stops the schedule. Compliance Managers only; the
 * issue names no role for an Admin here, so an Admin gets the conservative answer (flagged on the pull request).
 */
export function canManageVendorReviews(user: { role: UserRole }) {
  return user.role === "COMPLIANCE_MANAGER";
}

/**
 * Who sees the review programme and review state of a Vendor: Admins, Compliance Managers, and the owner and reviewer named on its
 * programme. Vendor register access alone shows none of it.
 */
export function canSeeVendorReviews(user: { id: string; role: UserRole }, programme: { ownerId: string; reviewerId: string } | null): boolean {
  if (user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER") return true;
  return programme !== null && (programme.ownerId === user.id || programme.reviewerId === user.id);
}

const reason = z
  .string({ message: "A reason is required" })
  .trim()
  .min(1, "A reason is required")
  .max(VENDOR_REASON_MAX, `The reason can be at most ${VENDOR_REASON_MAX} characters`);

const personId = (what: string) => z.string({ message: `Choose the ${what}` }).min(1, `Choose the ${what}`);

const dueDate = z
  .string({ message: "The first due date is required" })
  .transform((text, ctx) => {
    const date = parseDate(text);
    if (!date) ctx.addIssue({ code: "custom", message: "The first due date must be a date (YYYY-MM-DD)" });
    return date ?? new Date(NaN);
  });

/** `POST /api/vendors/[id]/critical`. */
export const vendorCriticalSchema = z.object({ critical: z.boolean({ message: "critical must be true or false" }), reason }).strict();

/** `PUT /api/vendors/[id]/review-programme`. */
export const reviewProgrammeSchema = z
  .object({ ownerId: personId("relationship owner"), reviewerId: personId("reviewer"), firstDueDate: dueDate, reason })
  .strict();

/** `POST /api/vendors/[id]/review-programme/reassign`: the owner, the reviewer or both, with the reason. */
export const reassignSchema = z
  .object({ ownerId: personId("relationship owner").optional(), reviewerId: personId("reviewer").optional(), reason })
  .strict()
  .refine((data) => data.ownerId !== undefined || data.reviewerId !== undefined, { message: "Choose a new owner or a new reviewer" });

/** `POST /api/vendors/[id]/review-programme/stop`. */
export const stopScheduleSchema = z.object({ reason }).strict();

// ---- The questionnaire, answers, evidence, scope and submission (#569) ----

export const QUESTION_TEXT_MAX = 500;
export const QUESTION_HELP_MAX = 1000;
export const QUESTIONS_MAX = 100;
export const ANSWER_TEXT_MAX = 5000;
export const ANSWER_COMMENT_MAX = 2000;
export const EVIDENCE_TITLE_MAX = 200;
export const EVIDENCE_REFERENCE_MAX = 1000;
export const EVIDENCE_URL_MAX = 2000;
export const RETURN_COMMENT_MAX = 2000;

export const ANSWER_TYPES = ["FREE_TEXT", "YES_NO_NA"] as const;
export const CHOICES = ["YES", "NO", "NOT_APPLICABLE"] as const;
export type AnswerType = (typeof ANSWER_TYPES)[number];
export type Choice = (typeof CHOICES)[number];

export const ANSWER_TYPE_LABEL: Record<AnswerType, string> = { FREE_TEXT: "Free text", YES_NO_NA: "Yes / No / Not applicable" };
export const CHOICE_LABEL: Record<Choice, string> = { YES: "Yes", NO: "No", NOT_APPLICABLE: "Not applicable" };

/** Who edits and publishes the questionnaire: Compliance Managers only (the product owner's decision on #568; an Admin reads it). */
export function canEditReviewTemplate(user: { role: UserRole }) {
  return user.role === "COMPLIANCE_MANAGER";
}

/** Who reads the questionnaire page: the people who edit it, and Admins. */
export function canReadReviewTemplate(user: { role: UserRole }) {
  return user.role === "COMPLIANCE_MANAGER" || user.role === "ADMIN";
}

/**
 * The Systems of the scope that no evidence covers: no relationship-wide reference (no Systems) and no reference naming it.
 * `evidence[].systemIds` empty means relationship-wide. Order follows `scopeSystemIds`.
 */
export function coverageGaps(scopeSystemIds: string[], evidence: { systemIds: string[] }[]): string[] {
  if (evidence.some((item) => item.systemIds.length === 0)) return [];
  const covered = new Set(evidence.flatMap((item) => item.systemIds));
  return scopeSystemIds.filter((id) => !covered.has(id));
}

/** A reference is shown only to someone who can read every System it covers (a relationship-wide one is shown to all). */
export function evidenceVisible(item: { systemIds: string[] }, visibleSystemIds: Set<string>): boolean {
  return item.systemIds.every((id) => visibleSystemIds.has(id));
}

const text = (what: string, max: number) =>
  z.string({ message: `${what} is required` }).trim().min(1, `${what} is required`).max(max, `${what} can be at most ${max} characters`);

const optionalText = (what: string, max: number) =>
  z
    .string({ message: `${what} must be text` })
    .trim()
    .max(max, `${what} can be at most ${max} characters`)
    .nullish()
    .transform((value) => (value ? value : null));

/** `PUT /api/vendor-review-template/draft`: the whole ordered list of questions of the draft. */
export const templateDraftSchema = z
  .object({
    questions: z
      .array(
        z
          .object({
            text: text("The question", QUESTION_TEXT_MAX),
            helpText: optionalText("The help text", QUESTION_HELP_MAX),
            answerType: z.enum(ANSWER_TYPES, { message: "Choose an answer type" }),
          })
          .strict(),
      )
      .max(QUESTIONS_MAX, `A questionnaire can have at most ${QUESTIONS_MAX} questions`),
    /** The draft version the editor is working on: if it was published or discarded meanwhile, the save is refused (409). */
    version: z.number().int().positive().optional(),
  })
  .strict();

/** `PUT .../reviews/[reviewId]/answers`: answers to some of the questions; each replaces that question's saved answer. */
export const answersSchema = z
  .object({
    answers: z
      .array(
        z
          .object({
            questionId: z.string().min(1),
            text: optionalText("The answer", ANSWER_TEXT_MAX),
            choice: z.enum(CHOICES, { message: "Choose Yes, No or Not applicable" }).nullish().transform((value) => value ?? null),
            comment: optionalText("The comment", ANSWER_COMMENT_MAX),
          })
          .strict(),
      )
      .max(QUESTIONS_MAX),
  })
  .strict();

/** Only `http:` and `https:` links: a reference never becomes a `javascript:` link. */
export function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** `POST .../reviews/[reviewId]/evidence`. No `systemIds` (or an empty list) is a relationship-wide reference. */
export const evidenceSchema = z
  .object({
    title: text("The title", EVIDENCE_TITLE_MAX),
    url: optionalText("The URL", EVIDENCE_URL_MAX).refine((value) => value === null || isWebUrl(value), { message: "The URL must be an http or https link" }),
    reference: optionalText("The reference", EVIDENCE_REFERENCE_MAX),
    systemIds: z.array(z.string().min(1)).max(500).default([]),
  })
  .strict()
  .refine((data) => data.url !== null || data.reference !== null, { message: "Give a URL or a reference" });

/** `POST .../reviews/[reviewId]/scope`. */
export const scopeChangeSchema = z
  .object({ action: z.enum(["add", "remove"], { message: "Choose add or remove" }), systemId: z.string().min(1, "Choose a System"), reason })
  .strict();

/** `POST .../reviews/[reviewId]/return`. */
export const returnSchema = z.object({ comment: text("A comment", RETURN_COMMENT_MAX) }).strict();

/** The stored content of a revision. System names are as they were when it was submitted. */
export type RevisionSnapshot = {
  questions: { id: string; text: string; helpText: string | null; answerType: AnswerType }[];
  answers: { questionId: string; text: string | null; choice: Choice | null; comment: string | null }[];
  evidence: { id: string; title: string; url: string | null; reference: string | null; systems: { id: string; name: string }[] }[];
  scope: { id: string; name: string }[];
  gaps: { id: string; name: string }[];
};

// ---- Decisions and follow-ups (#570) ----

export const RATIONALE_MAX = 4000;
export const FOLLOW_UP_TITLE_MAX = 300;
export const FOLLOW_UPS_MAX = 20;

export const DECISIONS = ["APPROVED", "APPROVED_WITH_FOLLOW_UP", "ESCALATED"] as const;
export type Decision = (typeof DECISIONS)[number];
export const DECISION_LABEL: Record<Decision, string> = { APPROVED: "Approved", APPROVED_WITH_FOLLOW_UP: "Approved with follow-up", ESCALATED: "Escalated" };

const followUpDate = z
  .string({ message: "Each follow-up needs a due date" })
  .transform((value, ctx) => {
    const date = parseDate(value);
    if (!date) ctx.addIssue({ code: "custom", message: "A follow-up due date must be a date (YYYY-MM-DD)" });
    return date ?? new Date(NaN);
  });

/** `POST .../reviews/[reviewId]/decision`. The rules between the fields (follow-ups only with a follow-up decision, a recipient only for Escalate) are checked in the server function, with 400. */
export const decisionSchema = z
  .object({
    decision: z.enum(DECISIONS, { message: "Choose Approved, Approved with follow-up or Escalate" }),
    rationale: text("A rationale", RATIONALE_MAX),
    followUps: z
      .array(
        z
          .object({
            title: text("Each follow-up needs a title, and the title", FOLLOW_UP_TITLE_MAX),
            ownerId: z.string({ message: "Each follow-up needs an owner" }).min(1, "Each follow-up needs an owner"),
            dueDate: followUpDate,
            riskId: z.string().min(1).nullish().transform((value) => value ?? null),
          })
          .strict(),
      )
      .max(FOLLOW_UPS_MAX, `A decision can have at most ${FOLLOW_UPS_MAX} follow-ups`)
      .default([]),
    escalateToId: z.string().min(1, "Choose who the escalation goes to").nullish().transform((value) => value ?? null),
  })
  .strict();

/** Who may mark a follow-up done: its owner, the reviewer of the review that made it, or any Compliance Manager. */
export function canMarkFollowUpDone(user: { id: string; role: UserRole }, followUp: { ownerId: string }, review: { reviewerId: string }): boolean {
  return user.id === followUp.ownerId || user.id === review.reviewerId || user.role === "COMPLIANCE_MANAGER";
}

/** Who an escalation can go to: an active Admin or Compliance Manager, the two roles that can always see a Vendor's reviews. */
export function isEscalationRecipient(person: { role: UserRole; deactivatedAt: Date | null }): boolean {
  return person.deactivatedAt === null && (person.role === "ADMIN" || person.role === "COMPLIANCE_MANAGER");
}
