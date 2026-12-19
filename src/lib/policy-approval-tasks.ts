import type { UserRole } from "@prisma/client";
import { ACTIVE_USER } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/lib/task-row";

/** What an Admin's row says: to decide, or (for the Admin who submitted it) waiting for another Admin, or that there is none. */
export function policyApprovalRowFor(userId: string, version: { submittedById: string | null; submitterName: string }, otherActiveAdmins: boolean): Pick<TaskRow, "subtitle" | "tone" | "status"> {
  if (version.submittedById !== userId) return { subtitle: `New version submitted by ${version.submitterName}`, tone: "accent", status: "To decide" };
  if (otherActiveAdmins) return { subtitle: "You submitted this version: another Admin decides", tone: "neutral", status: "Waiting for another Admin" };
  return { subtitle: "You submitted this version and no other Admin can approve it: add another Admin", tone: "warn", status: "No other Admin can approve this" };
}

/**
 * The "My tasks" rows of Organization Policy versions waiting for approval (#611, slice 2 of #552), derived on every read from the
 * SUBMITTED versions and the Users' current roles, never stored, so a row goes the moment the version is decided or sent back. Every
 * Admin gets one row per submitted version, so the queue is shared (the live-loader pattern of `waiver-approval-tasks.ts`):
 *
 * - An Admin other than the one who submitted it gets "To decide".
 * - The Admin who submitted it still gets the row, but it can't be decided by them: it says "Waiting for another Admin", and when no
 *   other active Admin exists it says so ("No other Admin can approve this"), because an Admin who is the only one has to ask for
 *   another to be added before the version can move.
 *
 * Nobody but an Admin gets a row (the owner and Compliance Managers see the version on the policy page).
 */
export async function getPolicyApprovalTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  if (user.role !== "ADMIN") return [];
  return prisma.$transaction(async (tx) => {
    const submitted = await tx.organizationPolicyVersion.findMany({
      where: { state: "SUBMITTED" },
      select: {
        id: true,
        policyId: true,
        submittedAt: true,
        submittedById: true,
        submittedBy: { select: { name: true } },
        policy: { select: { title: true } },
      },
      orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    });
    if (submitted.length === 0) return [];
    const admins = await tx.user.findMany({ where: { role: "ADMIN", ...ACTIVE_USER }, select: { id: true } });
    const rows: TaskRow[] = [];
    for (const version of submitted) {
      const base = {
        id: `${version.id}:policy-approval`,
        kind: "Policy approval",
        title: version.policy.title,
        updatedAt: version.submittedAt ?? undefined,
        href: `/organization/policies/${version.policyId}`,
      };
      const others = admins.some((admin) => admin.id !== user.id);
      rows.push({ ...base, ...policyApprovalRowFor(user.id, { submittedById: version.submittedById, submitterName: version.submittedBy?.name ?? "someone" }, others) });
    }
    return rows;
  }, READ_SNAPSHOT);
}
