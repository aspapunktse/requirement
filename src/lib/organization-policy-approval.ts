import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { formatFileSize } from "@/lib/system-document-file";
import { utcDay } from "@/lib/utc-day";
import {
  appendHistory,
  currentOf,
  lockEditablePolicy,
  lockPolicy,
  Refusal,
  run,
  type Actor,
  type Db,
  type PolicyResult,
} from "@/lib/organization-policies";
import {
  MAX_PUBLICATION_DAYS_AHEAD,
  canDecidePolicyVersion,
  canEditPolicyDraft,
  canReadPolicy,
  dayOf,
  nextReviewOn,
  nextVersionNumber,
  versionLabel,
  type DecisionInput,
} from "@/lib/organization-policy-rules";

/**
 * Organization Policies (#611, slice 2 of #552): the retained copy, submitting a draft, the Admin's decision and the immutable
 * approved version. Every write locks the policy row `FOR UPDATE` first (so two decisions, or a decision and an edit, run one after
 * the other) and writes its OrganizationPolicyHistory row in the same transaction on `tx`. Never a Change Event. A version that is
 * SUBMITTED or APPROVED is read-only: each write below refuses with 409 unless the version is a DRAFT, and the decision claims a
 * SUBMITTED version with a conditional `updateMany`, so exactly one of two concurrent decisions lands.
 */

const DAY_MS = 86_400_000;

const frozen = (state: string) =>
  state === "APPROVED" ? "An approved version can't be changed" : "A submitted version can't be changed; an Admin can send it back to draft first";

/** Locks the policy, checks the actor may edit its draft and returns the version, which must belong to this policy (404 otherwise). */
async function lockEditableVersion(tx: Db, actor: Actor, policyId: string, versionId: string) {
  await lockEditablePolicy(tx, actor, policyId);
  const version = await tx.organizationPolicyVersion.findUnique({ where: { id: versionId }, include: { file: { select: { id: true, fileName: true } } } });
  if (!version || version.policyId !== policyId) throw new Refusal(404, "Version not found");
  return version;
}

export type CopyUpload = { fileName: string; contentType: string; data: Buffer<ArrayBuffer> };

/** Attaches or replaces the retained copy of a draft. Only a DRAFT: a submitted or approved version's copy never changes. */
export async function attachCopy(actor: Actor, policyId: string, versionId: string, upload: CopyUpload): Promise<PolicyResult<{ replaced: boolean }>> {
  const result = await run(() =>
    // A 4 MB write over a remote connection can outlast Prisma's default 5 s interactive-transaction timeout.
    prisma.$transaction(
      async (tx) => {
        const version = await lockEditableVersion(tx, actor, policyId, versionId);
        if (version.state !== "DRAFT") throw new Refusal(409, frozen(version.state));
        const stored = {
          fileName: upload.fileName,
          contentType: upload.contentType,
          size: upload.data.length,
          data: upload.data,
          sha256: createHash("sha256").update(upload.data).digest("hex"),
          uploadedAt: new Date(),
          uploadedById: actor.id,
        };
        await tx.organizationPolicyVersionFile.upsert({ where: { versionId }, create: { versionId, ...stored }, update: stored });
        await tx.organizationPolicyVersion.update({ where: { id: versionId }, data: { updatedAt: new Date() } });
        await appendHistory(
          tx,
          policyId,
          "DRAFT_COPY_ATTACHED",
          `${version.file ? "Replaced" : "Attached"} the retained copy of the draft: ${upload.fileName} (${formatFileSize(upload.data.length)}, SHA-256 ${stored.sha256.slice(0, 12)})`,
          actor.id,
          versionId,
        );
        return version.file !== null;
      },
      { timeout: 20_000 },
    ),
  );
  return result.ok ? { ok: true, replaced: result.value } : result;
}

