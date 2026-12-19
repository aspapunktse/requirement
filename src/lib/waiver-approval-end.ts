import type { Prisma, WaiverApprovalEndCause, WaiverApprovalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { lockSystem } from "@/lib/system-lock";
import { WAIVER_END_CAUSE_LABEL, waiverIsCurrent } from "@/lib/waiver-approval-rules";

/**
 * The lowest layer of the system-caused end of Waiver Approvals (#605): it ends rows and ends every open row of a closed System. It
 * imports nothing from the applicability or review modules, so a gate decision or a Comparison can call it without a dependency cycle;
 * the scope-loss decision, which needs applicability, is in `waiver-approval-scope.ts`.
 */

type OpenRow = { id: string; status: WaiverApprovalStatus };

/** Ends `rows` with `endCause`, no actor. Conditional on the status read, so a row someone else ended or decided meanwhile is left alone. Returns how many ended. */
export async function endWaiverApprovalRows(tx: Prisma.TransactionClient, rows: OpenRow[], endCause: WaiverApprovalEndCause, now: Date): Promise<number> {
  let ended = 0;
  for (const row of rows) {
    const claimed = await tx.waiverApproval.updateMany({
      where: { id: row.id, status: row.status },
      data: { status: "ENDED", endedAt: now, endedById: null, endCause, endReason: WAIVER_END_CAUSE_LABEL[endCause] },
    });
    ended += claimed.count;
  }
  return ended;
}

/** The pending requests and current approvals of a System, read through `tx` (call it under the System's lock). */
export async function liveWaiverApprovals(tx: Prisma.TransactionClient, systemId: string, now: Date, controlIds?: string[]) {
  const rows = await tx.waiverApproval.findMany({
    where: { systemId, status: { in: ["PENDING", "APPROVED"] }, ...(controlIds && { controlId: { in: controlIds } }) },
    select: { id: true, controlId: true, status: true, expiresOn: true },
  });
  return rows.filter((row) => row.status === "PENDING" || waiverIsCurrent(row, now));
}

/**
 * Ends every pending request and current approval of the Systems that are closed, in `tx` (a READ COMMITTED transaction: it takes each
 * System's lock and reads fresh, so a request committed before the lock is seen, and one filed after it finds the System closed and is
 * refused). A System that isn't closed is left alone. Returns how many ended.
 */
export async function endWaiverApprovalsOfClosedSystems(tx: Prisma.TransactionClient, systemIds: string[], now: Date): Promise<number> {
  let ended = 0;
  for (const systemId of [...new Set(systemIds)].sort()) {
    await lockSystem(tx, systemId);
    const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationClosedAt: true } });
    if (!system?.evaluationClosedAt) continue;
    ended += await endWaiverApprovalRows(tx, await liveWaiverApprovals(tx, systemId, now), "SYSTEM_CLOSED", now);
  }
  return ended;
}

/** The same in a transaction of its own, for a close that committed in a REPEATABLE READ transaction whose snapshot can't see a request filed meanwhile. */
export function endWaiverApprovalsAfterClose(systemIds: string[]): Promise<number> {
  return prisma.$transaction((tx) => endWaiverApprovalsOfClosedSystems(tx, systemIds, new Date()), { timeout: 30_000 });
}
