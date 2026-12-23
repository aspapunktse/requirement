import type { Prisma } from "@prisma/client";

/**
 * Closure by publication (#631): every open change that APPLIES and links the Framework being published closes, with a history row
 * naming the publisher. Call it in the publish transaction, after the guarded DRAFT to PUBLISHED update (which holds the Framework's
 * row lock, so no link can be added meanwhile). The update is conditional on the change still being open and linked, so a concurrent
 * unlink or an earlier close leaves it alone. A closed change keeps the status APPLIES.
 */
export async function closeRegulatoryChangesOnPublication(tx: Prisma.TransactionClient, frameworkId: string, actorId: string, now = new Date()): Promise<void> {
  const closed = await tx.regulatoryChange.updateManyAndReturn({
    where: { answeringFrameworkId: frameworkId, status: "APPLIES", closedAt: null },
    data: { closedAt: now },
    select: { id: true },
  });
  if (closed.length === 0) return;
  await tx.regulatoryChangeHistory.createMany({
    data: closed.map(({ id }) => ({ changeId: id, kind: "CLOSED" as const, detail: "Closed: the revised version was published", actorId })),
  });
}
