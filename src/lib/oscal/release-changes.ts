/**
 * The data behind the "Changes" page of an OSCAL Release (#467): the two stored releases' bytes and the System's status history
 * between them, read in one RepeatableRead transaction, then handed to the pure `compareReleases`. Nothing here reads the live
 * System.
 */
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { compareReleases, parseRelease, type Comparison } from "@/lib/oscal/release-compare";

export type ReleaseChanges = {
  /** Every release of the System, newest first, for the picker. */
  releases: { number: number; createdAt: Date }[];
  /** The two releases compared, older first; null when there is nothing to compare against. */
  pair: { from: { number: number; createdAt: Date; trigger: string }; to: { number: number; createdAt: Date; trigger: string } } | null;
  comparison: Comparison | null;
};

/**
 * Release `number` of the System against `against`, or against the release just before it when `against` is null. `null` when
 * `number`, or a given `against`, is not a release of the System. The two are ordered by number (older first), so the same pair
 * gives the same answer from either side.
 */
export async function loadReleaseChanges(systemId: string, number: number, against: number | null): Promise<ReleaseChanges | null> {
  return prisma.$transaction(async (tx) => {
    const releases = await tx.oscalRelease.findMany({ where: { systemId }, select: { number: true, createdAt: true, trigger: true }, orderBy: { number: "desc" } });
    const current = releases.find((r) => r.number === number);
    if (!current) return null;
    const other = against === null ? releases.find((r) => r.number < number) : releases.find((r) => r.number === against);
    if (against !== null && !other) return null;
    const list = releases.map(({ number: n, createdAt }) => ({ number: n, createdAt }));
    if (!other) return { releases: list, pair: null, comparison: null };
    const [from, to] = other.number <= current.number ? [other, current] : [current, other];
    const rows = await tx.oscalRelease.findMany({ where: { systemId, number: { in: [from.number, to.number] } }, select: { number: true, createdAt: true, data: true } });
    const parsed = (n: number) => {
      const row = rows.find((r) => r.number === n);
      if (!row) throw new Error("release vanished");
      return parseRelease({ number: row.number, createdAt: row.createdAt, zip: new Uint8Array(row.data) });
    };
    const history = await tx.statusChange.findMany({
      where: { systemId, changedAt: { gt: from.createdAt, lte: to.createdAt } },
      select: { id: true, subjectType: true, subjectId: true, controlId: true, fromStatus: true, toStatus: true, changedAt: true, actor: { select: { name: true } } },
      orderBy: [{ changedAt: "asc" }, { id: "asc" }],
    });
    const comparison = compareReleases(systemId, parsed(from.number), parsed(to.number), history.map(({ actor, ...h }) => ({ ...h, actorName: actor?.name ?? null })));
    return { releases: list, pair: { from, to }, comparison };
  }, READ_SNAPSHOT);
}
