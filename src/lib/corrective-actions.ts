import type { CorrectiveActionDecision, CorrectiveActionStatus, Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatCalendarDate } from "@/lib/internal-audit-rules";
import { utcToday } from "@/lib/vendor-review-rules";
import { logChangeEvent } from "@/lib/change-events";
import { checkUpRecipientId } from "@/lib/check-up-response-rules";
import { CheckUpResponseError, lockCheckUp } from "@/lib/check-up-responses";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { closedRefusalText, closedSystemRefusalIn } from "@/lib/system-closed";
import {
  canAssignCorrectiveActions,
  canCreateCorrectiveActions,
  canReadCorrectiveActionAs,
  correctiveActionCreationRefusal,
  correctiveActionDueDateRefusal,
  correctiveActionIsFinal,
  describeCorrectiveActionEvent,
  roleAndStateEligible,
  ROLES_NEVER_ASSIGNED_CORRECTIVE_ACTIONS,
} from "@/lib/corrective-action-rules";

/**
 * Corrective Actions (#547, slice 1 = #586). One action per Check-up evaluated as Nonconformity,
 * created in the evaluation's transaction (`createCorrectiveActionIn`) or, for an existing
 * Nonconformity, explicitly by an Internal Auditor (`createCorrectiveAction`), also after the audit
 * closed. Either way it writes the action row and nothing else: not the Check-up, its response or
 * evaluation, not the audit, not the Risk or its milestones, and no Change Event (the existing
 * `CHECK_UP_EVALUATED` event already records the finding; no existing event kind fits an action's
 * creation, so none is written). Assigning, changing the due date, submitting and deciding write theirs (#588). `checkUpId` is
 * unique, the backstop under the Check-up's row lock.
 */

type Tx = Prisma.TransactionClient;

/**
 * Is `userId` eligible to be a Corrective Action's assignee (product-owner decision of 2026-12-16 on #547): an
 * active User who can access the target and is not an Internal Auditor? The target is the System for a System
 * finding (`systemId` set) and the Organization Control for an Organization finding (`systemId` null).
 * Access to a System is the rule that lists Systems for that User (`visibleSystemsWhere`). Access to an Organization Control is
 * every active User's: `GET /api/controls` and `/api/controls/[id]` only `authenticate` (no role list), `loadControlsFor` /
 * `loadControlFor` filter no Control by role, and `/controls` (`ControlLibraryReadPage`) shows the library to any acting
 * User. So only the first two conditions apply to an Organization finding.
 * Reads on `db`, which is the caller's transaction client inside a transaction. Slice 2 (#587) reuses this.
 */
export async function isEligibleAssignee(db: Tx, userId: string, systemId: string | null): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, deactivatedAt: true } });
  if (!user || !roleAndStateEligible(user)) return false;
  if (systemId === null) return true;
  const where = await visibleSystemsWhere({ id: user.id, role: user.role }, db);
  return (await db.system.count({ where: { AND: [{ id: systemId }, where] } })) > 0;
}

/**
 * The ids of the Systems among `systemIds` that `user` can access (`visibleSystemsWhere`), in one query. Reads on `db`.
 */
async function accessibleSystemIds(db: Tx, user: { id: string; role: UserRole }, systemIds: string[]): Promise<Set<string>> {
  if (systemIds.length === 0) return new Set();
  const where = await visibleSystemsWhere(user, db);
  const rows = await db.system.findMany({ where: { AND: [{ id: { in: systemIds } }, where] }, select: { id: true } });
  return new Set(rows.map((row) => row.id));
}

/**
 * Of the open actions in `rows`, the ids whose assignee is NOT eligible right now (#587): deactivated, an Internal Auditor, or
 * (System finding) without access to the System. This is the whole of "needs reassignment": derived from current state on every
 * read, so every path that changes a role, an activation or access is covered without writing a flag, and an assignee who becomes
 * eligible again is back in their queue. `assigneeId` itself is never cleared. An action with no assignee is not in the set (it is
 * "unassigned"). Same rule as `isEligibleAssignee`, batched: one visibility read per distinct assignee who needs one (none for the
 * roles that see every System), not per action.
 */
