import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { addMonthsUtc, effectiveExpiry, MAX_EVIDENCE_VALIDITY_MONTHS, type EvidenceDates } from "@/lib/evidence";
import { addDays, parseDate, REVIEW_OPENS_DAYS_BEFORE, utcToday } from "@/lib/vendor-review-rules";

/**
 * The plain rules of Evidence renewal setup (#576, slice 1 of #548), free of server code so the Renewal card can import them in
 * the browser: who may do what, who is unavailable, and the request bodies. Dates are calendar dates held as UTC midnight.
 *
 * A target is a System's Control Assessment or an Organization Control Implementation. Its owner is never stored: the System's
 * current owner, or the Control's current Control Owner.
 */

export const RENEWAL_REASON_MAX = 1000;

export type RenewalMode = "EXPIRY" | "CADENCE";
export const RENEWAL_MODE_LABEL: Record<RenewalMode, string> = { EXPIRY: "Follows the Evidence's expiry", CADENCE: "Fixed cadence" };

/**
 * Who enables, edits, disables and reassigns renewal: Compliance Managers only. The issue names no other role, and an Admin is not
 * a reviewer either, so an Admin gets the conservative answer, as for Vendor reviews (flagged on the pull request).
 */
export function canManageEvidenceRenewal(user: { role: UserRole }) {
  return user.role === "COMPLIANCE_MANAGER";
}

type Person = { id: string; role: UserRole; deactivatedAt: Date | null };

/** Whether `person` can act as reviewer: an active Compliance Manager. */
export function isEligibleRenewalReviewer(person: Pick<Person, "role" | "deactivatedAt">): boolean {
  return person.deactivatedAt === null && person.role === "COMPLIANCE_MANAGER";
}

/** A request opens (and the owner's My tasks item appears) when its due date is this many calendar days away or less. */
export const RENEWAL_OPENS_DAYS_BEFORE = REVIEW_OPENS_DAYS_BEFORE;

/** True when a request due on `dueDate` has opened by `today`: the due date is 30 calendar days away or less. */
export function renewalHasOpened(dueDate: Date, today: Date): boolean {
  return addDays(today, RENEWAL_OPENS_DAYS_BEFORE).getTime() >= dueDate.getTime();
}

/** An open request is Overdue once its due date has passed. It stays open. */
export function renewalIsOverdue(dueDate: Date, today: Date): boolean {
  return today.getTime() > dueDate.getTime();
}

/**
 * The `k`-th date of the cadence that starts at `first` and repeats every `months` months: same day of the month, `k * months`
 * on, the day clamped to the month's end. Always counted from `first`, never from a clamped date (31 Jan, 28 Feb, 31 Mar...).
 */
export function cadenceDate(first: Date, months: number, k: number): Date {
  const total = first.getUTCFullYear() * 12 + first.getUTCMonth() + k * months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(first.getUTCDate(), lastDay)));
}

/**
 * The first cadence date strictly after `after`: the next future date on the original cadence, with no catch-up dates for the
 * periods skipped. A date before `first` gives `first` itself.
 */
export function nextCadenceDateAfter(first: Date, months: number, after: Date): Date {
  // Start a few periods short of the answer and walk forward: a month count of at least 1 puts one date per `months`.
  const monthsBetween = (after.getUTCFullYear() - first.getUTCFullYear()) * 12 + (after.getUTCMonth() - first.getUTCMonth());
  let k = Math.max(0, Math.floor(monthsBetween / months) - 1);
  while (cadenceDate(first, months, k).getTime() <= after.getTime()) k += 1;
  return cadenceDate(first, months, k);
}

/** What the schedule reads of one setup. */
export type ScheduleSetup = { mode: RenewalMode; cadenceMonths: number | null; firstDueDate: Date };
/** What the schedule reads of the setup's earlier requests that are final. */
export type FinalRequest = { state: "ACCEPTED" | "ENDED"; dueDate: Date; acceptedAt: Date | null; endedAt: Date | null };

