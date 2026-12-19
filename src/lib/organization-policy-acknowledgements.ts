import { Prisma } from "@prisma/client";
import { ACTIVE_USER } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { lockPolicy, Refusal, run, DRAFT_FORBIDDEN, type Actor, type Db, type PolicyResult } from "@/lib/organization-policies";
import {
  acknowledgementChain,
  canEditPolicyDraft,
  canManagePolicies,
  coveringAcknowledgement,
  isPolicyReader,
  versionLabel,
} from "@/lib/organization-policy-rules";

/**
 * Organization Policies (#612, slice 3 of #552): acknowledging the exact version of a policy. Only the acknowledgement is stored
 * (`OrganizationPolicyAcknowledgement`: User, version, time; one per User per version, enforced by a unique index). Whether a User has
 * something to acknowledge is derived on every read, so a major revision, a minor one, a new reader, a role change, a deactivation and
 * a reactivation all need no stored item and no job:
 *
 * - A User is a reader when the policy's audience is every User or includes their role (`isPolicyReader`, the one rule shared with
 *   reading) and they are active.
 * - The current version is the latest approved one whose publication day has come. A User has an open item when they are a reader, a
 *   version is current and none of the versions in `acknowledgementChain` (the current one back to the latest MAJOR one, the first
 *   approved version counting as major) was acknowledged by them. So a MAJOR version opens an item for every reader, a MINOR one
 *   leaves those who acknowledged an earlier covered version alone and keeps the others' item open, now on the current version.
 * - Past acknowledgements are never updated or deleted, whatever happens to the User's role or state.
 *
 * Writes lock the policy row `FOR UPDATE` like every other policy write, so an acknowledgement and an approval run one after the
 * other. No history row (one per User would flood the policy's history; the acknowledgement table is the record) and never a Change
 * Event: nothing here touches a System, Control status or score.
 */

export type MyAcknowledgement = {
  versionId: string;
  label: string;
  revision: "MAJOR" | "MINOR" | null;
  /** True when the User must still acknowledge the current version. */
  open: boolean;
  /** The acknowledgement that covers the current version for this User (of it, or of an earlier version a minor revision carries over). */
  covered: { label: string; acknowledgedAt: string } | null;
};
export type AcknowledgedReader = { userId: string; name: string; acknowledgedAt: string; versionLabel: string };
export type OutstandingReader = { userId: string; name: string };
/** The owner's view of the current version: the active readers who are covered and those who are not. */
export type OwnerAcknowledgements = { versionId: string; label: string; acknowledged: AcknowledgedReader[]; outstanding: OutstandingReader[] };
export type PolicyAcknowledgements = { mine: MyAcknowledgement | null; owner: OwnerAcknowledgements | null };

const collator = new Intl.Collator("en", { numeric: true });
const byName = (a: { name: string; userId: string }, b: { name: string; userId: string }) => collator.compare(a.name, b.name) || (a.userId < b.userId ? -1 : 1);

const POLICY_SELECT = {
  id: true,
  ownerId: true,
  audience: true,
  audienceRoles: true,
  versions: { select: { id: true, state: true, revision: true, versionMajor: true, versionMinor: true, publishedOn: true } },
} satisfies Prisma.OrganizationPolicySelect;

export const ACKNOWLEDGEMENTS_FORBIDDEN = DRAFT_FORBIDDEN.replace("edit its draft", "see who has acknowledged it");

/** A cheap check before the owner view is read: the refusal (403, or 404 for a manager on a missing policy) or null. */
export async function acknowledgementsAccessRefusal(actor: Actor, policyId: string): Promise<{ status: number; error: string } | null> {
  const policy = await prisma.organizationPolicy.findUnique({ where: { id: policyId }, select: { ownerId: true } });
  if (!policy) return canManagePolicies(actor) ? { status: 404, error: "Policy not found" } : { status: 403, error: ACKNOWLEDGEMENTS_FORBIDDEN };
  return canEditPolicyDraft(actor, policy) ? null : { status: 403, error: ACKNOWLEDGEMENTS_FORBIDDEN };
}

/**
 * What the acting User must do about the policy's current version (`mine`: null when they aren't a reader or none is current) and,
 * for the owner, Compliance Managers and Admins only, who is covered and who is not (`owner`). Null when the policy doesn't exist or
 * the User may not see the owner view and isn't a reader (the page decides what to show then).
 */
export async function loadPolicyAcknowledgements(user: Actor, policyId: string, now = new Date()): Promise<PolicyAcknowledgements | null> {
  return prisma.$transaction((tx) => readPolicyAcknowledgements(tx, user, policyId, now), READ_SNAPSHOT);
}

