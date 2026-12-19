import { z } from "zod";
import type { UserRole, WaiverApprovalEndCause, WaiverApprovalStatus } from "@prisma/client";
import { isReadOnlySystemRole } from "@/lib/system-permissions";

/**
 * The pure rules of Waiver Approvals (#603, slice 1 of #550), shared by the routes, the pages and My tasks. Prisma-free, so a client
 * component may import it.
 *
 * - Request: only the System's current owner (`ownerId`), and never a read-only System role. Not an Admin who isn't the owner.
 * - Decide: a Risk Owner or an Admin (product-owner decision on #550: a Business Risk Owner can't, even for a System in their
 *   portfolio), who is neither the original requester nor the System's current owner. The same rule at every severity in the pilot.
 * - Term (#604): an approval runs from the decision through `min(requested expiry, chosen date, decision day + 90)`; the approver may
 *   choose an earlier date with a recorded reason. A renewal is a request linked to a current approval; approving it supersedes that one.
 * - Expiry: the requested date is a UTC calendar date, today or later and at most 90 calendar days ahead of the request. An approval
 *   is valid through its `expiresOn` and expired when the next UTC day starts, derived on every read (`waiverIsCurrent`), never stored.
 */

export const WAIVER_DECIDER_ROLES: UserRole[] = ["RISK_OWNER", "ADMIN"];

/** The furthest an owner may ask a waiver to run: calendar days after the day of the request. */
export const MAX_WAIVER_REQUEST_DAYS = 90;

/** The longest an approved term may run: calendar days after the day of the decision (#604). */
export const MAX_WAIVER_TERM_DAYS = 90;

/** The expiry reminder starts this many calendar days before the last valid day, or at once for a term shorter than that (#604). */
export const WAIVER_REMINDER_DAYS = 30;

const DAY_MS = 86_400_000;

export const WAIVER_STATUS_LABEL: Record<WaiverApprovalStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUPERSEDED: "Superseded",
  WITHDRAWN: "Withdrawn",
  REVOKED: "Revoked",
  ENDED: "Ended",
};

/** What a reader sees: the stored status, except an APPROVED row past its last valid day, which reads Expired. */
export type WaiverState = "PENDING" | "APPROVED" | "EXPIRED" | "REJECTED" | "SUPERSEDED" | "WITHDRAWN" | "REVOKED" | "ENDED";

export const WAIVER_STATE_LABEL: Record<WaiverState, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  EXPIRED: "Expired",
  REJECTED: "Rejected",
  SUPERSEDED: "Superseded",
  WITHDRAWN: "Withdrawn",
  REVOKED: "Revoked",
  ENDED: "Ended",
};

/** The chip tone of each state (#605 added the end states). Colour is never the only signal: the label says it too. */
export const WAIVER_STATE_TONE = { PENDING: "accent", APPROVED: "success", EXPIRED: "warn", REJECTED: "danger", SUPERSEDED: "neutral", WITHDRAWN: "neutral", REVOKED: "danger", ENDED: "neutral" } as const satisfies Record<WaiverState, string>;

/** Why the system ended a Waiver Approval (#605), in words: the Control left the System's scope, or the System closed. */
export const WAIVER_END_CAUSE_LABEL: Record<WaiverApprovalEndCause, string> = {
  SCOPE_LOSS: "The Control no longer applies to the System",
  SYSTEM_CLOSED: "The System was closed",
};

/** The UTC calendar day of `at`, as a midnight-UTC Date. */
export function utcCalendarDay(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
}

/** Is an APPROVED row still current on the UTC day of `now`? Valid through `expiresOn`, expired when the next UTC day starts. */
export function waiverIsCurrent(approval: { status: WaiverApprovalStatus; expiresOn: Date | null }, now: Date): boolean {
  return approval.status === "APPROVED" && approval.expiresOn !== null && approval.expiresOn.getTime() >= utcCalendarDay(now).getTime();
}

export function waiverState(approval: { status: WaiverApprovalStatus; expiresOn: Date | null }, now: Date): WaiverState {
  if (approval.status === "APPROVED") return waiverIsCurrent(approval, now) ? "APPROVED" : "EXPIRED";
  return approval.status;
}

/** Parses a `YYYY-MM-DD` string to a midnight-UTC Date, or null when it is not a real calendar date. */
export function parseCalendarDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

/** Why `requested` can't be a waiver's expiry on the day of `now`, or null when it can: today or later, at most 90 days ahead. */
export function requestedExpiryProblem(requested: Date, now: Date): string | null {
  const today = utcCalendarDay(now).getTime();
  if (requested.getTime() < today) return "The requested expiry can't be in the past";
  if (requested.getTime() > today + MAX_WAIVER_REQUEST_DAYS * DAY_MS) return `The requested expiry can be at most ${MAX_WAIVER_REQUEST_DAYS} days ahead`;
  return null;
}

/**
 * The term an approval gets when decided on the UTC day of `now`: through `min(requested, decision day + 90)`, or through `chosen`
 * when the approver picks an earlier date. A `chosen` date after either cap, or before the decision day, is a problem (the caller
 * refuses with 400). `shortened` says the approver cut the term below what it would have been, which needs a recorded reason.
 */
