/**
 * Boundary releases (#470, ADR 0018): a Compliance Boundary's OSCAL package as of one moment, stored and never changed, like a
 * System's OSCAL Release (`releases.ts`). `createBoundaryRelease` is the one way to make one; there is no update or delete, and
 * no automatic trigger in v1 (product owner, #470).
 *
 * Atomicity: the System releases and the Boundary release are made in ONE RepeatableRead transaction. Making a Boundary release
 * first cuts a new OSCAL Release of every counted System (the existing `createOscalRelease`, joined to this transaction), reads the
 * Statement of Applicability in the same snapshot, then builds and stores the zip. If anything fails, nothing is stored: no System
 * is left with a release made "for" a Boundary release that does not exist, and no two Systems are cut at different moments.
 * A concurrent System release of one of the Systems, or a second Boundary release, makes this attempt fail on a unique index; it
 * retries a few times, then throws. Lock order: the Boundary, then each System in id order (the fan-out's order).
 */
import { Prisma, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logChangeEvent } from "@/lib/change-events";
import { readOrganizationName } from "@/lib/app-settings";
import { countedMembersWhere, canManageBoundaryMembers } from "@/lib/compliance-boundary";
import { BOUNDARY_FAN_OUT_TRANSACTION, lockBoundary } from "@/lib/compliance-boundary-scope";
import { readBoundaryStatement } from "@/lib/boundary-statement";
import { boundaryStatementCsv, exportHeader } from "@/lib/boundary-statement-export";
import { createOscalRelease, sha256Hex } from "@/lib/oscal/releases";
import { buildBoundaryPackage, statementHtml, type BoundaryReleaseManifest } from "@/lib/oscal/boundary-package";

/** What lists and pages show of a Boundary release (never its bytes). */
export type BoundaryReleaseSummary = {
  id: string;
  boundaryId: string;
  number: number;
  createdAt: Date;
  createdBy: { id: string; name: string } | null;
  sha256: string;
  /** How many counted Systems it holds. */
  systemCount: number;
};

export type CreateBoundaryReleaseResult =
  | { kind: "ok"; release: BoundaryReleaseSummary }
  | { kind: "not-found" }
  | { kind: "forbidden" }
  | { kind: "retired" }
  | { kind: "no-systems" }
  /** A counted System closed between the read of the members and its release (it can no longer be released). Nothing was stored. */
  | { kind: "changed" };

const SELECT_SUMMARY = {
  id: true,
  boundaryId: true,
  number: true,
  createdAt: true,
  sha256: true,
  manifest: true,
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.BoundaryReleaseSelect;

const summaryOf = ({ manifest, ...row }: Prisma.BoundaryReleaseGetPayload<{ select: typeof SELECT_SUMMARY }>): BoundaryReleaseSummary => ({
  ...row,
  systemCount: (manifest as BoundaryReleaseManifest).systems.length,
});

/** Thrown inside the transaction to roll it back with a result for the caller. */
class Abort extends Error {
  constructor(readonly result: CreateBoundaryReleaseResult) {
    super("Boundary release aborted");
  }
}

async function createIn(tx: Prisma.TransactionClient, boundaryId: string, actorId: string): Promise<CreateBoundaryReleaseResult> {
  await lockBoundary(tx, boundaryId); // first, before any System lock
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { id: true, name: true, role: true } });
  if (!actor) throw new Error("createBoundaryRelease: unknown actor");
  const boundary = await tx.complianceBoundary.findUnique({ where: { id: boundaryId }, select: { id: true, name: true, boundaryOwnerId: true, retiredAt: true } });
  if (!boundary) return { kind: "not-found" };
  if (!canManageBoundaryMembers(actor, boundary)) return { kind: "forbidden" };
  if (boundary.retiredAt) return { kind: "retired" };

  const counted = await tx.system.findMany({ where: countedMembersWhere(boundaryId), select: { id: true, name: true }, orderBy: { id: "asc" } });
  if (counted.length === 0) return { kind: "no-systems" };

  // A new release of every counted System, in id order (the lock order). They share this transaction and so one snapshot.
  const systems = [];
  for (const system of counted) {
    const made = await createOscalRelease({ systemId: system.id, actorId: actor.id, trigger: "BOUNDARY_RELEASE" }, tx);
    if (made.kind !== "ok") throw new Abort({ kind: "changed" });
    const stored = await tx.oscalRelease.findUniqueOrThrow({ where: { id: made.release.id }, select: { data: true } });
    systems.push({ systemId: system.id, name: system.name, number: made.release.number, sha256: made.release.sha256, zip: new Uint8Array(stored.data) });
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  systems.sort(byName);

  // The Statement as the Boundary stands, named in full whoever makes the release: the release is read by every role that reads the Boundary.
  const statement = await readBoundaryStatement(boundaryId, { id: actor.id, role: "ADMIN" satisfies UserRole }, tx);
  if (!statement) return { kind: "not-found" };
  const organizationName = await readOrganizationName(tx);
  const now = new Date();
  const header = exportHeader(statement, statement.sections, true, now);

  const earlier = await tx.boundaryRelease.findFirst({ where: { boundaryId }, orderBy: { number: "desc" }, select: { number: true } });
  const number = (earlier?.number ?? 0) + 1;
  const pkg = buildBoundaryPackage({
    boundaryName: boundary.name,
    number,
    now,
    systems,
    statementCsv: boundaryStatementCsv(statement, statement.sections, true, now),
    statementHtml: statementHtml(header, statement.sections, organizationName, actor.name),
  });
  const created = await tx.boundaryRelease.create({
    data: { boundaryId, number, createdAt: now, createdById: actor.id, data: new Uint8Array(pkg.zip), sha256: sha256Hex(pkg.zip), manifest: pkg.manifest },
    select: SELECT_SUMMARY,
  });
  await logChangeEvent(null, "BOUNDARY_RELEASE_MADE", `Boundary release ${number} made for Compliance Boundary "${boundary.name}" (${systems.length} System release(s) cut)`, actor.id, tx);
  return { kind: "ok", release: summaryOf(created) };
}

/**
 * Makes the Boundary's next release by hand (#470): only the Boundary's Boundary Owner, a Compliance Manager or an Admin
 * (`forbidden` for anyone else, checked on the locked Boundary before any write), not for a retired Boundary, and not when no
 * System is counted. Cuts a new OSCAL Release of every counted System first, in the same transaction.
 */
export async function createBoundaryRelease(boundaryId: string, actorId: string): Promise<CreateBoundaryReleaseResult> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction((tx) => createIn(tx, boundaryId, actorId), { isolationLevel: "RepeatableRead", ...BOUNDARY_FAN_OUT_TRANSACTION });
    } catch (error) {
      if (error instanceof Abort) return error.result;
      const raced = error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034");
      if (!raced || attempt >= 5) throw error;
    }
  }
}

/** The Boundary's releases, newest first, without their bytes. */
export async function listBoundaryReleases(boundaryId: string, db: Pick<Prisma.TransactionClient, "boundaryRelease"> = prisma): Promise<BoundaryReleaseSummary[]> {
  const rows = await db.boundaryRelease.findMany({ where: { boundaryId }, select: SELECT_SUMMARY, orderBy: { number: "desc" } });
  return rows.map(summaryOf);
}
