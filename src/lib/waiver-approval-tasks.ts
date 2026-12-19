import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/lib/task-row";
import { formatDay } from "@/lib/format";
import { isReadOnlySystemRole } from "@/lib/system-permissions";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canDecideWaiverApproval, waiverReminder, WAIVER_DECIDER_ROLES } from "@/lib/waiver-approval-rules";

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

/**
 * The expiry reminder of Waiver Approvals (#604, slice 2 of #550) for the System's current owner (never the requester or approver),
 * derived on every read from the APPROVED rows, the UTC day of `now` and the System's current owner, never stored, so a retry or a
 * late scheduled run can't duplicate or miss one (the live-loader pattern of `evidence-renewal-tasks.ts`). One row per approval:
 *
 * - From 30 calendar days before its last valid day (at once for a term shorter than that) through that day: "Expires soon".
 * - From the next UTC day: the same row, now "Expired", the follow-up: the owner asks for a fresh approval from the Control.
 *
 * The id is the approval's, whatever its state, so the row turns into the follow-up instead of a second one. It goes the moment the
 * approval is SUPERSEDED (a renewal or a fresh request was approved). It stays, saying the request is waiting, while one is pending
 * (the conservative choice: nothing is hidden until the decision lands) and then links to that request. A closed System has none.
 */
export async function getWaiverExpiryTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  if (isReadOnlySystemRole(user)) return [];
  return prisma.$transaction(async (tx) => {
    const visible = await visibleSystemsWhere(user, tx);
    const approved = await tx.waiverApproval.findMany({
      where: { status: "APPROVED", expiresOn: { not: null }, system: { is: { AND: [visible, { evaluationClosedAt: null }, { ownerId: user.id }] } } },
      select: {
        id: true,
        systemId: true,
        controlId: true,
        expiresOn: true,
        decidedAt: true,
        system: { select: { name: true } },
        control: { select: { code: true, title: true } },
      },
      orderBy: [{ expiresOn: "asc" }, { id: "asc" }],
    });
    if (approved.length === 0) return [];
    // The pending requests for those Systems and Controls (at most one each), in the same snapshot.
    const pending = await tx.waiverApproval.findMany({
      where: { status: "PENDING", systemId: { in: [...new Set(approved.map((row) => row.systemId))] }, controlId: { in: [...new Set(approved.map((row) => row.controlId))] } },
      select: { id: true, systemId: true, controlId: true },
    });
    const rows: TaskRow[] = [];
    for (const approval of approved) {
      if (!approval.expiresOn) continue;
      const reminder = waiverReminder(approval.expiresOn, now);
      if (!reminder) continue;
      const waiting = pending.find((row) => row.systemId === approval.systemId && row.controlId === approval.controlId);
      const through = formatDay(approval.expiresOn.toISOString());
      const expired = reminder.kind === "EXPIRED";
      const when = expired ? `expired after ${through}` : reminder.daysLeft === 0 ? `valid through today, ${through}` : `valid through ${through} (${reminder.daysLeft} day${reminder.daysLeft === 1 ? "" : "s"} left)`;
      rows.push({
        id: `${approval.id}:waiver-expiry`,
        kind: "Waiver Approval",
        title: `${approval.control.code} — ${approval.control.title}`,
        subtitle: `${approval.system.name} · ${when}${waiting ? " · a request is waiting for a decision" : expired ? " · ask for a fresh approval" : " · request a renewal before it ends"}`,
        tone: expired ? "danger" : "warn",
        status: expired ? "Waiver Approval expired" : "Waiver Approval expires soon",
        updatedAt: approval.expiresOn,
        href: waiting ? `/waiver-approvals/${waiting.id}` : `/systems/${approval.systemId}#controls/${encodeURIComponent(approval.control.code)}`,
      });
    }
    return rows;
  }, READ_SNAPSHOT);
}
