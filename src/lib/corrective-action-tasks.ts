import type { CorrectiveActionStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/components/ui/TaskTable";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { utcToday } from "@/lib/vendor-review-rules";
import { canAssignCorrectiveActions, correctiveActionIsOverdue, roleAndStateEligible } from "@/lib/corrective-action-rules";
import { ineligibleAssignedActionIds } from "@/lib/corrective-actions";

/**
 * The "My tasks" rows of Corrective Actions (#587, #588, slices 2 and 3 of #547), derived on every read from the actions that aren't
 * Verified and the Users' current role, activation and access, never stored, so each goes when its cause is fixed. Two audiences:
 *
 * - The assignee, for an action assigned to them while they are still eligible: "Open", or "Overdue" once its due date has passed
 *   (the due date is in the subtitle, "no due date" when none is set); "Returned" with the Internal Auditor's reason once a revision
 *   came back; "Awaiting verification" while their revision waits for a decision. None once the action is Verified. An assignee who
 *   was deactivated, lost access to the target or became an Internal Auditor has no row any more; the action is the audit team's to
 *   reassign (a revision they submitted stays in the verification queue).
 * - Every Internal Auditor (the audit team's shared queue): "To verify" for each submitted revision, the original evaluator and the
 *   submitter (now an Internal Auditor) included, the latter marked as their own, which another auditor decides; and, for an action
 *   not Verified, "Needs reassignment" (assignee set but no longer eligible), "Unassigned", or "No due date" (assigned and
 *   eligible, but undated), in that order of precedence. An assigned, eligible, dated action is the assignee's and has no such row.
 *   An action both awaiting verification and needing the audit team has both rows. An Internal Auditor is never an eligible
 *   assignee, so the two audiences never overlap.
 *
 * Set-based: one read of the actions in one snapshot, and the eligibility check is batched
 * (`ineligibleAssignedActionIds`: one visibility read per distinct assignee who needs one, not per action).
 */

type OpenAction = {
  id: string;
  dueDate: Date | null;
  createdAt: Date;
  status: CorrectiveActionStatus;
  assignee: { id: string; role: UserRole; deactivatedAt: Date | null } | null;
  /** The newest revision, if any: what the verification queue and a returned action show. */
  revisions: { number: number; submittedById: string | null; submittedAt: Date; decisionReason: string | null }[];
  checkUp: { control: { code: string; title: string }; system: { id: string; name: string } | null; internalAudit: { title: string } };
};

const ACTION_SELECT = {
  id: true,
  dueDate: true,
  createdAt: true,
  status: true,
  assignee: { select: { id: true, role: true, deactivatedAt: true } },
  revisions: { orderBy: { number: "desc" }, take: 1, select: { number: true, submittedById: true, submittedAt: true, decisionReason: true } },
  checkUp: { select: { control: { select: { code: true, title: true } }, system: { select: { id: true, name: true } }, internalAudit: { select: { title: true } } } },
} as const;

function row(action: OpenAction, status: string, tone: TaskRow["tone"], note: string, idSuffix = ""): TaskRow {
  const target = action.checkUp.system?.name ?? "Organization";
  return {
    id: `${action.id}:corrective-action${idSuffix}`,
    kind: "Corrective Action",
    title: `${action.checkUp.control.code} — ${action.checkUp.control.title}`,
    subtitle: `${target} · ${action.checkUp.internalAudit.title} · ${note}`,
    tone,
    status,
    updatedAt: action.createdAt,
    href: `/corrective-actions/${action.id}`,
  };
}

function dueNote(action: OpenAction, today: Date): string {
  return action.dueDate ? `due ${formatDay(action.dueDate.toISOString())}${correctiveActionIsOverdue(action.dueDate, today) ? " · Overdue" : ""}` : "no due date";
}

export async function getCorrectiveActionTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  const today = utcToday(now);
  const isAuditor = canAssignCorrectiveActions(user);
  return prisma.$transaction(async (tx) => {
    const actions: OpenAction[] = await tx.correctiveAction.findMany({
      where: { status: { not: "VERIFIED" }, ...(isAuditor ? {} : { assigneeId: user.id }) },
      select: ACTION_SELECT,
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }, { id: "asc" }],
    });
    if (actions.length === 0) return [];
    const ineligible = await ineligibleAssignedActionIds(tx, actions.map((action) => ({ id: action.id, systemId: action.checkUp.system?.id ?? null, assignee: action.assignee })));
    const rows: TaskRow[] = [];
    for (const action of actions) {
      const latest = action.revisions[0];
      if (isAuditor) {
        if (action.status === "SUBMITTED" && latest) {
          const own = latest.submittedById === user.id;
          rows.push(row(action, "To verify", "accent", `revision ${latest.number} submitted ${formatDay(latest.submittedAt.toISOString())}${own ? " · your own revision, another Internal Auditor decides it" : ""}`, ":verify"));
        }
        if (ineligible.has(action.id)) rows.push(row(action, "Needs reassignment", "danger", `the assignee can no longer take it · ${dueNote(action, today)}`));
        else if (action.assignee === null) rows.push(row(action, "Unassigned", "warn", dueNote(action, today)));
        else if (action.dueDate === null) rows.push(row(action, "No due date", "warn", "assigned, no due date"));
      } else if (action.assignee && roleAndStateEligible(action.assignee) && !ineligible.has(action.id)) {
        if (action.status === "SUBMITTED") {
          rows.push(row(action, "Awaiting verification", "accent", `revision ${latest?.number ?? 1} waits for an Internal Auditor · ${dueNote(action, today)}`));
        } else if (action.status === "RETURNED") {
          rows.push(row(action, "Returned", "danger", `${latest?.decisionReason ? `reason: ${latest.decisionReason}` : "returned"} · ${dueNote(action, today)}`));
        } else {
          const overdue = correctiveActionIsOverdue(action.dueDate, today);
          rows.push(row(action, overdue ? "Overdue" : "Open", overdue ? "danger" : "accent", `You are the assignee · ${dueNote(action, today)}`));
        }
      }
    }
    return rows;
  }, READ_SNAPSHOT);
}