/**
 * The due date of the setup's next request, or null when none is to be made, from the target's Evidence and its final requests.
 *
 * - CADENCE: the first cadence date after the latest cut-off: an accepted request's acceptance (or its own due date, if later, so
 *   an early acceptance moves on and doesn't reopen the same date) and the day a request was ended. No cut-off: the first due date.
 *   Missed periods make no catch-up requests, because only the first date after the cut-off counts.
 * - EXPIRY: the earliest effective expiry among the Evidence that counts as required (#455: an explicit expiry overrides the
 *   Control's validity period; Evidence with no expiry doesn't count). Before any Evidence with an expiry exists, the configured
 *   first due date. A date an accepted request already covered makes none (null), so one acceptance doesn't reopen itself.
 *   Once a reviewer has accepted a revision (#578), `acceptedRequired` is the items they marked required in the LATEST accepted
 *   revision and replaces the target's Evidence: optional items, and Evidence added by hand since, don't drive timing. An accepted
 *   set with no expiring required item (an attestation alone, say) gives no date at all (null): nothing says when it lapses, and
 *   a Compliance Manager can switch the setup to a cadence. `null` (no accepted revision yet): every current Evidence item
 *   counts as required, as slice 2 had it.
 */
/**
 * The expiry-mode due date from the latest accepted revision's REQUIRED items. If a required item has an expiry of its own, the
 * earliest effective expiry wins (an item without one uses its collected date plus the validity period). If none has, the day the
 * owner attested (`attestedOn`) plus the Control's Evidence validity period; with no attestation it falls back to the items'
 * collected dates plus the validity period. Null when none of that can be worked out (no validity period, nothing to count from).
 */
export function expiryDueFromAccepted(items: EvidenceDates[], attestedOn: Date | null, validityMonths: number | null): Date | null {
  const hasValidity = validityMonths !== null && validityMonths > 0;
  if (!items.some((item) => item.expiresAt) && attestedOn && hasValidity) return addMonthsUtc(attestedOn, validityMonths);
  let earliest: Date | null = null;
  for (const item of items) {
    const expiry = effectiveExpiry(item, validityMonths);
    if (expiry && (earliest === null || expiry.getTime() < earliest.getTime())) earliest = expiry;
  }
  return earliest;
}

export function nextRenewalDueDate(
  setup: ScheduleSetup,
  evidence: EvidenceDates[],
  validityMonths: number | null,
  finals: FinalRequest[],
  acceptedRequired: EvidenceDates[] | null = null,
  attestedOn: Date | null = null,
): Date | null {
  if (setup.mode === "CADENCE") {
    if (setup.cadenceMonths === null || setup.cadenceMonths < 1) return null;
    let cutoff: Date | null = null;
    for (const request of finals) {
      const at =
        request.state === "ACCEPTED"
          ? request.acceptedAt && utcToday(request.acceptedAt).getTime() > request.dueDate.getTime()
            ? utcToday(request.acceptedAt)
            : request.dueDate
          : request.endedAt && utcToday(request.endedAt);
      if (at && (cutoff === null || at.getTime() > cutoff.getTime())) cutoff = at;
    }
    return cutoff === null ? setup.firstDueDate : nextCadenceDateAfter(setup.firstDueDate, setup.cadenceMonths, cutoff);
  }
  let earliest: Date | null = null;
  if (acceptedRequired !== null) earliest = expiryDueFromAccepted(acceptedRequired, attestedOn, validityMonths);
  else {
    for (const item of evidence) {
      const expiry = effectiveExpiry(item, validityMonths);
      if (expiry && (earliest === null || expiry.getTime() < earliest.getTime())) earliest = expiry;
    }
  }
  if (acceptedRequired !== null && earliest === null) return null;
  const due = earliest ? utcToday(earliest) : setup.firstDueDate;
  return finals.some((request) => request.state === "ACCEPTED" && request.dueDate.getTime() === due.getTime()) ? null : due;
}

/** NO_NEXT_DUE_DATE is not from `renewalProblems`: it is read from the accepted revision and the Control, for Compliance Managers only. */
export type RenewalProblem = "OWNER_MISSING" | "REVIEWER_UNAVAILABLE" | "REVIEWER_IS_OWNER" | "NO_NEXT_DUE_DATE";
export const NO_NEXT_DUE_DATE_TEXT = "Can't schedule the next renewal: the Control has no Evidence validity period";

/**
 * What is wrong with an enabled setup right now, derived and never stored. No owner (an Organization Control with no Control Owner,
 * or an owner who is deactivated) is flagged to Compliance Managers; a reviewer who is deactivated or no longer a Compliance
 * Manager, or who is the owner, makes a reassignment task for them.
 */
export function renewalProblems(owner: Pick<Person, "id" | "deactivatedAt"> | null, reviewer: Person): RenewalProblem[] {
  const problems: RenewalProblem[] = [];
  if (owner === null || owner.deactivatedAt !== null) problems.push("OWNER_MISSING");
  if (!isEligibleRenewalReviewer(reviewer)) problems.push("REVIEWER_UNAVAILABLE");
  if (owner !== null && owner.id === reviewer.id) problems.push("REVIEWER_IS_OWNER");
  return problems;
}

