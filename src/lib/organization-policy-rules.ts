import { z } from "zod";
import type { PolicyAudience, PolicyRevision, UserRole } from "@prisma/client";
import { URL_MAX, isHttpUrl } from "@/lib/vendor-detail-labels";

/**
 * Organization Policies (#610, slice 1 of #552): the rules that need no database, so the routes, the pages and the tests share one
 * definition. A policy is a governing document the Organization keeps, owned by one User and implemented through Organizational
 * Controls; this slice records it and its draft version only (approval, acknowledgement and review come in later slices).
 */

export const POLICY_TITLE_MAX = 200;
export const POLICY_SUMMARY_MAX = 2000;
export const DEFAULT_CADENCE_MONTHS = 12;
/** Ten years: a guard against a typo, not a policy choice. */
export const MAX_CADENCE_MONTHS = 120;

/** Every role, in the order the form lists them; the enum is the source of the values. */
export const POLICY_ROLES: UserRole[] = [
  "ADMIN",
  "COMPLIANCE_MANAGER",
  "RISK_OWNER",
  "RISK_FACILITATOR",
  "SYSTEM_OWNER",
  "REVIEWER",
  "BUSINESS_RISK_OWNER",
  "INTERNAL_AUDITOR",
  "VIEWER",
];

export const POLICY_ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: "Admin",
  COMPLIANCE_MANAGER: "Compliance Manager",
  RISK_OWNER: "Risk Owner",
  RISK_FACILITATOR: "Risk Facilitator",
  SYSTEM_OWNER: "System Owner",
  REVIEWER: "Reviewer",
  BUSINESS_RISK_OWNER: "Business Risk Owner",
  INTERNAL_AUDITOR: "Internal Auditor",
  VIEWER: "Viewer",
};

/** Who creates and edits a policy: Admins and Compliance Managers (product-owner decision on #552). */
export function canManagePolicies(user: { role: UserRole }): boolean {
  return user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER";
}

/** Who creates and edits a policy's draft: its owner, Compliance Managers and Admins. */
export function canEditPolicyDraft(user: { id: string; role: UserRole }, policy: { ownerId: string }): boolean {
  return canManagePolicies(user) || policy.ownerId === user.id;
}

/** Whether a User's role puts them among a policy's readers: every User for "all", or those whose role is chosen. One rule for reading and acknowledging. */
export function isPolicyReader(user: { role: UserRole }, policy: { audience: PolicyAudience; audienceRoles: UserRole[] }): boolean {
  return policy.audience === "ALL_USERS" || policy.audienceRoles.includes(user.role);
}

/**
 * Who may read a policy at all. Before a version is current (approved, and its publication day reached) only the owner,
 * Compliance Managers and Admins can; once one is, the policy's readers can too: every User for "all", or those whose role is chosen.
 */
export function canReadPolicy(
  user: { id: string; role: UserRole },
  policy: { ownerId: string; audience: PolicyAudience; audienceRoles: UserRole[]; hasCurrentVersion: boolean },
): boolean {
  if (canEditPolicyDraft(user, policy)) return true;
  if (!policy.hasCurrentVersion) return false;
  return isPolicyReader(user, policy);
}

const cuid = (label: string) => z.string({ message: `${label} is required` }).trim().min(1, `${label} is required`);

const title = z
  .string({ message: "A title is required" })
  .trim()
  .min(1, "A title is required")
  .max(POLICY_TITLE_MAX, `The title can be at most ${POLICY_TITLE_MAX} characters`);

const cadenceMonths = z
  .number({ message: "The review cadence must be a whole number of months" })
  .int("The review cadence must be a whole number of months")
  .min(1, "The review cadence must be at least 1 month")
  .max(MAX_CADENCE_MONTHS, `The review cadence can be at most ${MAX_CADENCE_MONTHS} months`);

const controlIds = z
  .array(cuid("A Control id"), { message: "Link at least one Organizational Control" })
  .min(1, "Link at least one Organizational Control")
  .transform((ids) => [...new Set(ids)]);

