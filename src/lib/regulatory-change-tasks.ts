import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isOverdue } from "@/lib/regulatory-change-rules";
import { canActOnRegulatoryChange } from "@/lib/regulatory-changes";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of Regulatory Changes (#630), for the change's owner while they can still act on it: a row for each change awaiting
 * a decision ("Overdue" after the action deadline day), and one for a change that Applies only once it is overdue. Derived on every read,
 * so a row goes when the change is decided, closed or handed over. The Framework it nests can't be deleted while a change refers to it.
 */
export async function getRegulatoryChangeTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  const changes = await prisma.regulatoryChange.findMany({
    where: { ownerId: user.id, closedAt: null },
    select: {
      id: true,
      title: true,
      status: true,
      actionDeadline: true,
      closedAt: true,
      updatedAt: true,
      framework: { select: { isBase: true, ownerId: true } },
    },
    orderBy: [{ actionDeadline: "asc" }, { title: "asc" }, { id: "asc" }],
  });
  return changes.flatMap((change): TaskRow[] => {
    if (!canActOnRegulatoryChange(user, change.framework)) return [];
    const overdue = isOverdue(change, now);
    const awaiting = change.status === "AWAITING_DECISION";
    if (!awaiting && !overdue) return [];
    return [
      {
        id: `${change.id}:regulatory-change`,
        kind: "Regulatory change",
        title: change.title,
        subtitle: `${awaiting ? "Decide whether it applies" : "Applies: still open"}. Action deadline ${change.actionDeadline.toISOString().slice(0, 10)}`,
        tone: overdue ? "danger" : "warn",
        status: overdue ? "Overdue" : "Awaiting decision",
        updatedAt: change.updatedAt,
        href: `/frameworks/regulatory-changes/${change.id}`,
      },
    ];
  });
}
