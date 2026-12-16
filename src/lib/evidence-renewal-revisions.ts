import type { Prisma } from "@prisma/client";
import { formatDate } from "@/lib/vendor-review-rules";
import type { RenewalOutcome, RenewalRevisionView } from "@/lib/evidence-renewal-rules";

/**
 * Reading the revisions of a renewal request (#578), for the Renewal card and the queue. Reads only: the writes are in
 * `evidence-renewal-review.ts`. Every query uses the client it is given, so a loader keeps its one snapshot.
 */

type Db = Prisma.TransactionClient;

/** What an accepted revision was: Evidence references (it has items), or an owner attestation alone. */
export const outcomeOf = (revision: { items: unknown[] }): RenewalOutcome => (revision.items.length > 0 ? "EVIDENCE" : "ATTESTATION");

/** The revisions of one request, oldest first, with the people's names. */
export async function loadRevisionViews(db: Db, requestId: string): Promise<RenewalRevisionView[]> {
  const revisions = await db.evidenceRenewalRevision.findMany({
    where: { requestId },
    orderBy: { number: "asc" },
    include: { items: { orderBy: { position: "asc" } } },
  });
  const ids = [...new Set(revisions.flatMap((revision) => [revision.submittedById, revision.decidedById].filter((id): id is string => id !== null)))];
  const people = ids.length === 0 ? [] : await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const name = new Map(people.map((person) => [person.id, person.name]));
  return revisions.map((revision) => ({
    id: revision.id,
    number: revision.number,
    submittedById: revision.submittedById,
    submittedBy: name.get(revision.submittedById) ?? "Unknown user",
    submittedAt: revision.submittedAt.toISOString(),
    attestation: revision.attestationChecked && revision.attestationCheckedOn ? { checked: revision.attestationChecked, checkedOn: formatDate(revision.attestationCheckedOn) } : null,
    items: revision.items.map((item) => ({
      id: item.id,
      url: item.url,
      title: item.title,
      collectedAt: formatDate(item.collectedAt),
      expiresAt: item.expiresAt ? formatDate(item.expiresAt) : null,
      required: item.required,
    })),
    decision: revision.decision,
    decidedBy: revision.decidedById ? (name.get(revision.decidedById) ?? "Unknown user") : null,
    decidedAt: revision.decidedAt?.toISOString() ?? null,
    returnReason: revision.returnReason,
    outcome: revision.decision === "ACCEPTED" ? outcomeOf(revision) : null,
  }));
}

/** The latest accepted revision of a setup: when, and whether it was Evidence or an attestation alone. Null: never accepted. */
export async function loadLastAccepted(db: Db, setupId: string): Promise<{ at: string; outcome: RenewalOutcome } | null> {
  const revision = await db.evidenceRenewalRevision.findFirst({
    where: { decision: "ACCEPTED", request: { setupId } },
    orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
    select: { decidedAt: true, _count: { select: { items: true } } },
  });
  if (!revision || !revision.decidedAt) return null;
  return { at: revision.decidedAt.toISOString(), outcome: revision._count.items > 0 ? "EVIDENCE" : "ATTESTATION" };
}
