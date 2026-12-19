import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { applicableAssessmentKeys } from "@/lib/waiver-approval-report";
import { DETAIL_SELECT, toDetail, type WaiverApprovalDetail } from "@/lib/waiver-approvals";
import { canRequestWaiverApproval } from "@/lib/waiver-approval-rules";

/**
 * The data of the Waiver Approval queue (#606, slice 4 of #550, design proposal A "Approver's queue"): every Waiver Approval on a System
 * the acting user may read (System visibility, ADR 0004: an owner sees their own Systems, a Risk Owner or an Admin every System), and the
 * Waived Assessments of those Systems that have no approval standing. Nothing about a System the user can't read leaves this function,
 * not a record, a name or a count, so the page and the route can hand the result to the browser as it is. One `RepeatableRead` snapshot,
 * every query on `tx`. History stays: expired, revoked, ended and superseded records are listed like the rest.
 */

/** A Waived Control Assessment on an open System, applicable now, with no pending request and no approval (current or expired). */
export type WaiverQueueNoApproval = {
  assessmentId: string;
  system: { id: string; name: string; ownerName: string };
  control: { id: string; code: string; title: string };
  /** The reader is the System's current owner, who may file a request for it. */
  canRequest: boolean;
};

export type WaiverQueue = {
  /** The UTC day the lanes were derived for, `YYYY-MM-DD`. */
  today: string;
  /** Newest request first. */
  approvals: WaiverApprovalDetail[];
  noApproval: WaiverQueueNoApproval[];
};

export async function loadWaiverQueue(user: { id: string; role: UserRole }, now = new Date()): Promise<WaiverQueue> {
  return prisma.$transaction(async (tx) => {
    const visible = await visibleSystemsWhere(user, tx);
    const rows = await tx.waiverApproval.findMany({
      where: { system: { is: visible } },
      select: DETAIL_SELECT,
      orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
    });
    const approvals = rows.map((row) => toDetail(row, user, now));

    // A Waived Assessment that no pending request or approval (current or expired) accompanies. A rejected, withdrawn, revoked or
    // ended record is history: the Control is Waived with no time-limited approval, so it is listed here too.
    const holding = new Set(approvals.filter((item) => item.state === "PENDING" || item.state === "APPROVED" || item.state === "EXPIRED").map((item) => `${item.system.id}:${item.control.id}`));
    const waived = await tx.controlAssessment.findMany({
      where: { status: "WAIVED", system: { is: { AND: [visible, { evaluationClosedAt: null }] } } },
      select: { id: true, systemId: true, controlId: true, system: { select: { id: true, name: true, ownerId: true, owner: { select: { name: true } } } }, control: { select: { id: true, code: true, title: true } } },
    });
    const candidates = waived.filter((assessment) => !holding.has(`${assessment.systemId}:${assessment.controlId}`));
    // Only a Control that still applies: a stale Assessment left behind by a scope change has no approval to ask for.
    const applying = await applicableAssessmentKeys(tx, candidates);
    const noApproval = candidates
      .filter((assessment) => applying.has(`${assessment.systemId}:${assessment.controlId}`))
      .map((assessment) => ({
        assessmentId: assessment.id,
        system: { id: assessment.system.id, name: assessment.system.name, ownerName: assessment.system.owner.name },
        control: assessment.control,
        canRequest: canRequestWaiverApproval(user, assessment.system),
      }))
      .sort((a, b) => a.system.name.localeCompare(b.system.name, "en", { sensitivity: "base" }) || a.control.code.localeCompare(b.control.code, "en", { numeric: true }));
    return { today: now.toISOString().slice(0, 10), approvals, noApproval };
  }, READ_SNAPSHOT);
}