const readers = z.discriminatedUnion(
  "audience",
  [
    z.object({ audience: z.literal("ALL_USERS") }),
    z.object({
      audience: z.literal("ROLES"),
      roles: z
        .array(z.enum(POLICY_ROLES as [UserRole, ...UserRole[]], { message: "Pick roles from the list" }), { message: "Pick at least one role" })
        .min(1, "Pick at least one role")
        .transform((roles) => POLICY_ROLES.filter((role) => roles.includes(role))),
    }),
  ],
  { message: "Readers must be all Users or chosen roles" },
);

/** `POST /api/organization/policies`. */
export const policyCreateSchema = z.object({
  title,
  ownerId: cuid("An owner"),
  controlIds,
  readers,
  cadenceMonths: cadenceMonths.default(DEFAULT_CADENCE_MONTHS),
});

/** `PATCH /api/organization/policies/[id]`: a field left out is left unchanged. */
export const policyEditSchema = z
  .object({ title: title.optional(), ownerId: cuid("An owner").optional(), controlIds: controlIds.optional(), readers: readers.optional(), cadenceMonths: cadenceMonths.optional() })
  .refine((data) => Object.values(data).some((value) => value !== undefined), { message: "Provide at least one detail to change" });

const documentUrl = z
  .string({ message: "A link to this version of the document is required" })
  .trim()
  .min(1, "A link to this version of the document is required")
  .max(URL_MAX, `The link can be at most ${URL_MAX} characters`)
  .refine(isHttpUrl, "The link must be a web address starting with http:// or https://");

const summary = z
  .string({ message: "The summary must be text" })
  .trim()
  .max(POLICY_SUMMARY_MAX, `The summary can be at most ${POLICY_SUMMARY_MAX} characters`)
  .transform((value) => (value === "" ? null : value))
  .nullable();

/** `POST /api/organization/policies/[id]/draft`: the version-specific link is required, the summary of what changed is optional. */
export const draftCreateSchema = z.object({ documentUrl, summary: summary.optional() });

/** `PATCH /api/organization/policies/[id]/draft`: a field left out is left unchanged. */
export const draftEditSchema = z
  .object({ documentUrl: documentUrl.optional(), summary: summary.optional() })
  .refine((data) => data.documentUrl !== undefined || data.summary !== undefined, { message: "Provide at least one detail to change" });

// ---- approval (#611) ----

export const POLICY_REASON_MAX = 2000;
/** How far ahead a publication day may be set: a guard against a typo, not a policy choice. */
export const MAX_PUBLICATION_DAYS_AHEAD = 366;

/** Who submits a draft for approval: the same people who edit it. */
export const canSubmitPolicyVersion = canEditPolicyDraft;

/**
 * Who decides a submitted version: an Admin who is not its author. The author is the User who submitted it. (A deactivated Admin
 * never gets here: every route refuses a deactivated User.)
 */
export function canDecidePolicyVersion(user: { id: string; role: UserRole }, version: { submittedById: string | null }): boolean {
  return user.role === "ADMIN" && version.submittedById !== user.id;
}

/** The UTC calendar day of an instant, as YYYY-MM-DD. */
export const dayOf = (at: Date) => at.toISOString().slice(0, 10);

const day = z
  .string({ message: "The publication date must be a day" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "The publication date must be a day written YYYY-MM-DD")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && dayOf(parsed) === value;
  }, "The publication date must be a real day");

/**
 * `POST /api/organization/policies/[id]/versions/[versionId]/decision`: approve (marking the version MAJOR or MINOR, optionally
 * setting a later publication day) or send it back to draft with a reason.
 */
export const decisionSchema = z.discriminatedUnion(
  "decision",
  [
    z.object({
      decision: z.literal("APPROVE"),
      revision: z.enum(["MAJOR", "MINOR"], { message: "Mark the version as a major or a minor revision" }),
      publishedOn: day.optional(),
    }),
    z.object({
      decision: z.literal("SEND_BACK"),
      reason: z
        .string({ message: "A reason is required to send a version back" })
        .trim()
        .min(1, "A reason is required to send a version back")
        .max(POLICY_REASON_MAX, `The reason can be at most ${POLICY_REASON_MAX} characters`),
    }),
  ],
  { message: "Decide to approve or to send the version back" },
);

export type DecisionInput = z.infer<typeof decisionSchema>;

/**
 * The number the next approved version gets, from the numbers already approved on the policy. The first is 1.0 whatever it is
 * marked. After that a MAJOR revision starts the next whole number (2.0) and a MINOR one adds to the latest major (1.1, 1.2).
 */
