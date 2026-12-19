import type { Prisma, WaiverApprovalEndCause } from "@prisma/client";
import { getApplicableControls } from "@/lib/control-assessments";
import { readClassification } from "@/lib/change-review";
import { lockSystem } from "@/lib/system-lock";
import { WAIVER_END_CAUSE_LABEL, waiverIsCurrent } from "@/lib/waiver-approval-rules";

/**
 * The system-caused end of Waiver Approvals (#605, slice 3 of #550). When a Control stops applying to a System, or the System closes,
 * its current approval ends and its pending request is resolved, with that reason on the row, in the SAME transaction as the write
 * that caused it (the caller passes its `tx`; every query here uses it). Restoring the scope or reopening the System reactivates
 * nothing: the row stays ENDED and the owner files a fresh request.
 *
 * The helper decides from the state it re-reads, not from what the caller believes: per System, under the System's row lock (so a
 * decision that committed meanwhile is seen, and a decision that comes next sees the end), it reads the classification and the closed
 * flag through `tx`. A closed System ends every pending and current row (`SYSTEM_CLOSED`); an open one ends the rows whose Control
 * `getApplicableControls` no longer returns (`SCOPE_LOSS`). Only PENDING rows and current APPROVED ones are touched: an expired
 * approval already reads Expired and is history. The original decision fields are never written, and no Control Assessment, scoring,
 * Risk, staged gate, ATO or Change Review is.
 *
 * `controlIds` narrows the check to the Controls a catalogue change may have moved. Returns how many rows it ended. Cheap when a
 * System has no open Waiver Approval: one indexed read, no lock.
 *
 * It takes the System lock, so call it in a READ COMMITTED transaction (the default), after the caller's own writes. In a
 * REPEATABLE READ one the re-read sees the caller's snapshot, plus the caller's own writes.
 */
export async function endWaiverApprovalsOutOfScope(tx: Prisma.TransactionClient, systemIds: string[], now: Date, options: { controlIds?: string[] } = {}): Promise<number> {
  const ids = [...new Set(systemIds)];
  if (ids.length === 0) return 0;
  const open = await tx.waiverApproval.findMany({
    where: { systemId: { in: ids }, status: { in: ["PENDING", "APPROVED"] }, ...(options.controlIds && { controlId: { in: options.controlIds } }) },
    select: { systemId: true },
    distinct: ["systemId"],
  });
  // Sorted, so two transactions locking several Systems never wait on each other in opposite orders.
  const withOpenRows = open.map((row) => row.systemId).sort();
  let ended = 0;
  for (const systemId of withOpenRows) {
    await lockSystem(tx, systemId);
    const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationClosedAt: true } });
    if (!system) continue;
    // Re-read under the lock: a decision made while this transaction waited is in.
    const rows = await tx.waiverApproval.findMany({
      where: { systemId, status: { in: ["PENDING", "APPROVED"] }, ...(options.controlIds && { controlId: { in: options.controlIds } }) },
      select: { id: true, controlId: true, status: true, expiresOn: true },
    });
    const live = rows.filter((row) => row.status === "PENDING" || waiverIsCurrent(row, now));
    if (live.length === 0) continue;
    let endCause: WaiverApprovalEndCause = "SYSTEM_CLOSED";
    let toEnd = live;
    if (!system.evaluationClosedAt) {
      endCause = "SCOPE_LOSS";
      const applicable = await getApplicableControls(await readClassification(tx, systemId), { controlIds: [...new Set(live.map((row) => row.controlId))] }, tx);
      const applying = new Set(applicable.map((control) => control.id));
      toEnd = live.filter((row) => !applying.has(row.controlId));
    }
    for (const row of toEnd) {
      // Conditional on the status read above: a row someone else ended or decided in between is left alone.
      const claimed = await tx.waiverApproval.updateMany({
        where: { id: row.id, status: row.status },
        data: { status: "ENDED", endedAt: now, endedById: null, endCause, endReason: WAIVER_END_CAUSE_LABEL[endCause] },
      });
      ended += claimed.count;
    }
  }
  return ended;
}

/** Every System with a pending request or an approval that isn't ended, for a change that can move applicability anywhere (the base Framework flag). */
export async function systemsWithOpenWaiverApprovals(tx: Prisma.TransactionClient): Promise<string[]> {
  const rows = await tx.waiverApproval.findMany({ where: { status: { in: ["PENDING", "APPROVED"] } }, select: { systemId: true }, distinct: ["systemId"] });
  return rows.map((row) => row.systemId);
}
