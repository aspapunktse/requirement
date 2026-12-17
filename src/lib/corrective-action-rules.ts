import type { CorrectiveActionStatus, CheckUpOutcome, UserRole } from "@prisma/client";

/**
 * Corrective Actions (#547, slice 1 = #586): the rules that need no database, so the route, the
 * page and the tests share one definition. A Corrective Action is the accountable path from a
 * Nonconformity to a verified fix; this slice only records and creates it (status Open).
 */

export const CORRECTIVE_ACTION_STATUS_LABEL: Record<CorrectiveActionStatus, string> = { OPEN: "Open" };

/** Product-owner decision of 2026-12-16 on #547: an Internal Auditor never carries out a fix (independence), so is never an assignee. */
export const ROLES_NEVER_ASSIGNED_CORRECTIVE_ACTIONS: UserRole[] = ["INTERNAL_AUDITOR"];

/** Only an Internal Auditor creates a Corrective Action explicitly for an existing Nonconformity (the Admin and the Compliance Manager included: they don't audit). */
export function canCreateCorrectiveActions(user: { role: UserRole }): boolean {
  return user.role === "INTERNAL_AUDITOR";
}

/**
 * Who may open the read-only detail page of an action, by role alone: Internal Auditors. The current assignee also may, while
 * eligible (`canReadCorrectiveActionAs`, #587); #589 widens it to the target owner.
 */
export function canReadCorrectiveAction(user: { role: UserRole }): boolean {
  return user.role === "INTERNAL_AUDITOR";
}

/**
 * Whether `user` may open this action: an Internal Auditor, or its current assignee while still eligible (not deactivated, not an
 * Internal Auditor, access to the target: `needsReassignment` false). Anyone else, an ineligible assignee included, is refused.
 */
export function canReadCorrectiveActionAs(user: { id: string; role: UserRole }, action: { assignee: { id: string } | null; needsReassignment: boolean }): boolean {
  if (canReadCorrectiveAction(user)) return true;
  return action.assignee !== null && action.assignee.id === user.id && !action.needsReassignment;
}

/**
 * Whether `user` may be the assignee, apart from what only the database knows (access to the target): an
 * active User who isn't an Internal Auditor. Slice 2 (#587) reuses it for assigning and for the eligibility changes.
 */
export function roleAndStateEligible(user: { role: UserRole; deactivatedAt: Date | null }): boolean {
  return user.deactivatedAt === null && !ROLES_NEVER_ASSIGNED_CORRECTIVE_ACTIONS.includes(user.role);
}

/**
 * Why a Corrective Action can't be created for a Check-up, or null if it can. Only a Check-up evaluated as
 * Nonconformity has one, and only one. The audit's status is not a reason: a closed audit freezes its own
 * records, not this one (#158 applies to audit records).
 */
export function correctiveActionCreationRefusal(checkUp: { outcome: CheckUpOutcome | null; hasAction: boolean }): string | null {
  if (checkUp.outcome !== "NONCONFORMITY") return "Only a Check-up evaluated as a Nonconformity has a Corrective Action";
  if (checkUp.hasAction) return "This Check-up already has a Corrective Action";
  return null;
}

/** Only an Internal Auditor assigns or reassigns a Corrective Action and sets its due date (#587): the audit team owns the queue. */
export function canAssignCorrectiveActions(user: { role: UserRole }): boolean {
  return user.role === "INTERNAL_AUDITOR";
}

/**
 * Why `dueDate` can't be set as the remediation due date, or null if it can: before `today` (UTC; today itself is fine), the
 * rule an audit's due date follows too (comment on #152). A date already on the action is never re-checked, so saving it again or
 * changing only the assignee works after it has passed. Clearing is always allowed.
 */
export function correctiveActionDueDateRefusal(dueDate: Date, today: Date): string | null {
  return dueDate.getTime() < today.getTime() ? "The due date can't be in the past" : null;
}

/** Overdue: the due date has passed (the day itself is not late), UTC calendar days. */
export function correctiveActionIsOverdue(dueDate: Date | null, today: Date): boolean {
  return dueDate !== null && dueDate.getTime() < today.getTime();
}
