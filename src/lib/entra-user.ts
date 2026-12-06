import { Prisma, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Which User an Entra sign-in is (#494), decided in one transaction. Matching is on the Entra identity (`tid` + `oid`) only:
 *  1. a User with that identity is that User (name, and email unless another User holds it, are refreshed);
 *  2. otherwise a User with the same email (case-insensitive) and NO Entra identity yet is linked, once;
 *  3. otherwise a new User is created just in time as a VIEWER.
 * An email held by a User linked to a different identity is refused, never merged, and a deactivated User (#365) is refused.
 * No Change Event is written: there is no User event type for it, and the actor would be the User themselves.
 */

export type EntraIdentity = { tenantId: string; objectId: string; email: string; name: string };

export type UserResolution =
  | { ok: true; user: User; how: "matched" | "linked" | "created" }
  | { ok: false; reason: "deactivated" | "email-clash"; userId: string };

type Tx = Prisma.TransactionClient;

/** A User already linked to this identity: refuse if deactivated, else refresh name and (unless another User holds it) email. */
async function resolveMatched(tx: Tx, identity: EntraIdentity, byIdentity: User): Promise<UserResolution> {
  const { email, name } = identity;
  if (byIdentity.deactivatedAt) return { ok: false, reason: "deactivated", userId: byIdentity.id };
  const holder = await tx.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, id: { not: byIdentity.id } },
    select: { id: true },
  });
  const emailChanged = !holder && byIdentity.email.toLowerCase() !== email;
  if (name === byIdentity.name && !emailChanged) return { ok: true, user: byIdentity, how: "matched" };
  // The same User id throughout: history stays attached when the Entra account's email or name changes.
  const user = await tx.user.update({
    where: { id: byIdentity.id },
    data: { name, ...(emailChanged ? { email } : {}) },
  });
  return { ok: true, user, how: "matched" };
}

/** Exported for the race regression test only. */
export async function resolveInTransaction(tx: Tx, identity: EntraIdentity): Promise<UserResolution> {
  const { tenantId, objectId, email, name } = identity;

  const byIdentity = await tx.user.findUnique({
    where: { entraTenantId_entraObjectId: { entraTenantId: tenantId, entraObjectId: objectId } },
  });
  if (byIdentity) return resolveMatched(tx, identity, byIdentity);

  const byEmail = await tx.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  if (byEmail) {
    // Linked to this very identity: a concurrent first sign-in of the same account committed between the identity lookup above and
    // this one (READ COMMITTED: each statement has its own snapshot). It is the identity match, not a clash.
    if (byEmail.entraTenantId === tenantId && byEmail.entraObjectId === objectId) return resolveMatched(tx, identity, byEmail);
    // Linked to a different Entra account: refused, never merged.
    if (byEmail.entraObjectId !== null || byEmail.entraTenantId !== null) {
      return { ok: false, reason: "email-clash", userId: byEmail.id };
    }
    if (byEmail.deactivatedAt) return { ok: false, reason: "deactivated", userId: byEmail.id };
    // A conditional update: two Entra accounts with this email signing in at once can both have read "no identity yet", and an
    // update by id alone would let the second overwrite the first. Only one update matches; the other re-reads below.
    const claimed = await tx.user.updateMany({
      where: { id: byEmail.id, entraTenantId: null, entraObjectId: null, deactivatedAt: null },
      data: { entraTenantId: tenantId, entraObjectId: objectId },
    });
    const current = await tx.user.findUniqueOrThrow({ where: { id: byEmail.id } });
    if (claimed.count === 1) return { ok: true, user: current, how: "linked" };
    if (current.deactivatedAt) return { ok: false, reason: "deactivated", userId: current.id };
    if (current.entraTenantId === tenantId && current.entraObjectId === objectId) return { ok: true, user: current, how: "matched" };
    return { ok: false, reason: "email-clash", userId: current.id };
  }

  const user = await tx.user.create({
    data: { email, name, role: "VIEWER", entraTenantId: tenantId, entraObjectId: objectId },
  });
  return { ok: true, user, how: "created" };
}

/** Resolves the User, retrying once when a concurrent first sign-in won the unique constraint (the retry re-reads). */
export async function resolveEntraUser(identity: EntraIdentity): Promise<UserResolution> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction((tx) => resolveInTransaction(tx, identity));
    } catch (error) {
      const raced = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!raced || attempt >= 2) throw error;
    }
  }
}
