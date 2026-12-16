import type { CorrectiveActionStatus, Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatCalendarDate } from "@/lib/internal-audit-rules";
import { checkUpRecipientId } from "@/lib/check-up-response-rules";
import { CheckUpResponseError, lockCheckUp } from "@/lib/check-up-responses";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import {
  canCreateCorrectiveActions,
  correctiveActionCreationRefusal,
  roleAndStateEligible,
} from "@/lib/corrective-action-rules";

/**
 * Corrective Actions (#547, slice 1 = #586). One action per Check-up evaluated as Nonconformity,
 * created in the evaluation's transaction (`createCorrectiveActionIn`) or, for an existing
 * Nonconformity, explicitly by an Internal Auditor (`createCorrectiveAction`), also after the audit
 * closed. Either way it writes the action row and nothing else: not the Check-up, its response or
 * evaluation, not the audit, not the Risk or its milestones, and no Change Event (the existing
 * `CHECK_UP_EVALUATED` event already records the finding; no existing event kind fits an action's
 * creation, so none is written; a later slice adds them with the lifecycle). `checkUpId` is unique,
 * the backstop under the Check-up's row lock.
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

export type CorrectiveActionDetail = {
  id: string;
  status: CorrectiveActionStatus;
  assignee: { id: string; name: string } | null;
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
};

/** One Corrective Action, or null if there is none. Authorisation is the caller's (`canReadCorrectiveAction`). */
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
        assignee: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        checkUp: {
          select: {
            id: true,
            control: { select: { code: true, title: true } },
            system: { select: { id: true, name: true } },
            internalAudit: { select: { id: true, title: true } },
            evaluation: { select: { comment: true } },
            risk: { select: { id: true, title: true, systemId: true } },
          },
        },
      },
    });
    if (!action) return null;
    return {
      id: action.id,
      status: action.status,
      assignee: action.assignee,
      dueDate: action.dueDate ? formatCalendarDate(action.dueDate) : null,
      createdBy: action.createdBy,
      createdAt: action.createdAt.toISOString(),
      checkUp: {
        id: action.checkUp.id,
        control: action.checkUp.control,
        target: action.checkUp.system ? { kind: "system", id: action.checkUp.system.id, name: action.checkUp.system.name } : { kind: "organization" },
        audit: action.checkUp.internalAudit,
        evaluationComment: action.checkUp.evaluation?.comment ?? null,
      },
      risk: action.checkUp.risk,
    };
  }, { isolationLevel: "RepeatableRead" });
}
