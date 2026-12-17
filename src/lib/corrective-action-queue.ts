import type { CorrectiveActionStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { canReadInternalAudits, formatCalendarDate } from "@/lib/internal-audit-rules";
import { utcToday } from "@/lib/vendor-review-rules";
import {
  auditTeamReason,
  canReadCorrectiveAction,
  canReadCorrectiveActionAs,
  correctiveActionIsOverdue,
  correctiveActionIsPaused,
  correctiveActionLane,
  type AuditTeamReason,
  type CorrectiveActionLane,
} from "@/lib/corrective-action-rules";
import { ineligibleAssignedActionIds, targetOwnerIdOf } from "@/lib/corrective-actions";

/**
 * The data of the Corrective Action queue page (#595, the follow-up of #547): the actions `user` may read, each with its lane.
 * Visibility is the one rule, `canReadCorrectiveActionAs`: an Internal Auditor reads every action; anyone else only those they
 * are the eligible assignee or the current target owner of. Nothing about another action leaves this function, not its id, its
 * name or a count, so the page can hand the result to the browser as it is. The lane is derived from stored status,
 * `needsReassignment` (`ineligibleAssignedActionIds`) and the System's closure, the same way My tasks does it (`auditTeamReason`).
 * One `RepeatableRead` snapshot, every query on `tx`; the eligibility check is batched per distinct assignee.
 */

export type CorrectiveActionQueueItem = {
  id: string;
  lane: CorrectiveActionLane;
  status: CorrectiveActionStatus;
  /** Why the audit team has to act (unassigned, undated, or an assignee who can no longer take it); null once an eligible, dated assignee has it or the action is Verified or Submitted. */
  reason: AuditTeamReason | null;
  control: { code: string; title: string };
  target: { kind: "system"; name: string } | { kind: "organization" };
  /** Null unless the reader may read Internal Audits: the action page shows the audit only to them, and a delegated assignee sees no audit name (#589). */
  auditTitle: string | null;
  assigneeName: string | null;
  needsReassignment: boolean;
  /** `YYYY-MM-DD`, or null. */
  dueDate: string | null;
  /** The due date has passed. Never for a Verified or a paused action, whose clock isn't running. */
  overdue: boolean;
};

export type CorrectiveActionQueue = {
  /** "all" for an Internal Auditor, "readable" for everyone else: only actions on targets they can open. */
  scope: "all" | "readable";
  /** Sorted lane by lane in `LANE_ORDER`, within a lane overdue first, then by due date (undated last). */
  items: CorrectiveActionQueueItem[];
};

export const LANE_ORDER: CorrectiveActionLane[] = ["TO_VERIFY", "NEEDS_TEAM", "WITH_ASSIGNEE", "PAUSED", "VERIFIED"];

export async function loadCorrectiveActionQueue(user: { id: string; role: UserRole }, now = new Date()): Promise<CorrectiveActionQueue> {
  const today = utcToday(now);
  const all = canReadCorrectiveAction(user);
  return prisma.$transaction(async (tx) => {
    const actions = await tx.correctiveAction.findMany({
      where: all
        ? {}
        : {
            OR: [{ assigneeId: user.id }, { checkUp: { system: { ownerId: user.id } } }, { checkUp: { systemId: null, control: { ownerId: user.id } } }],
          },
      select: {
        id: true,
        status: true,
        dueDate: true,
        createdAt: true,
        assignee: {
          select: { id: true, name: true, role: true, deactivatedAt: true },
        },
        checkUp: {
          select: {
            control: { select: { code: true, title: true, ownerId: true } },
            system: {
              select: {
                id: true,
                name: true,
                ownerId: true,
                evaluationClosedAt: true,
              },
            },
            internalAudit: { select: { title: true } },
          },
        },
      },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
    });
    const ineligible = await ineligibleAssignedActionIds(
      tx,
      actions.map((action) => ({
        id: action.id,
        systemId: action.checkUp.system?.id ?? null,
        assignee: action.assignee,
      })),
    );
    const rows: {
      item: CorrectiveActionQueueItem;
      createdAt: Date;
      due: Date | null;
    }[] = [];
    for (const action of actions) {
      const needsReassignment = ineligible.has(action.id);
      // The one read rule, applied to every row the query returned: the query only narrows what is worth checking.
      if (
        !canReadCorrectiveActionAs(user, {
          assignee: action.assignee && { id: action.assignee.id },
          needsReassignment,
          targetOwnerId: targetOwnerIdOf(action),
        })
      )
        continue;
      const systemClosed = action.checkUp.system?.evaluationClosedAt != null;
      const facts = {
        hasAssignee: action.assignee !== null,
        needsReassignment,
        hasDueDate: action.dueDate !== null,
      };
      const paused = correctiveActionIsPaused({
        status: action.status,
        systemClosed,
      });
      rows.push({
        createdAt: action.createdAt,
        due: action.dueDate,
        item: {
          id: action.id,
          lane: correctiveActionLane({
            status: action.status,
            systemClosed,
            ...facts,
          }),
          status: action.status,
          reason: action.status === "VERIFIED" ? null : auditTeamReason(facts),
          control: {
            code: action.checkUp.control.code,
            title: action.checkUp.control.title,
          },
          target: action.checkUp.system ? { kind: "system", name: action.checkUp.system.name } : { kind: "organization" },
          auditTitle: canReadInternalAudits(user) ? action.checkUp.internalAudit.title : null,
          assigneeName: action.assignee?.name ?? null,
          needsReassignment,
          dueDate: action.dueDate ? formatCalendarDate(action.dueDate) : null,
          overdue: action.status !== "VERIFIED" && !paused && correctiveActionIsOverdue(action.dueDate, today),
        },
      });
    }
    const laneRank = (lane: CorrectiveActionLane) => LANE_ORDER.indexOf(lane);
    rows.sort(
      (a, b) =>
        laneRank(a.item.lane) - laneRank(b.item.lane) ||
        Number(b.item.overdue) - Number(a.item.overdue) ||
        (a.due && b.due ? a.due.getTime() - b.due.getTime() : Number(a.due === null) - Number(b.due === null)) ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        a.item.id.localeCompare(b.item.id),
    );
    return {
      scope: all ? "all" : "readable",
      items: rows.map((row) => row.item),
    };
  }, READ_SNAPSHOT);
}