export function nextVersionNumber(existing: { major: number; minor: number }[], revision: "MAJOR" | "MINOR"): { major: number; minor: number } {
  if (existing.length === 0) return { major: 1, minor: 0 };
  const major = Math.max(...existing.map((v) => v.major));
  if (revision === "MAJOR") return { major: major + 1, minor: 0 };
  return { major, minor: Math.max(...existing.filter((v) => v.major === major).map((v) => v.minor)) + 1 };
}

export const versionLabel = (major: number, minor: number) => `${major}.${minor}`;

/** Adds whole months to a UTC day, clamping to the end of a shorter month (31 Jan plus 1 month is 28 or 29 Feb). */
export function addMonths(from: Date, months: number): Date {
  const total = from.getUTCMonth() + months;
  const year = from.getUTCFullYear() + Math.floor(total / 12);
  const month = total % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(from.getUTCDate(), last)));
}

/** When a version's review clock starts counting from its publication day: its publication day plus the policy's cadence. */
export const nextReviewOn = (publishedOn: Date, cadenceMonths: number): Date => addMonths(publishedOn, cadenceMonths);

/** Whether an approved version is in force on `now`'s UTC day. */
export const isPublished = (publishedOn: Date, now: Date) => dayOf(publishedOn) <= dayOf(now);

export type PolicyCreateInput = z.infer<typeof policyCreateSchema>;
export type PolicyEditInput = z.infer<typeof policyEditSchema>;
export type DraftCreateInput = z.infer<typeof draftCreateSchema>;
export type DraftEditInput = z.infer<typeof draftEditSchema>;

/** "All active Users" or the chosen roles by name, as the list and the page show them. */
export function audienceLabel(audience: PolicyAudience, roles: UserRole[]): string {
  return audience === "ALL_USERS" ? "All active Users" : POLICY_ROLES.filter((role) => roles.includes(role)).map((role) => POLICY_ROLE_LABEL[role]).join(", ");
}

// ---- acknowledgement (#612) ----

/** The fields of an approved version the acknowledgement rule reads. */
export type AckVersion = { id: string; state: string; revision: PolicyRevision | null; versionMajor: number | null; versionMinor: number | null; publishedOn: Date | null };

/**
 * The versions an acknowledgement covers, newest first: the current version (the highest-numbered approved one whose publication day
 * has come) and, while a version is a MINOR revision, the one before it, back to the first MAJOR one. The first approved version counts
 * as major whatever it is marked, so the chain always ends there at the latest. Empty when no version is current. A scheduled version
 * is not in it: nobody acknowledges a version before its day.
 */
export function acknowledgementChain<V extends AckVersion>(versions: V[], now: Date): V[] {
  const published = versions
    .filter((v) => v.state === "APPROVED" && v.publishedOn && v.versionMajor !== null && v.versionMinor !== null && isPublished(v.publishedOn, now))
    .sort((a, b) => b.versionMajor! - a.versionMajor! || b.versionMinor! - a.versionMinor!);
  const chain: V[] = [];
  for (const [index, version] of published.entries()) {
    chain.push(version);
    if (version.revision === "MAJOR" || index === published.length - 1) break;
  }
  return chain;
}

/** The newest acknowledgement of a version in the chain, or null: the User has something to acknowledge exactly when this is null and the chain isn't empty. */
export function coveringAcknowledgement<A extends { versionId: string }>(chain: { id: string }[], acknowledgements: A[]): A | null {
  for (const version of chain) {
    const found = acknowledgements.find((ack) => ack.versionId === version.id);
    if (found) return found;
  }
  return null;
}

// ---- owner review (#613) ----

export const POLICY_REVIEW_NOTE_MAX = 2000;
/**
 * How many days before the next review date the owner's My tasks item appears. A short cadence gets at most half of its span
 * (14-15 days for a monthly one), so the item always opens after the day it was last reviewed: with the full 30 days a monthly
 * review would open again on the day it was completed and could be completed twice.
 */
export const REVIEW_LEAD_DAYS = 30;

