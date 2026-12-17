import type { CorrectiveActionDecision, CorrectiveActionStatus, CheckUpOutcome, UserRole } from "@prisma/client";
import { MAX_EVIDENCE_LINKS, safeHttpUrl } from "@/lib/check-up-response-rules";

/**
 * Corrective Actions (#547, slice 1 = #586): the rules that need no database, so the route, the
 * page and the tests share one definition. A Corrective Action is the accountable path from a
 * Nonconformity to a verified fix; this slice only records and creates it (status Open).
 */

export const CORRECTIVE_ACTION_STATUS_LABEL: Record<CorrectiveActionStatus, string> = {
  OPEN: "Open",
  SUBMITTED: "Awaiting verification",
  RETURNED: "Returned",
  VERIFIED: "Verified",
};

export const CORRECTIVE_ACTION_DECISION_LABEL: Record<CorrectiveActionDecision, string> = { VERIFIED: "Verified", RETURNED: "Returned" };

/** Verified is final (#588): no reopening, no further revisions, no reassignment and no due-date change. */
export function correctiveActionIsFinal(status: CorrectiveActionStatus): boolean {
  return status === "VERIFIED";
}

/** Product-owner decision of 2026-12-16 on #547: an Internal Auditor never carries out a fix (independence), so is never an assignee. */
export const ROLES_NEVER_ASSIGNED_CORRECTIVE_ACTIONS: UserRole[] = ["INTERNAL_AUDITOR"];

/** Only an Internal Auditor creates a Corrective Action explicitly for an existing Nonconformity (the Admin and the Compliance Manager included: they don't audit). */
export function canCreateCorrectiveActions(user: { role: UserRole }): boolean {
  return user.role === "INTERNAL_AUDITOR";
}

/**
 * Who may open the read-only detail page of an action, by role alone: Internal Auditors. The current assignee (while eligible) and
 * the current target owner also may (`canReadCorrectiveActionAs`, #587, #589).
 */
export function canReadCorrectiveAction(user: { role: UserRole }): boolean {
  return user.role === "INTERNAL_AUDITOR";
}

/**
 * The one rule for who can read and follow an action, shared by My tasks, the detail page, the direct links (the routes) and every
 * check that decides what someone may learn about it (#589). `user` may if they are an Internal Auditor; its current assignee while
 * still eligible (not deactivated, not an Internal Auditor, access to the target: `needsReassignment` false); or its current target
 * owner (`targetOwnerId`: the System's owner for a System finding, the Control's current Control Owner for an Organization finding,
 * i.e. the Check-up recipient), who follows read-only. Anyone else, an assignee who is no longer eligible and a former assignee
 * included, is refused. Reading is never write access, and assignment grants no access to the Check-up, the Risk or any document.
 */
export function canReadCorrectiveActionAs(
  user: { id: string; role: UserRole },
  action: { assignee: { id: string } | null; needsReassignment: boolean; targetOwnerId: string | null },
): boolean {
  if (canReadCorrectiveAction(user)) return true;
  if (action.targetOwnerId !== null && action.targetOwnerId === user.id) return true;
  return action.assignee !== null && action.assignee.id === user.id && !action.needsReassignment;
}

/**
 * Why an action that isn't Verified is the audit team's to act on rather than the assignee's (#587, #595), in order of precedence:
 * the assignee can no longer take it, it has no assignee, or it has no due date. Null for an assigned, eligible, dated action. The
 * one derivation behind the My tasks rows of an Internal Auditor and the queue page's "Needs the audit team" lane, so they agree.
 */
export type AuditTeamReason = "NEEDS_REASSIGNMENT" | "UNASSIGNED" | "NO_DUE_DATE";

export function auditTeamReason(action: { hasAssignee: boolean; needsReassignment: boolean; hasDueDate: boolean }): AuditTeamReason | null {
  if (action.needsReassignment) return "NEEDS_REASSIGNMENT";
  if (!action.hasAssignee) return "UNASSIGNED";
  if (!action.hasDueDate) return "NO_DUE_DATE";
  return null;
}

/** An action is paused (#589) while its System is closed, unless it is Verified, which is final and never shown as paused. Organization actions never pause. */
export function correctiveActionIsPaused(action: { status: CorrectiveActionStatus; systemClosed: boolean }): boolean {
  return action.status !== "VERIFIED" && action.systemClosed;
}

/** The queue page's lanes (#595), in display order. Each action is in exactly one. */
export type CorrectiveActionLane = "TO_VERIFY" | "NEEDS_TEAM" | "WITH_ASSIGNEE" | "PAUSED" | "VERIFIED";

/**
 * The lane of an action, derived from stored status, `needsReassignment` and the System's closure (never stored): Verified; else
 * Paused while the System is closed; else To verify when Submitted; else Needs the audit team for an unassigned, undated or
 * needs-reassignment action (`auditTeamReason`); else With the assignee (Open or Returned, assigned, dated, eligible).
 */
export function correctiveActionLane(action: {
  status: CorrectiveActionStatus;
  systemClosed: boolean;
  hasAssignee: boolean;
  needsReassignment: boolean;
  hasDueDate: boolean;
}): CorrectiveActionLane {
  if (action.status === "VERIFIED") return "VERIFIED";
  if (correctiveActionIsPaused(action)) return "PAUSED";
  if (action.status === "SUBMITTED") return "TO_VERIFY";
  return auditTeamReason(action) !== null ? "NEEDS_TEAM" : "WITH_ASSIGNEE";
}