/** The sentence a problem shows as, with the people named. */
export function describeProblem(problem: RenewalProblem, people: { owner: string | null; reviewer: string }): string {
  if (problem === "OWNER_MISSING") return people.owner ? `The owner ${people.owner} is deactivated` : "There is no owner";
  if (problem === "REVIEWER_UNAVAILABLE") return `The reviewer ${people.reviewer} is deactivated or no longer a Compliance Manager`;
  if (problem === "NO_NEXT_DUE_DATE") return NO_NEXT_DUE_DATE_TEXT;
  return `The reviewer ${people.reviewer} is also the owner`;
}

/** The states of a request that is not final. */
export type RenewalRequestState = "OPEN" | "AWAITING_REVIEW" | "RETURNED" | "PAUSED";
export const RENEWAL_STATE_LABEL: Record<RenewalRequestState, string> = { OPEN: "Open", AWAITING_REVIEW: "Awaiting review", RETURNED: "Returned", PAUSED: "Paused" };

/** What an accepted revision was: Evidence references, or an owner attestation alone. The UI says which. */
export type RenewalOutcome = "EVIDENCE" | "ATTESTATION";
export const RENEWAL_OUTCOME_LABEL: Record<RenewalOutcome, string> = { EVIDENCE: "Accepted Evidence", ATTESTATION: "Accepted owner attestation" };

/** One submitted revision as the panel shows it. */
export type RenewalRevisionView = {
  id: string;
  number: number;
  submittedById: string;
  submittedBy: string;
  submittedAt: string;
  /** What the owner checked and the day they did: an attestation, with or without Evidence. */
  attestation: { checked: string; checkedOn: string } | null;
  items: { id: string; url: string; title: string | null; collectedAt: string; expiresAt: string | null; required: boolean | null }[];
  decision: "ACCEPTED" | "RETURNED" | null;
  decidedBy: string | null;
  decidedAt: string | null;
  returnReason: string | null;
  /** Set once accepted. */
  outcome: RenewalOutcome | null;
};

export type RenewalView = {
  /** Whether the viewer may enable, edit, disable and reassign (a Compliance Manager) on a target that can be written. */
  canManage: boolean;
  /** Why a Compliance Manager can't change it right now (a closed System), else null. */
  readOnlyReason: string | null;
  /** Null: renewal was never set up on this target. */
  setup: {
    enabled: boolean;
    reviewer: { id: string; name: string };
    mode: RenewalMode;
    cadenceMonths: number | null;
    /** `YYYY-MM-DD`. */
    firstDueDate: string;
    allowAttestationOnly: boolean;
  } | null;
  /** The current owner of the work, derived: the System's owner or the Control Owner. Null: none. */
  owner: { id: string; name: string; deactivated: boolean } | null;
  /** Derived while the setup is enabled; empty otherwise. */
  problems: RenewalProblem[];
  /** The open request, if any: its original due date stays on it whatever happens (overdue is derived), also while it is Awaiting review. */
  request: {
    id: string;
    state: RenewalRequestState;
    dueDate: string;
    /** Never true while Paused: a paused request is not late, whatever its due date. */
    overdue: boolean;
    /** Set while the request is Paused (#579): why, and since when (ISO). The due date stays on the request and it resumes with it. */
    paused: { reason: string; since: string | null } | null;
    /** Oldest first. Only for the owner, the named reviewer, a Compliance Manager or an Admin; empty for everyone else. */
    revisions: RenewalRevisionView[];
  } | null;
  /**
   * Why the target can't take renewal right now (the System is closed, the Control left scope, or the coverage is fully inherited
   * from the Organization or a Provider, where renewal is requested), else null. Read live; also set when no request is open.
   */
  ineligibleReason: string | null;
  /** The viewer is the current owner and the request waits for a submission (Open or Returned). */
  canSubmit: boolean;
  /** The viewer may review the Awaiting review request now: the named, eligible reviewer, not the owner, not the submitter. */
  canReview: boolean;
  /** The latest accepted renewal of the target, for everyone who can see it: no links, only what kind of outcome it was. */
  lastAccepted: { at: string; outcome: RenewalOutcome } | null;
  /** Newest first; only for a Compliance Manager or an Admin, empty for everyone else. */
  history: { at: string; by: string; kind: string; detail: string; reason: string | null }[];
  /** Active Compliance Managers other than the owner, for the reviewer pick; only for someone who can manage. */
  reviewers: { id: string; name: string }[];
};