export async function ineligibleAssignedActionIds(
  db: Tx,
  rows: { id: string; systemId: string | null; assignee: { id: string; role: UserRole; deactivatedAt: Date | null } | null }[],
): Promise<Set<string>> {
  const ineligible = new Set<string>();
  const systemTargets = new Map<string, { user: { id: string; role: UserRole }; actions: { id: string; systemId: string }[] }>();
  for (const row of rows) {
    if (!row.assignee) continue;
    if (!roleAndStateEligible(row.assignee)) {
      ineligible.add(row.id);
    } else if (row.systemId !== null) {
      const entry = systemTargets.get(row.assignee.id) ?? { user: { id: row.assignee.id, role: row.assignee.role }, actions: [] };
      entry.actions.push({ id: row.id, systemId: row.systemId });
      systemTargets.set(row.assignee.id, entry);
    }
  }
  for (const { user, actions } of systemTargets.values()) {
    const accessible = await accessibleSystemIds(db, user, [...new Set(actions.map((action) => action.systemId))]);
    for (const action of actions) if (!accessible.has(action.systemId)) ineligible.add(action.id);
  }
  return ineligible;
}

/**
 * Creates the Corrective Action of `checkUpId`, with the Check-up's current recipient as assignee if that
 * User is eligible, else none. Every query uses `tx`. The caller holds the Check-up's lock and has checked
 * the Check-up is a Nonconformity without an action (`evaluateCheckUp`, `createCorrectiveAction`); a duplicate that
 * got past that fails on the unique constraint and rolls the transaction back.
 */
export async function createCorrectiveActionIn(tx: Tx, input: { checkUpId: string; createdById: string }): Promise<{ id: string; assigneeId: string | null }> {
  const checkUp = await tx.checkUp.findUniqueOrThrow({
    where: { id: input.checkUpId },
    select: { systemId: true, system: { select: { ownerId: true } }, control: { select: { ownerId: true } } },
  });
  const recipientId = checkUpRecipientId({ system: checkUp.system, control: checkUp.control });
  const assigneeId = recipientId && (await isEligibleAssignee(tx, recipientId, checkUp.systemId)) ? recipientId : null;
  return tx.correctiveAction.create({
    data: { checkUpId: input.checkUpId, assigneeId, createdById: input.createdById },
    select: { id: true, assigneeId: true },
  });
}

/**
 * An Internal Auditor creates the Corrective Action of an existing Nonconformity. Throws
 * `CheckUpResponseError`: 403 unless `user` is an Internal Auditor (checked before anything is read), 404 if there is
 * no such Check-up, 409 if it isn't evaluated as a Nonconformity or already has an action. A refusal
 * changes nothing. Takes the Check-up's row lock first, so concurrent attempts run one after the other
 * and the loser is refused; works on a closed audit and leaves the Check-up untouched.
 */
export async function createCorrectiveAction(checkUpId: string, user: { id: string; role: UserRole }): Promise<{ id: string; assigneeId: string | null }> {
  if (!canCreateCorrectiveActions(user)) throw new CheckUpResponseError(403, "Only an Internal Auditor can create a Corrective Action");
  return prisma.$transaction(async (tx) => {
    if (!(await lockCheckUp(tx, checkUpId))) throw new CheckUpResponseError(404, "Check-up not found");
    const checkUp = await tx.checkUp.findUnique({
      where: { id: checkUpId },
      select: { evaluation: { select: { outcome: true } }, correctiveAction: { select: { id: true } } },
    });
    if (!checkUp) throw new CheckUpResponseError(404, "Check-up not found");
    const refusal = correctiveActionCreationRefusal({ outcome: checkUp.evaluation?.outcome ?? null, hasAction: checkUp.correctiveAction !== null });
    if (refusal) throw new CheckUpResponseError(409, refusal);
    return createCorrectiveActionIn(tx, { checkUpId, createdById: user.id });
  });
}