/** Removes the retained copy of a draft (404 when it has none). Only a DRAFT. */
export async function removeCopy(actor: Actor, policyId: string, versionId: string): Promise<PolicyResult<object>> {
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      const version = await lockEditableVersion(tx, actor, policyId, versionId);
      if (version.state !== "DRAFT") throw new Refusal(409, frozen(version.state));
      if (!version.file) throw new Refusal(404, "This draft has no copy");
      await tx.organizationPolicyVersionFile.delete({ where: { versionId } });
      await tx.organizationPolicyVersion.update({ where: { id: versionId }, data: { updatedAt: new Date() } });
      await appendHistory(tx, policyId, "DRAFT_COPY_REMOVED", `Removed the retained copy of the draft: ${version.file.fileName}`, actor.id, versionId);
      return true;
    }),
  );
  return result.ok ? { ok: true } : result;
}

/**
 * Submits a draft for approval. Refused without both the version-specific link and the retained copy. The User who submits is the
 * version's author for the approval rule (the approver must be a different Admin). From here the version is read-only.
 */
export async function submitVersion(actor: Actor, policyId: string, versionId: string, now = new Date()): Promise<PolicyResult<object>> {
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      const version = await lockEditableVersion(tx, actor, policyId, versionId);
      if (version.state !== "DRAFT") throw new Refusal(409, version.state === "SUBMITTED" ? "This version is already waiting for approval" : frozen(version.state));
      if (!version.documentUrl.trim()) throw new Refusal(400, "Add the link to this version of the document before submitting");
      if (!version.file) throw new Refusal(400, "Attach the retained copy of the document before submitting");
      const claimed = await tx.organizationPolicyVersion.updateMany({
        where: { id: versionId, policyId, state: "DRAFT" },
        data: { state: "SUBMITTED", submittedById: actor.id, submittedAt: now, returnReason: null },
      });
      if (claimed.count !== 1) throw new Refusal(409, "This version is no longer a draft");
      await appendHistory(tx, policyId, "VERSION_SUBMITTED", `Submitted the draft for approval: linked to ${version.documentUrl}; copy ${version.file.fileName}`, actor.id, versionId);
      return true;
    }),
  );
  return result.ok ? { ok: true } : result;
}

export const DECISION_FORBIDDEN = "Only an Admin can approve or send back a policy version";
export const AUTHOR_FORBIDDEN = "An Admin can't decide on a version they submitted: another Admin decides";

/**
 * An active Admin who did not submit the version approves it (marking it MAJOR or MINOR, and optionally setting a later
 * publication day) or sends it back to draft with a reason. The policy is locked and the version claimed with a conditional
 * `updateMany`, so of two concurrent decisions exactly one lands and the other gets 409 with nothing changed.
 *
 * The number is `major.minor`, sequential per policy: the first approved version is 1.0 whatever it is marked, a MAJOR one after
 * that starts the next whole number (2.0) and a MINOR one adds to the latest major (1.1). The publication day is the approval day
 * unless the approver sets a later one; it can't be earlier than the approval day or than the previous version's publication day
 * (so numbers and publication order agree), nor more than a year ahead. The next review is the publication day plus the policy's
 * cadence, derived on read.
 */