const reason = z
  .string({ message: "A reason is required" })
  .trim()
  .min(1, "A reason is required")
  .max(RENEWAL_REASON_MAX, `The reason can be at most ${RENEWAL_REASON_MAX} characters`);

const optionalReason = z
  .string({ message: "The reason must be text" })
  .trim()
  .max(RENEWAL_REASON_MAX, `The reason can be at most ${RENEWAL_REASON_MAX} characters`)
  .optional()
  .transform((value) => value || null);

const firstDueDate = z
  .string({ message: "The first due date is required" })
  .transform((text, ctx) => {
    const date = parseDate(text);
    if (!date) ctx.addIssue({ code: "custom", message: "The first due date must be a date (YYYY-MM-DD)" });
    return date ?? new Date(NaN);
  });

/** `PUT .../renewal`: enable, re-enable or edit the setup. The reason is optional here, required to disable and to reassign. */
export const renewalSetupSchema = z
  .object({
    reviewerId: z.string({ message: "Choose the reviewer" }).min(1, "Choose the reviewer"),
    mode: z.enum(["EXPIRY", "CADENCE"], { message: "Choose how the due date is found" }),
    cadenceMonths: z
      .number({ message: "The cadence must be a number of months" })
      .int("The cadence must be a whole number of months")
      .min(1, "The cadence must be at least 1 month")
      .max(MAX_EVIDENCE_VALIDITY_MONTHS, `The cadence can be at most ${MAX_EVIDENCE_VALIDITY_MONTHS} months`)
      .nullable()
      .optional(),
    firstDueDate,
    allowAttestationOnly: z.boolean({ message: "allowAttestationOnly must be true or false" }),
    reason: optionalReason,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.mode === "CADENCE" && (data.cadenceMonths === null || data.cadenceMonths === undefined)) {
      ctx.addIssue({ code: "custom", path: ["cadenceMonths"], message: "A cadence needs its number of months" });
    }
    if (data.mode === "EXPIRY" && data.cadenceMonths !== null && data.cadenceMonths !== undefined) {
      ctx.addIssue({ code: "custom", path: ["cadenceMonths"], message: "A setup that follows the Evidence's expiry has no cadence" });
    }
  });

/** `POST .../renewal/disable`. */
export const disableRenewalSchema = z.object({ reason }).strict();

/** `POST .../renewal/reassign`. */
export const reassignRenewalSchema = z
  .object({ reviewerId: z.string({ message: "Choose the reviewer" }).min(1, "Choose the reviewer"), reason })
  .strict();

export const MAX_RENEWAL_ITEMS = 20;
const RENEWAL_TEXT_MAX = 2000;

const httpUrl = z
  .string({ message: "An Evidence link is required" })
  .trim()
  .max(2000, "An Evidence link can be at most 2000 characters")
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Evidence links must be http or https URLs");

const calendarDate = (label: string) =>
  z.string({ message: `${label} must be a date (YYYY-MM-DD)` }).transform((text, ctx) => {
    const date = parseDate(text);
    if (!date) ctx.addIssue({ code: "custom", message: `${label} must be a date (YYYY-MM-DD)` });
    return date ?? new Date(NaN);
  });

/** `POST .../renewal/submit`: Evidence references and/or an attestation (what was checked, and the day), as one new revision. */
export const submitRenewalSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            url: httpUrl,
            title: z.string().trim().max(200, "A title can be at most 200 characters").nullable().optional(),
            collectedAt: calendarDate("The collected date"),
            expiresAt: calendarDate("The expiry date").nullable().optional(),
          })
          .strict(),
      )
      .max(MAX_RENEWAL_ITEMS, `A submission can hold at most ${MAX_RENEWAL_ITEMS} Evidence references`),
    attestation: z
      .object({
        checked: z.string({ message: "Say what was checked" }).trim().min(1, "Say what was checked").max(RENEWAL_TEXT_MAX, `What was checked can be at most ${RENEWAL_TEXT_MAX} characters`),
        checkedOn: calendarDate("The day it was checked"),
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();

/** `POST .../renewal/review`: accept (marking every item required or optional) or return with a reason. */
export const reviewRenewalSchema = z.discriminatedUnion("decision", [
  z
    .object({
      decision: z.literal("ACCEPT"),
      revisionId: z.string().min(1),
      marks: z.array(z.object({ itemId: z.string().min(1), required: z.boolean({ message: "Mark each item required or optional" }) }).strict()).max(MAX_RENEWAL_ITEMS),
    })
    .strict(),
  z.object({ decision: z.literal("RETURN"), revisionId: z.string().min(1), reason }).strict(),
]);
