/**
 * Review and sign-off of a Framework's Control Mappings (#472), the gate in front of the OSCAL Mapping Collection.
 *
 * The Framework Owner signs off the whole collection in one act (product owner, #472): every mapping of the Framework as it is
 * then. A mapping is **reviewed** while the fingerprint stored on it equals the fingerprint of what it says now (the Requirement
 * and Control codes, Coverage, effective relationship and rationale). So anything that changes what a mapping says (Coverage, an
 * override of the relationship, the rationale, a renamed code) makes it unreviewed again at once, and a new mapping starts
 * unreviewed. Only reviewed mappings are exported. Removing a mapping leaves nothing to compare, so the Framework also stores the
 * fingerprint of the whole set at sign-off: when the live set differs, the collection is `changed` since sign-off.
 *
 * Why a fingerprint and not "updated after the sign-off": it also catches a removal, and an edit that puts a value back is not
 * a change.
 */
import { createHash } from "node:crypto";
import type { ControlCoverage, MappingRelationship, Prisma } from "@prisma/client";
import { logChangeEvent } from "@/lib/change-events";
import { frameworkLabel } from "@/lib/framework-label";
import { effectiveRelationship, type SignOffStatus } from "@/lib/mapping-relationship";

export type ReviewableMapping = {
  id: string;
  requirementCode: string;
  controlCode: string;
  coverage: ControlCoverage;
  relationshipOverride: MappingRelationship | null;
  rationale: string | null;
  reviewedDigest: string | null;
};

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** The fingerprint of what one mapping says. The codes, not the ids, so a renamed code needs a fresh review. */
export function mappingDigest(m: Omit<ReviewableMapping, "id" | "reviewedDigest">): string {
  return sha256(["mapping", m.requirementCode, m.controlCode, m.coverage, effectiveRelationship(m), (m.rationale ?? "").trim()].join("\u0000"));
}

/** The fingerprint of a whole set of mappings (order does not matter). */
export function collectionDigest(mappings: Omit<ReviewableMapping, "id" | "reviewedDigest">[]): string {
  return sha256(["collection", ...mappings.map(mappingDigest).sort()].join("\u0000"));
}

/** True while the mapping says what the Framework Owner signed off. */
export const isReviewed = (m: ReviewableMapping): boolean => m.reviewedDigest !== null && m.reviewedDigest === mappingDigest(m);

/** Where the collection stands, from the Framework's sign-off record and its live mappings. */
export function signOffStatus(framework: { mappingsSignedOffAt: Date | null; mappingsSignedOffDigest: string | null }, mappings: ReviewableMapping[]): SignOffStatus {
  if (framework.mappingsSignedOffAt === null || framework.mappingsSignedOffDigest === null) return "none";
  return framework.mappingsSignedOffDigest === collectionDigest(mappings) && mappings.every(isReviewed) ? "current" : "changed";
}

/** The select that loads the fields `ReviewableMapping` needs, with the codes nested. */
export const REVIEWABLE_MAPPING_SELECT = {
  id: true,
  coverage: true,
  relationshipOverride: true,
  rationale: true,
  reviewedDigest: true,
  requirement: { select: { code: true } },
  control: { select: { code: true } },
} satisfies Prisma.ControlMappingSelect;

type LoadedMapping = Prisma.ControlMappingGetPayload<{ select: typeof REVIEWABLE_MAPPING_SELECT }>;

export const toReviewable = (m: LoadedMapping): ReviewableMapping => ({
  id: m.id,
  requirementCode: m.requirement.code,
  controlCode: m.control.code,
  coverage: m.coverage,
  relationshipOverride: m.relationshipOverride,
  rationale: m.rationale,
  reviewedDigest: m.reviewedDigest,
});

/**
 * Signs off the Framework's Mapping Collection: every mapping as it is now becomes reviewed, the Framework records who and when
 * and the fingerprint of the set, and a Change Event says so, all on the transaction client. The caller has already checked that
 * the acting user is the Framework's owner. Returns how many mappings were signed off (0 writes nothing: there is nothing to sign).
 */
export async function signOffMappingCollection(
  tx: Prisma.TransactionClient,
  framework: { id: string; name: string; version: string },
  actorId: string,
  now: Date,
): Promise<number> {
  const rows = (await tx.controlMapping.findMany({ where: { requirement: { frameworkId: framework.id } }, select: REVIEWABLE_MAPPING_SELECT })).map(toReviewable);
  if (rows.length === 0) return 0;
  for (const row of rows) {
    await tx.controlMapping.update({ where: { id: row.id }, data: { reviewedDigest: mappingDigest(row) }, select: { id: true } });
  }
  await tx.framework.update({
    where: { id: framework.id },
    data: { mappingsSignedOffAt: now, mappingsSignedOffById: actorId, mappingsSignedOffDigest: collectionDigest(rows) },
    select: { id: true },
  });
  await logChangeEvent(null, "CONTROL_MAPPING_CHANGED", `Mapping Collection signed off: ${frameworkLabel(framework)} (${rows.length} Control Mapping${rows.length === 1 ? "" : "s"})`, actorId, tx);
  return rows.length;
}
