import { z } from "zod";
import type { UserRole, WaiverApprovalStatus } from "@prisma/client";
import { isReadOnlySystemRole } from "@/lib/system-permissions";

/**
 * The pure rules of Waiver Approvals (#603, slice 1 of #550), shared by the routes, the pages and My tasks. Prisma-free, so a client
 * component may import it.
 *
 * - Request: only the System's current owner (`ownerId`), and never a read-only System role. Not an Admin who isn't the owner.
 * - Decide: a Risk Owner or an Admin (product-owner decision on #550: a Business Risk Owner can't, even for a System in their
 *   portfolio), who is neither the original requester nor the System's current owner. The same rule at every severity in the pilot.
 * - Expiry: the requested date is a UTC calendar date, today or later and at most 90 calendar days ahead of the request. An approval
 *   is valid through its `expiresOn` and expired when the next UTC day starts, derived on every read (`waiverIsCurrent`), never stored.
 */

export const WAIVER_DECIDER_ROLES: UserRole[] = ["RISK_OWNER", "ADMIN"];

/** The furthest an owner may ask a waiver to run: calendar days after the day of the request. */
export const MAX_WAIVER_REQUEST_DAYS = 90;

const DAY_MS = 86_400_000;

export const WAIVER_STATUS_LABEL: Record<WaiverApprovalStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUPERSEDED: "Superseded",
};

/** What a reader sees: the stored status, except an APPROVED row past its last valid day, which reads Expired. */
export type WaiverState = "PENDING" | "APPROVED" | "EXPIRED" | "REJECTED" | "SUPERSEDED";

export const WAIVER_STATE_LABEL: Record<WaiverState, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  EXPIRED: "Expired",
  REJECTED: "Rejected",
  SUPERSEDED: "Superseded",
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
  })
  .strict()
  .superRefine((value, context) => {
    if (parseCalendarDate(value.requestedExpiry) === null) context.addIssue({ code: "custom", path: ["requestedExpiry"], message: "The requested expiry must be a calendar date (YYYY-MM-DD)" });
    if (value.compensatingControlIds.length === 0 && !value.compensatingExplanation) {
      context.addIssue({ code: "custom", path: ["compensatingExplanation"], message: "Name compensating Controls, or explain why none apply" });
    }
  });

export type RequestWaiverApprovalInput = z.infer<typeof requestWaiverApprovalSchema>;

/** The decision body: a written reason is required for both outcomes. */
export const decideWaiverApprovalSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    reason: text("A written reason"),
  })
  .strict();