/** Shown on a paused action (#589), and on a closed System's refusal; the refusal itself is the System's (`closedRefusalText`). */
export const CORRECTIVE_ACTION_PAUSED_LABEL = "Paused: the System is closed";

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

// Submission and verification (#588, slice 3 of #547)

export const MAX_REVISION_DESCRIPTION_LENGTH = 4000;
export const MAX_REVISION_REFERENCES = MAX_EVIDENCE_LINKS;
export const MAX_REFERENCE_NOTE_LENGTH = 500;
export const MAX_DECISION_REASON_LENGTH = 2000;

export type RevisionReferenceInput = { url: string; note: string | null };

/**
 * Validates a submission: a short fix description and at least one evidence reference (an absolute http(s) URL, with an optional
 * version or note). Returns the trimmed values, or the first problem. Blank rows are dropped, so an empty extra row doesn't count.
 */
export function validateRevisionInput(input: {
  description: string;
  references: { url: string; note?: string | null }[];
}): { ok: true; description: string; references: RevisionReferenceInput[] } | { ok: false; error: string } {
  const description = input.description.trim();
  if (description === "") return { ok: false, error: "Describe what you fixed" };
  if (description.length > MAX_REVISION_DESCRIPTION_LENGTH) return { ok: false, error: `The description can be at most ${MAX_REVISION_DESCRIPTION_LENGTH} characters` };
  const references: RevisionReferenceInput[] = [];
  for (const reference of input.references) {
    const url = reference.url.trim();
    const note = (reference.note ?? "").trim();
    if (url === "" && note === "") continue;
    if (safeHttpUrl(url) === null) return { ok: false, error: `"${url.slice(0, 60)}" is not an http(s) URL` };
    if (note.length > MAX_REFERENCE_NOTE_LENGTH) return { ok: false, error: `A version or note can be at most ${MAX_REFERENCE_NOTE_LENGTH} characters` };
    references.push({ url, note: note === "" ? null : note });
  }
  if (references.length === 0) return { ok: false, error: "Add at least one evidence reference" };
  if (references.length > MAX_REVISION_REFERENCES) return { ok: false, error: `At most ${MAX_REVISION_REFERENCES} evidence references` };
  return { ok: true, description, references };
}

/**
 * Why `user` can't submit a revision on an action in this state, or null if they can: only the current assignee, while still
 * eligible (`needsReassignment` false), and only while the action is Open or Returned (not awaiting a decision, not Verified).
 * Status is checked after the person so a stranger learns nothing about the action's state.
 */
export function revisionSubmissionRefusal(
  user: { id: string },
  action: { status: CorrectiveActionStatus; assigneeId: string | null; assigneeEligible: boolean },
): { status: 403 | 409; message: string } | null {
  if (action.assigneeId === null || action.assigneeId !== user.id || !action.assigneeEligible) {
    return { status: 403, message: "Only the Corrective Action's current assignee can submit a revision" };
  }
  if (action.status === "SUBMITTED") return { status: 409, message: "A revision is already waiting for verification" };
  if (correctiveActionIsFinal(action.status)) return { status: 409, message: "This Corrective Action is verified and can't take another revision" };
  return null;
}

/** Only an Internal Auditor decides a revision. */
export function canDecideCorrectiveActionRevisions(user: { role: UserRole }): boolean {
  return user.role === "INTERNAL_AUDITOR";
}

/**
 * Why `user` can't decide `revision`, or null if they can: it is already decided (the first valid decision won), or `user`
 * submitted it (self-verification). Returning needs a reason; verifying may carry one.
 */
export function revisionDecisionRefusal(
  user: { id: string },
  revision: { decision: CorrectiveActionDecision | null; submittedById: string | null },
  decision: CorrectiveActionDecision,
  reason: string,
): { status: 400 | 403 | 409; message: string } | null {
  if (revision.decision !== null) return { status: 409, message: "This revision has already been decided" };
  if (revision.submittedById === user.id) return { status: 403, message: "You submitted this revision, so another Internal Auditor has to decide it" };
  if (decision === "RETURNED" && reason.trim() === "") return { status: 400, message: "A reason is required to return a revision" };
  if (reason.length > MAX_DECISION_REASON_LENGTH) return { status: 400, message: `The reason can be at most ${MAX_DECISION_REASON_LENGTH} characters` };
  return null;
}

const EVENT_NAME_LIMIT = 200;
const capped = (text: string) => (text.length > EVENT_NAME_LIMIT ? `${text.slice(0, EVENT_NAME_LIMIT)}…` : text);

/**
 * The detail of a Corrective Action Change Event: what happened, then the Control, the target and the Internal Audit. Never the fix
 * description, a reason or a reference, which are free text the Recent updates feed has no business repeating.
 */
export function describeCorrectiveActionEvent(what: string, subject: { controlCode: string; systemName: string | null; auditTitle: string }): string {
  const target = subject.systemName === null ? "the Organization" : `System "${capped(subject.systemName)}"`;
  return `Corrective Action ${what}: Control ${subject.controlCode} for ${target} (Internal Audit "${capped(subject.auditTitle)}")`;
}