export function approvedTerm(requestedExpiry: Date, chosen: Date | null, now: Date): { ok: true; expiresOn: Date; shortened: boolean } | { ok: false; problem: string } {
  const today = utcCalendarDay(now).getTime();
  const decisionCap = today + MAX_WAIVER_TERM_DAYS * DAY_MS;
  const cap = Math.min(requestedExpiry.getTime(), decisionCap);
  if (chosen === null) return { ok: true, expiresOn: new Date(cap), shortened: false };
  if (chosen.getTime() < today) return { ok: false, problem: "The approved expiry can't be before the day of the decision" };
  if (chosen.getTime() > requestedExpiry.getTime()) return { ok: false, problem: "The approved expiry can't be after the requested expiry" };
  if (chosen.getTime() > decisionCap) return { ok: false, problem: `The approved expiry can be at most ${MAX_WAIVER_TERM_DAYS} days after the decision` };
  return { ok: true, expiresOn: chosen, shortened: chosen.getTime() < cap };
}

/** The latest expiry an approver may choose on the UTC day of `now` for a request asking for `requestedExpiry`. */
export function maxApprovedExpiry(requestedExpiry: Date, now: Date): Date {
  return new Date(Math.min(requestedExpiry.getTime(), utcCalendarDay(now).getTime() + MAX_WAIVER_TERM_DAYS * DAY_MS));
}

/**
 * Where an APPROVED row stands for the expiry reminder on the UTC day of `now`, derived on every read: null before the reminder
 * window opens (more than 30 days before `expiresOn`), EXPIRING from then through the last valid day (`daysLeft` counts 0 on it),
 * EXPIRED from the next UTC day (`daysAgo` counts 1 on it). A term shorter than 30 days is in the window from the start.
 */
export function waiverReminder(expiresOn: Date, now: Date): { kind: "EXPIRING"; daysLeft: number } | { kind: "EXPIRED"; daysAgo: number } | null {
  const daysLeft = Math.round((expiresOn.getTime() - utcCalendarDay(now).getTime()) / DAY_MS);
  if (daysLeft < 0) return { kind: "EXPIRED", daysAgo: -daysLeft };
  return daysLeft <= WAIVER_REMINDER_DAYS ? { kind: "EXPIRING", daysLeft } : null;
}

/** May `user` request a Waiver Approval on a System? Only its current owner, and never a read-only System role. */
export function canRequestWaiverApproval(user: { id: string; role: UserRole }, system: { ownerId: string }): boolean {
  return system.ownerId === user.id && !isReadOnlySystemRole(user);
}

/**
 * May `user` decide a pending request? A Risk Owner or an Admin who is neither the original requester nor the System's current owner
 * (the requester stays barred after handing the System over, and the new owner is barred too).
 */
export function canDecideWaiverApproval(user: { id: string; role: UserRole }, approval: { requestedById: string }, system: { ownerId: string }): boolean {
  return WAIVER_DECIDER_ROLES.includes(user.role) && user.id !== approval.requestedById && user.id !== system.ownerId;
}

/** May `user` withdraw a pending request? Only the System's current owner (never the stored requester after a handover), and never a read-only System role (#605). */
export function canWithdrawWaiverApproval(user: { id: string; role: UserRole }, system: { ownerId: string }): boolean {
  return canRequestWaiverApproval(user, system);
}

/**
 * May `user` revoke a current approval? A Risk Owner or an Admin who isn't the System's current owner (#605; a Business Risk Owner
 * can't, #550). Unlike a decision, the original requester isn't barred: the approver who ends an authorization needs no independence from it.
 */
export function canRevokeWaiverApproval(user: { id: string; role: UserRole }, system: { ownerId: string }): boolean {
  return WAIVER_DECIDER_ROLES.includes(user.role) && user.id !== system.ownerId;
}

const text = (label: string) => z.string().trim().min(1, `${label} is required`).max(4000, `${label} is too long`);

/** The request body (the System comes from the path). Compensating Controls, or an explanation where none apply, are required. */
export const requestWaiverApprovalSchema = z
  .object({
    controlId: z.string().min(1),
    rationale: text("The rationale"),
    residualExposure: text("The residual exposure"),
    requestedExpiry: z.string(),
    compensatingControlIds: z.array(z.string().min(1)).max(50).default([]),
    compensatingExplanation: z.string().trim().max(4000).nullish(),
    riskId: z.string().min(1).nullish(),
    controlAssessmentId: z.string().min(1).nullish(),
    // The current approval of this Control that the request renews (#604).
    renewsId: z.string().min(1).nullish(),
  })
  .strict()
  .superRefine((value, context) => {
    if (parseCalendarDate(value.requestedExpiry) === null) context.addIssue({ code: "custom", path: ["requestedExpiry"], message: "The requested expiry must be a calendar date (YYYY-MM-DD)" });
    if (value.compensatingControlIds.length === 0 && !value.compensatingExplanation) {
      context.addIssue({ code: "custom", path: ["compensatingExplanation"], message: "Name compensating Controls, or explain why none apply" });
    }
  });

export type RequestWaiverApprovalInput = z.infer<typeof requestWaiverApprovalSchema>;

/**
 * The decision body: a written reason is required for both outcomes. An approval may carry `expiresOn` (a date earlier than the
 * requested expiry and the 90-day cap) with `termReason` for shortening; the caps are checked against the decision day in the write.
 */
export const decideWaiverApprovalSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    reason: text("A written reason"),
    expiresOn: z.string().nullish(),
    termReason: z.string().trim().max(4000, "The reason for shortening is too long").nullish(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.expiresOn && parseCalendarDate(value.expiresOn) === null) context.addIssue({ code: "custom", path: ["expiresOn"], message: "The approved expiry must be a calendar date (YYYY-MM-DD)" });
    if (value.decision === "REJECT" && (value.expiresOn || value.termReason)) context.addIssue({ code: "custom", path: ["expiresOn"], message: "A rejection has no term" });
  });

/** The body of a withdrawal or a revocation (#605): a written reason, nothing else. */
export const endWaiverApprovalSchema = z.object({ reason: text("A written reason") }).strict();
