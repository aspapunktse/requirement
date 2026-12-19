import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/lib/task-row";
import { formatDay } from "@/lib/format";
import { isReadOnlySystemRole } from "@/lib/system-permissions";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canDecideWaiverApproval, WAIVER_DECIDER_ROLES } from "@/lib/waiver-approval-rules";

/**
 * The "My tasks" rows of pending Waiver Approvals (#603, slice 1 of #550), derived on every read from the pending requests, the Users'
 * current role and the System's current owner, never stored, so a row goes the moment its cause does. Two audiences:
 *
 * - The shared decision queue: every Risk Owner and Admin who can see the System gets "To decide", except the original requester and
 *   the System's current owner (`canDecideWaiverApproval`, the rule the route enforces). A Business Risk Owner never gets one.
 * - The System's current owner (never the stored requester) gets a read-only "Waiting for a decision" row, so after a handover the
 *   owner-side work follows the new owner.
 *
 * A request on a closed System has no row for anyone (it can't be decided); reopening brings it back.
 */
export async function getWaiverApprovalTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  const mayDecide = WAIVER_DECIDER_ROLES.includes(user.role);
  const mayOwn = !isReadOnlySystemRole(user);
  if (!mayDecide && !mayOwn) return [];
  return prisma.$transaction(async (tx) => {
    const visible = await visibleSystemsWhere(user, tx);
    const pending = await tx.waiverApproval.findMany({
      where: {
        status: "PENDING",
        system: { is: { AND: [visible, { evaluationClosedAt: null }, ...(mayDecide ? [] : [{ ownerId: user.id }])] } },
      },
      select: {
        id: true,
        requestedAt: true,
        requestedExpiry: true,
        requestedById: true,
        requestedBy: { select: { name: true } },
        system: { select: { name: true, ownerId: true } },
        control: { select: { code: true, title: true } },
      },
      orderBy: [{ requestedAt: "asc" }, { id: "asc" }],
    });
    const rows: TaskRow[] = [];
    for (const approval of pending) {
      const base = {
        id: `${approval.id}:waiver-approval`,
        kind: "Waiver Approval",
        title: `${approval.control.code} — ${approval.control.title}`,
        updatedAt: approval.requestedAt,
        href: `/waiver-approvals/${approval.id}`,
      };
      const until = `expiry asked for ${formatDay(approval.requestedExpiry.toISOString())}`;
      if (canDecideWaiverApproval(user, approval, approval.system)) {
        rows.push({ ...base, subtitle: `${approval.system.name} · requested by ${approval.requestedBy.name} · ${until}`, tone: "accent", status: "To decide" });
      } else if (approval.system.ownerId === user.id && mayOwn) {
        rows.push({ ...base, id: `${base.id}:follow`, subtitle: `${approval.system.name} · requested by ${approval.requestedBy.name} · ${until}`, tone: "neutral", status: "Waiting for a decision" });
      }
    }
    return rows;
  }, READ_SNAPSHOT);
}