/** Takes the action's row lock (`FOR UPDATE`): concurrent changes, submissions and decisions on one action run one after the other. False if there is no such action. */
export async function lockCorrectiveAction(tx: Tx, id: string): Promise<boolean> {
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "CorrectiveAction" WHERE "id" = ${id} FOR UPDATE`;
  return locked.length > 0;
}

/** What `canReadActionIn` and the pause check need of an action: select it with the action. */
export const ACTION_ACCESS_SELECT = {
  status: true,
  assigneeId: true,
  checkUp: { select: { systemId: true, system: { select: { ownerId: true } }, control: { select: { ownerId: true } } } },
} as const;

type ActionAccessRow = {
  assigneeId: string | null;
  checkUp: { systemId: string | null; system: { ownerId: string } | null; control: { ownerId: string | null } };
};

/** The action's current target owner: the Check-up recipient (the System's owner, or the Control's current Control Owner), never stored. */
export function targetOwnerIdOf(action: { checkUp: { system: { ownerId: string } | null; control: { ownerId: string | null } } }): string | null {
  return checkUpRecipientId({ system: action.checkUp.system, control: action.checkUp.control });
}

/**
 * The same rule as `canReadCorrectiveActionAs`, for a write path that has the action's row (`ACTION_ACCESS_SELECT`) and no detail:
 * an Internal Auditor, the current assignee while still eligible, or the current target owner. Reads on `db`.
 */
export async function canReadActionIn(db: Tx, user: { id: string; role: UserRole }, action: ActionAccessRow): Promise<boolean> {
  const assigneeEligible = action.assigneeId === user.id && (await isEligibleAssignee(db, user.id, action.checkUp.systemId));
  return canReadCorrectiveActionAs(user, {
    assignee: action.assigneeId === null ? null : { id: action.assigneeId },
    needsReassignment: action.assigneeId === user.id ? !assigneeEligible : false,
    targetOwnerId: targetOwnerIdOf(action),
  });
}

/**
 * Throws the 409 of a write on an action whose System is closed (#589): the action is paused, read-only, and the refusal is the
 * System's own closed wording. Not for a Verified action, which is final and not shown as paused; the callers refuse that first.
 * Organization actions never pause. Call it under the action's row lock, before writing anything.
 */
export async function refuseIfActionPaused(db: Tx, action: { checkUp: { systemId: string | null } }): Promise<void> {
  const refusal = await closedSystemRefusalIn(db, action.checkUp.systemId);
  if (refusal) throw new CheckUpResponseError(409, refusal);
}

/** What a Change Event about the action names: its Control, target and Internal Audit. Reads on `tx`. */
export async function correctiveActionEventSubject(tx: Tx, id: string): Promise<{ controlCode: string; systemName: string | null; auditTitle: string }> {
  const { checkUp } = await tx.correctiveAction.findUniqueOrThrow({
    where: { id },
    select: { checkUp: { select: { control: { select: { code: true } }, system: { select: { name: true } }, internalAudit: { select: { title: true } } } } },
  });
  return { controlCode: checkUp.control.code, systemName: checkUp.system?.name ?? null, auditTitle: checkUp.internalAudit.title };
}

export type CorrectiveActionChange = {
  /** A User id to assign or reassign to, or null to unassign; omitted leaves the assignee alone. */
  assigneeId?: string | null;
  /** The remediation due date to set or change, or null to clear it; omitted leaves it alone. */
  dueDate?: Date | null;
};

/**
 * An Internal Auditor assigns, reassigns or unassigns a Corrective Action and sets, changes or clears its due date (#587), in one
 * write. Throws `CheckUpResponseError`: 403 unless `user` is an Internal Auditor (checked before anything is read), 404 if there is
 * no such action, 400 if the new assignee isn't eligible (`isEligibleAssignee`: active, can access the target, not an Internal
 * Auditor) or the new due date is in the past. A refusal changes nothing. The action's row is locked first, so concurrent changes run
 * one after the other. A Verified action is final (#588): 409, nothing changed. A change writes the action row and one
 * CORRECTIVE_ACTION_CHANGED Change Event in the same transaction, and nothing else: not the Check-up, the audit or the Risk; a write
 * that changes nothing writes no event. A change of System owner or Control Owner never reaches this: the assignee stays until an
 * Internal Auditor changes it. Reassigning while a revision awaits verification leaves that revision in the queue. While the target
 * System is closed the action is paused (#589): 409 with the System's closed wording, nothing changed.
 */
export async function updateCorrectiveAction(
  id: string,
  user: { id: string; role: UserRole },
  change: CorrectiveActionChange,
  now = new Date(),
): Promise<{ id: string; assigneeId: string | null; dueDate: string | null }> {
  if (!canAssignCorrectiveActions(user)) throw new CheckUpResponseError(403, "Only an Internal Auditor can assign a Corrective Action or set its due date");
  return prisma.$transaction(async (tx) => {
    if (!(await lockCorrectiveAction(tx, id))) throw new CheckUpResponseError(404, "Corrective Action not found");
    const action = await tx.correctiveAction.findUnique({ where: { id }, select: { status: true, assigneeId: true, dueDate: true, checkUp: { select: { systemId: true } } } });
    if (!action) throw new CheckUpResponseError(404, "Corrective Action not found");
    if (correctiveActionIsFinal(action.status)) throw new CheckUpResponseError(409, "This Corrective Action is verified; its assignee and due date can't change");
    await refuseIfActionPaused(tx, action);

    const data: Prisma.CorrectiveActionUncheckedUpdateInput = {};
    const what: string[] = [];
    if (change.assigneeId !== undefined) {
      // Only a changed, non-null assignee is checked: resending the current one (even a stale one) writes nothing for it.
      if (change.assigneeId !== action.assigneeId) {
        if (change.assigneeId !== null && !(await isEligibleAssignee(tx, change.assigneeId, action.checkUp.systemId))) {
          throw new CheckUpResponseError(400, "The assignee must be an active User who can access the target and is not an Internal Auditor");
        }
        data.assigneeId = change.assigneeId;
        what.push(change.assigneeId === null ? "unassigned" : action.assigneeId === null ? "assigned" : "reassigned");
      }
    }
    if (change.dueDate !== undefined) {
      const unchanged = change.dueDate?.getTime() === action.dueDate?.getTime();
      if (!unchanged) {
        const refusal = change.dueDate === null ? null : correctiveActionDueDateRefusal(change.dueDate, utcToday(now));
        if (refusal) throw new CheckUpResponseError(400, refusal);
        data.dueDate = change.dueDate;
        what.push(change.dueDate === null ? "due date cleared" : action.dueDate === null ? "due date set" : "due date changed");
      }
    }
    let updated = { id, assigneeId: action.assigneeId, dueDate: action.dueDate };
    if (Object.keys(data).length > 0) {
      updated = await tx.correctiveAction.update({ where: { id }, data, select: { id: true, assigneeId: true, dueDate: true } });
      await logChangeEvent(null, "CORRECTIVE_ACTION_CHANGED", describeCorrectiveActionEvent(what.join(" and "), await correctiveActionEventSubject(tx, id)), user.id, tx);
    }
    return { id: updated.id, assigneeId: updated.assigneeId, dueDate: updated.dueDate ? formatCalendarDate(updated.dueDate) : null };
  });
}

export type CorrectiveActionDetail = {
  id: string;
  status: CorrectiveActionStatus;
  assignee: { id: string; name: string } | null;
  /** The assignee is set but not eligible now (deactivated, lost access to the target, or an Internal Auditor): the audit team reassigns it (#587). */
  needsReassignment: boolean;
  /** The current target owner (the Check-up recipient: the System's owner, or the Control's Control Owner), who follows the action read-only (#589). */
  targetOwnerId: string | null;
  /**
   * Why the action is paused (#589), in the System's closed wording, or null: its System is closed (Rejected, or Not selected) and
   * it isn't Verified. Derived on every read, so reopening the System resumes it with nothing written; an Organization action never pauses.
   */
  pausedReason: string | null;
  /** The remediation due date, `YYYY-MM-DD`, or null until it is set. */
  dueDate: string | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  checkUp: {
    id: string;
    control: { code: string; title: string };
    target: { kind: "system"; id: string; name: string } | { kind: "organization" };
    audit: { id: string; title: string };
    evaluationComment: string | null;
  };
  /** The linked Risk (#157), reached through the Check-up; the action doesn't change it. */
  risk: { id: string; title: string; systemId: string | null } | null;
  /** Every revision, oldest first, with its references and decision (#588). */
  revisions: CorrectiveActionRevisionDetail[];
};

export type CorrectiveActionRevisionDetail = {
  id: string;
  number: number;
  description: string;
  submittedBy: { id: string; name: string } | null;
  submittedAt: string;
  references: { url: string; note: string | null }[];
  decision: CorrectiveActionDecision | null;
  decidedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  decisionReason: string | null;
};

/** One Corrective Action, or null if there is none. Authorisation is the caller's (`canReadCorrectiveActionAs`). */
export async function getCorrectiveActionDetail(id: string): Promise<CorrectiveActionDetail | null> {
  // One snapshot: the action and the Check-up, Control, audit, evaluation and Risk it reads can't disagree under a concurrent delete.
  return prisma.$transaction(async (tx) => {
    const action = await tx.correctiveAction.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        dueDate: true,
        createdAt: true,
        assignee: { select: { id: true, name: true, role: true, deactivatedAt: true } },
        createdBy: { select: { id: true, name: true } },
        checkUp: {
          select: {
            id: true,
            control: { select: { code: true, title: true, ownerId: true } },
            system: { select: { id: true, name: true, ownerId: true, evaluationClosedAt: true, status: true } },
            internalAudit: { select: { id: true, title: true } },
            evaluation: { select: { comment: true } },
            risk: { select: { id: true, title: true, systemId: true } },
          },
        },
        revisions: {
          orderBy: { number: "asc" },
          select: {
            id: true,
            number: true,
            description: true,
            submittedAt: true,
            decision: true,
            decidedAt: true,
            decisionReason: true,
            submittedBy: { select: { id: true, name: true } },
            decidedBy: { select: { id: true, name: true } },
            references: { orderBy: { position: "asc" }, select: { url: true, note: true } },
          },
        },
      },
    });
    if (!action) return null;
    const ineligible = await ineligibleAssignedActionIds(tx, [{ id: action.id, systemId: action.checkUp.system?.id ?? null, assignee: action.assignee }]);
    return {
      id: action.id,
      status: action.status,
      assignee: action.assignee && { id: action.assignee.id, name: action.assignee.name },
      needsReassignment: ineligible.has(action.id),
      targetOwnerId: checkUpRecipientId({ system: action.checkUp.system, control: action.checkUp.control }),
      pausedReason: action.status !== "VERIFIED" && action.checkUp.system?.evaluationClosedAt ? closedRefusalText(action.checkUp.system.status) : null,
      dueDate: action.dueDate ? formatCalendarDate(action.dueDate) : null,
      createdBy: action.createdBy,
      createdAt: action.createdAt.toISOString(),
      checkUp: {
        id: action.checkUp.id,
        control: { code: action.checkUp.control.code, title: action.checkUp.control.title },
        target: action.checkUp.system ? { kind: "system", id: action.checkUp.system.id, name: action.checkUp.system.name } : { kind: "organization" },
        audit: action.checkUp.internalAudit,
        evaluationComment: action.checkUp.evaluation?.comment ?? null,
      },
      risk: action.checkUp.risk,
      revisions: action.revisions.map((revision) => ({
        ...revision,
        submittedAt: revision.submittedAt.toISOString(),
        decidedAt: revision.decidedAt?.toISOString() ?? null,
      })),
    };
  }, { isolationLevel: "RepeatableRead" });
}

/**
 * The Users an Internal Auditor can pick as the assignee of an action on `systemId` (null: the Organization): the eligible ones,
 * by name. The same rule as `isEligibleAssignee`, batched; the write checks it again.
 */
export async function listEligibleAssignees(systemId: string | null): Promise<{ id: string; name: string }[]> {
  return prisma.$transaction(async (tx) => {
    const candidates = await tx.user.findMany({
      where: { deactivatedAt: null, role: { notIn: ROLES_NEVER_ASSIGNED_CORRECTIVE_ACTIONS } },
      select: { id: true, name: true, role: true, deactivatedAt: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const ineligible = await ineligibleAssignedActionIds(tx, candidates.map((user) => ({ id: user.id, systemId, assignee: user })));
    return candidates.filter((user) => !ineligible.has(user.id)).map((user) => ({ id: user.id, name: user.name }));
  }, { isolationLevel: "RepeatableRead" });
}