/** The body of `loadPolicyAcknowledgements`, for the policy page, which reads it in the same snapshot as the policy it shows. */
export async function readPolicyAcknowledgements(tx: Db, user: Actor, policyId: string, now: Date): Promise<PolicyAcknowledgements | null> {
  const policy = await tx.organizationPolicy.findUnique({ where: { id: policyId }, select: POLICY_SELECT });
  if (!policy) return null;
  const chain = acknowledgementChain(policy.versions, now);
  if (chain.length === 0) return { mine: null, owner: null };
  const current = chain[0];
  const labelOf = (id: string) => {
    const v = chain.find((c) => c.id === id)!;
    return versionLabel(v.versionMajor!, v.versionMinor!);
  };

  let mine: MyAcknowledgement | null = null;
  const self = await tx.user.findUnique({ where: { id: user.id }, select: { deactivatedAt: true, role: true } });
  if (self && !self.deactivatedAt && isPolicyReader(self, policy)) {
    const own = await tx.organizationPolicyAcknowledgement.findMany({ where: { userId: user.id, versionId: { in: chain.map((v) => v.id) } } });
    const covering = coveringAcknowledgement(chain, own);
    mine = {
      versionId: current.id,
      label: labelOf(current.id),
      revision: current.revision,
      open: covering === null,
      covered: covering ? { label: labelOf(covering.versionId), acknowledgedAt: covering.acknowledgedAt.toISOString() } : null,
    };
  }

  let owner: OwnerAcknowledgements | null = null;
  if (canEditPolicyDraft(user, policy)) {
    const readers = await tx.user.findMany({
      where: { ...ACTIVE_USER, ...(policy.audience === "ROLES" ? { role: { in: policy.audienceRoles } } : {}) },
      select: { id: true, name: true },
    });
    const acks = await tx.organizationPolicyAcknowledgement.findMany({ where: { versionId: { in: chain.map((v) => v.id) }, userId: { in: readers.map((r) => r.id) } } });
    const acknowledged: AcknowledgedReader[] = [];
    const outstanding: OutstandingReader[] = [];
    for (const reader of readers) {
      const covering = coveringAcknowledgement(chain, acks.filter((ack) => ack.userId === reader.id));
      if (covering) acknowledged.push({ userId: reader.id, name: reader.name, acknowledgedAt: covering.acknowledgedAt.toISOString(), versionLabel: labelOf(covering.versionId) });
      else outstanding.push({ userId: reader.id, name: reader.name });
    }
    owner = { versionId: current.id, label: labelOf(current.id), acknowledged: acknowledged.sort(byName), outstanding: outstanding.sort(byName) };
  }
  return { mine, owner };
}

/**
 * The acting User acknowledges the version they were shown. Refused, with nothing written: 404 (no such policy, or the version isn't
 * one of its versions), 403 (not a reader, or deactivated), 409 (the version is not the current one, or this User is already
 * covered: a repeat is refused rather than treated as a second success, and a User whose earlier acknowledgement still covers a minor
 * revision has nothing to acknowledge). The reader and the current version are checked on the locked policy, so an approval that
 * lands first makes the acknowledgement of the replaced version a 409.
 */
export async function acknowledgeVersion(actor: Actor, policyId: string, versionId: string, now = new Date()): Promise<PolicyResult<{ acknowledgedAt: string; label: string }>> {
  const result = await run(() =>
    prisma.$transaction(async (tx: Db) => {
      await lockPolicy(tx, policyId);
      const policy = await tx.organizationPolicy.findUnique({ where: { id: policyId }, select: POLICY_SELECT });
      if (!policy) throw new Refusal(404, "Policy not found");
      const self = await tx.user.findUnique({ where: { id: actor.id }, select: { role: true, deactivatedAt: true } });
      const chain = acknowledgementChain(policy.versions, now);
      if (!self || self.deactivatedAt || chain.length === 0 || !isPolicyReader(self, policy)) throw new Refusal(403, "Only a reader of this policy can acknowledge it");
      const version = policy.versions.find((v) => v.id === versionId);
      if (!version) throw new Refusal(404, "Version not found");
      if (chain[0].id !== versionId) throw new Refusal(409, "This version is no longer the current one: open the policy again to acknowledge the current version");
      const own = await tx.organizationPolicyAcknowledgement.findMany({ where: { userId: actor.id, versionId: { in: chain.map((v) => v.id) } } });
      const covering = coveringAcknowledgement(chain, own);
      if (covering) {
        const same = covering.versionId === versionId;
        throw new Refusal(409, same ? "You have already acknowledged this version" : "Your earlier acknowledgement still covers this minor revision");
      }
      // The lock makes a second row impossible; the unique index is the backstop, and its violation is the same 409.
      const row = await tx.organizationPolicyAcknowledgement.create({ data: { userId: actor.id, versionId, acknowledgedAt: now } }).catch((error) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new Refusal(409, "You have already acknowledged this version");
        throw error;
      });
      return { acknowledgedAt: row.acknowledgedAt.toISOString(), label: versionLabel(version.versionMajor!, version.versionMinor!) };
    }),
  );
  return result.ok ? { ok: true, ...result.value } : result;
}