export async function decideVersion(
  actor: Actor,
  policyId: string,
  versionId: string,
  input: DecisionInput,
  now = new Date(),
): Promise<PolicyResult<{ state: "APPROVED" | "DRAFT"; label: string | null }>> {
  if (actor.role !== "ADMIN") return { ok: false, status: 403, error: DECISION_FORBIDDEN };
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      await lockPolicy(tx, policyId);
      const version = await tx.organizationPolicyVersion.findUnique({ where: { id: versionId }, include: { policy: { select: { cadenceMonths: true } } } });
      if (!version || version.policyId !== policyId) throw new Refusal(404, "Version not found");
      if (!canDecidePolicyVersion(actor, version)) throw new Refusal(403, AUTHOR_FORBIDDEN);
      if (version.state !== "SUBMITTED") throw new Refusal(409, version.state === "APPROVED" ? "This version has already been approved" : "This version is not waiting for a decision");

      if (input.decision === "SEND_BACK") {
        const claimed = await tx.organizationPolicyVersion.updateMany({
          where: { id: versionId, policyId, state: "SUBMITTED" },
          data: { state: "DRAFT", returnReason: input.reason, submittedById: null, submittedAt: null },
        });
        if (claimed.count !== 1) throw new Refusal(409, "This version has already been decided");
        await appendHistory(tx, policyId, "VERSION_SENT_BACK", `Sent the version back to draft: ${input.reason}`, actor.id, versionId);
        return { state: "DRAFT" as const, label: null };
      }

      const today = utcDay(now);
      const publishedOn = input.publishedOn ? new Date(`${input.publishedOn}T00:00:00Z`) : today;
      if (publishedOn.getTime() < today.getTime()) throw new Refusal(400, "The publication date can't be earlier than today");
      if (publishedOn.getTime() > today.getTime() + MAX_PUBLICATION_DAYS_AHEAD * DAY_MS) throw new Refusal(400, `The publication date can be at most ${MAX_PUBLICATION_DAYS_AHEAD} days ahead`);
      const approved = await tx.organizationPolicyVersion.findMany({
        where: { policyId, state: "APPROVED" },
        select: { versionMajor: true, versionMinor: true, publishedOn: true },
      });
      const latestPublished = approved.reduce<Date | null>((latest, v) => (v.publishedOn && (!latest || v.publishedOn > latest) ? v.publishedOn : latest), null);
      if (latestPublished && publishedOn < latestPublished) throw new Refusal(400, `The publication date can't be earlier than the previous version's, ${dayOf(latestPublished)}`);
      const number = nextVersionNumber(
        approved.map((v) => ({ major: v.versionMajor!, minor: v.versionMinor! })),
        input.revision,
      );
      const claimed = await tx.organizationPolicyVersion.updateMany({
        where: { id: versionId, policyId, state: "SUBMITTED" },
        data: {
          state: "APPROVED",
          revision: input.revision,
          versionMajor: number.major,
          versionMinor: number.minor,
          approvedById: actor.id,
          approvedAt: now,
          publishedOn,
          returnReason: null,
        },
      });
      if (claimed.count !== 1) throw new Refusal(409, "This version has already been decided");
      const label = versionLabel(number.major, number.minor);
      await appendHistory(
        tx,
        policyId,
        "VERSION_APPROVED",
        `Approved version ${label} as a ${input.revision === "MAJOR" ? "major" : "minor"} revision; published ${dayOf(publishedOn)}; next review ${dayOf(nextReviewOn(publishedOn, version.policy.cadenceMonths))}`,
        actor.id,
        versionId,
      );
      return { state: "APPROVED" as const, label };
    }),
  );
  return result.ok ? { ok: true, state: result.value.state, label: result.value.label } : result;
}

/** A cheap check before a decision body is read: 403 for anyone who is not an Admin (the write checks again on the locked row). */
export function decisionAccessRefusal(actor: Actor): { status: number; error: string } | null {
  return actor.role === "ADMIN" ? null : { status: 403, error: DECISION_FORBIDDEN };
}

export type VersionFile = { fileName: string; contentType: string; size: number; data: Buffer<ArrayBuffer> };

/**
 * The retained copy of a version, for someone who may read it: the policy's owner, Compliance Managers and Admins read the copy of
 * any version; the policy's readers read the copy of the current version only. Anyone else, a version of another policy and a
 * version without a copy get null (the route answers 404, so a policy the User can't read does not exist for them).
 */
export async function loadVersionFile(actor: Actor, policyId: string, versionId: string, now = new Date()): Promise<VersionFile | null> {
  return prisma.$transaction(async (tx) => {
    const policy = await tx.organizationPolicy.findUnique({
      where: { id: policyId },
      select: { ownerId: true, audience: true, audienceRoles: true, versions: { select: { id: true, state: true, revision: true, publishedOn: true, versionMajor: true, versionMinor: true } } },
    });
    if (!policy || !policy.versions.some((v) => v.id === versionId)) return null;
    const current = currentOf(policy.versions, now);
    const allowed = canEditPolicyDraft(actor, policy) || (current?.id === versionId && canReadPolicy(actor, { ...policy, hasCurrentVersion: true }));
    if (!allowed) return null;
    const file = await tx.organizationPolicyVersionFile.findUnique({ where: { versionId }, select: { fileName: true, contentType: true, size: true, data: true } });
    return file ? { ...file, data: Buffer.from(file.data) } : null;
  }, READ_SNAPSHOT);
}