/** `POST /api/organization/policies/[id]/review`: the outcome of the owner's review, with an optional note. */
export const reviewCompleteSchema = z.object({
  outcome: z.enum(["NO_CHANGE", "REVISE"], { message: "Choose No change or Revise" }),
  note: z
    .string({ message: "The note must be text" })
    .trim()
    .max(POLICY_REVIEW_NOTE_MAX, `The note can be at most ${POLICY_REVIEW_NOTE_MAX} characters`)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
});
export type ReviewCompleteInput = z.infer<typeof reviewCompleteSchema>;

/**
 * Who completes a review: the policy's owner; while the owner is deactivated a Compliance Manager or an Admin instead. (A deactivated
 * User never gets here: every route refuses them.)
 */
export function canCompletePolicyReview(user: { id: string; role: UserRole }, policy: { ownerId: string; ownerDeactivated: boolean }): boolean {
  if (policy.ownerId === user.id) return !policy.ownerDeactivated;
  return policy.ownerDeactivated && canManagePolicies(user);
}

export type ReviewState = "NONE" | "SCHEDULED" | "DUE" | "OVERDUE" | "IN_REVISION";
export type ReviewSchedule = {
  state: ReviewState;
  /** The day the next review counts from: the latest NO_CHANGE review of the current version, else its publication day. */
  baseOn: Date | null;
  /** The next review date: the base plus the cadence. Null with no current version. */
  nextOn: Date | null;
  /** The day the owner's My tasks item appears: 30 days before `nextOn`. */
  opensOn: Date | null;
  /** Days from today to `nextOn` (negative once past). Null with no current version. */
  daysLeft: number | null;
};

const DAY = 86_400_000;
const utcMidnight = (at: Date) => new Date(`${dayOf(at)}T00:00:00Z`);

/**
 * Where a policy's review stands on `now`'s UTC day. The base is the completion day of the latest NO_CHANGE review of the current
 * version, or the current version's publication day when there is none (a review that predates the publication day never counts); the
 * next review date is the base plus the cadence, so a cadence change moves it with no rewrite. A REVISE review doesn't move the base:
 * it marks the version IN_REVISION (no item, nothing overdue) until the new version is approved, whose publication day then becomes
 * the base. The owner's item shows from 30 days before the date (DUE) and past it is OVERDUE, staying until the review is completed.
 */
export function reviewSchedule(
  input: { cadenceMonths: number; current: { id: string; publishedOn: Date } | null; reviews: { versionId: string; outcome: "NO_CHANGE" | "REVISE"; completedAt: Date }[] },
  now: Date,
): ReviewSchedule {
  const { current } = input;
  if (!current) return { state: "NONE", baseOn: null, nextOn: null, opensOn: null, daysLeft: null };
  const published = utcMidnight(current.publishedOn);
  const counted = input.reviews.filter((review) => review.outcome === "NO_CHANGE" && utcMidnight(review.completedAt) >= published);
  const latest = counted.reduce<Date | null>((best, review) => (!best || review.completedAt > best ? review.completedAt : best), null);
  const baseOn = latest ? utcMidnight(latest) : published;
  const nextOn = addMonths(baseOn, input.cadenceMonths);
  const leadDays = Math.min(REVIEW_LEAD_DAYS, Math.floor((nextOn.getTime() - baseOn.getTime()) / DAY / 2));
  const opensOn = new Date(nextOn.getTime() - leadDays * DAY);
  const today = utcMidnight(now);
  const daysLeft = Math.round((nextOn.getTime() - today.getTime()) / DAY);
  const inRevision = input.reviews.some((review) => review.outcome === "REVISE" && review.versionId === current.id);
  const state: ReviewState = inRevision ? "IN_REVISION" : today > nextOn ? "OVERDUE" : today >= opensOn ? "DUE" : "SCHEDULED";
  return { state, baseOn, nextOn, opensOn, daysLeft };
}

/** The readers who are covered and the count who are not, for the owner's lane and the register: `readers` are the active Users the audience covers. */
export function acknowledgementCounts(
  chain: { id: string }[],
  readers: { id: string }[],
  acknowledgements: { userId: string; versionId: string }[],
): { readers: number; outstanding: number } {
  let outstanding = 0;
  for (const reader of readers) if (!coveringAcknowledgement(chain, acknowledgements.filter((ack) => ack.userId === reader.id))) outstanding += 1;
  return { readers: readers.length, outstanding };
}
