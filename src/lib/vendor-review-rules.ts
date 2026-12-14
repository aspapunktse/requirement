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
