import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { appendHistory, currentOf, lockPolicy, Refusal, run, scheduleOf, type Actor, type PolicyResult } from "@/lib/organization-policies";
import { canCompletePolicyReview, canManagePolicies, dayOf, versionLabel, type ReviewCompleteInput } from "@/lib/organization-policy-rules";

/**
 * Organization Policies (#613, slice 4 of #552): the owner's review. A completed review is a stored row
 * (`OrganizationPolicyReview`); the next review date is derived on every read from it (`reviewSchedule` in the rules), so a cadence
 * change, a deactivated owner and a new version need no rewrite and no job.
 *
 * - The owner completes it, or, while the owner is deactivated, a Compliance Manager or an Admin. Anyone else gets 403 (404 for a
 *   manager on a missing policy), with nothing written.
 * - It can be completed only while the item is open: from 30 days before the next review date, and after it (Overdue). Before that
 *   and after a REVISE review of the same current version it is refused with 409. That is also what makes two concurrent
 *   completions yield one: the policy row is locked `FOR UPDATE`, and the first one moves the schedule on, so the second finds
 *   nothing due.
 * - NO_CHANGE keeps the current version; the next review date becomes the completion day plus the cadence.
 * - REVISE starts a new draft from the current version (its link, summary and retained copy) and records the review as done; the
 *   date moves on only when that version is approved (its publication day becomes the base). Refused with 409 when a draft or a
 *   version waiting for approval already exists, so there is never a second open version.
 *
 * The review row, the history row (and, for REVISE, the draft and its history rows) commit in one transaction on `tx`. Never a
 * Change Event: nothing here touches a System, Control status or score.
 */

export const REVIEW_FORBIDDEN = "Only the policy's owner can complete its review; a Compliance Manager or an Admin can when the owner is deactivated";

/** A cheap check before a review body is read: the refusal (403, or 404 for a manager on a missing policy) or null. The write checks again on the locked row. */
export async function reviewAccessRefusal(actor: Actor, policyId: string): Promise<{ status: number; error: string } | null> {
  const policy = await prisma.organizationPolicy.findUnique({ where: { id: policyId }, select: { ownerId: true, owner: { select: { deactivatedAt: true } } } });
  if (!policy) return canManagePolicies(actor) ? { status: 404, error: "Policy not found" } : { status: 403, error: REVIEW_FORBIDDEN };
  return canCompletePolicyReview(actor, { ownerId: policy.ownerId, ownerDeactivated: policy.owner.deactivatedAt !== null }) ? null : { status: 403, error: REVIEW_FORBIDDEN };
}

export async function completeReview(
  actor: Actor,
  policyId: string,
  input: ReviewCompleteInput,
  now = new Date(),
): Promise<PolicyResult<{ reviewId: string; outcome: "NO_CHANGE" | "REVISE"; nextReviewOn: string | null; draftId: string | null }>> {
  const result = await run(() =>
    // Copying the retained copy can be a few MB over a remote connection: more than Prisma's default 5 s.
    prisma.$transaction(
      async (tx) => {
        await lockPolicy(tx, policyId);
        const policy = await tx.organizationPolicy.findUnique({
          where: { id: policyId },
          include: {
            owner: { select: { deactivatedAt: true } },
            versions: { select: { id: true, state: true, revision: true, publishedOn: true, versionMajor: true, versionMinor: true } },
            reviews: { select: { versionId: true, outcome: true, completedAt: true } },
          },
        });
        if (!policy) throw new Refusal(canManagePolicies(actor) ? 404 : 403, canManagePolicies(actor) ? "Policy not found" : REVIEW_FORBIDDEN);
        if (!canCompletePolicyReview(actor, { ownerId: policy.ownerId, ownerDeactivated: policy.owner.deactivatedAt !== null })) throw new Refusal(403, REVIEW_FORBIDDEN);
        // The actor must still be active: the lock makes this the state the write sees.
        const self = await tx.user.findUnique({ where: { id: actor.id }, select: { deactivatedAt: true } });
        if (!self || self.deactivatedAt) throw new Refusal(403, REVIEW_FORBIDDEN);

        const current = currentOf(policy.versions, now);
        if (!current) throw new Refusal(409, "This policy has no version in force to review");
        const schedule = scheduleOf(policy, now);
        if (schedule.state === "IN_REVISION") throw new Refusal(409, "This version has already been reviewed: a new version is being prepared");
        if (schedule.state !== "DUE" && schedule.state !== "OVERDUE") throw new Refusal(409, `The review is not open yet: it opens ${dayOf(schedule.opensOn!)}`);
        const label = versionLabel(current.versionMajor!, current.versionMinor!);
        const standIn = policy.ownerId !== actor.id ? " (the owner is deactivated)" : "";

        let draftId: string | null = null;
        if (input.outcome === "REVISE") {
          if (policy.versions.some((v) => v.state === "DRAFT" || v.state === "SUBMITTED")) throw new Refusal(409, "This policy already has a draft or a version waiting for approval: finish that one first");
          const source = await tx.organizationPolicyVersion.findUniqueOrThrow({ where: { id: current.id }, include: { file: true } });
          const draft = await tx.organizationPolicyVersion.create({ data: { policyId, state: "DRAFT", documentUrl: source.documentUrl, summary: source.summary, authorId: actor.id } });
          draftId = draft.id;
        }

        const review = await tx.organizationPolicyReview.create({ data: { policyId, versionId: current.id, outcome: input.outcome, completedById: actor.id, completedAt: now, note: input.note ?? null } });
        const noteText = input.note ? `; note: ${input.note}` : "";
        if (input.outcome === "NO_CHANGE") {
          const nextOn = scheduleOf({ ...policy, reviews: [...policy.reviews, { versionId: current.id, outcome: "NO_CHANGE", completedAt: now }] }, now).nextOn;
          await appendHistory(tx, policyId, "REVIEW_COMPLETED", `Reviewed version ${label}${standIn}: no change; next review ${dayOf(nextOn!)}${noteText}`, actor.id, current.id);
          return { reviewId: review.id, nextReviewOn: dayOf(nextOn!), draftId };
        }

        await appendHistory(tx, policyId, "REVIEW_COMPLETED", `Reviewed version ${label}${standIn}: revise, a new draft was started; the next review date moves on when the new version is approved${noteText}`, actor.id, current.id);
        const source = await tx.organizationPolicyVersion.findUniqueOrThrow({ where: { id: current.id }, include: { file: true } });
        await appendHistory(tx, policyId, "DRAFT_CREATED", `Started a draft version from version ${label} after its review, linked to ${source.documentUrl}${source.summary ? `; summary: ${source.summary}` : ""}`, actor.id, draftId!);
        if (source.file) {
          // The draft starts with the same retained copy (the same bytes, so the same SHA-256); the author replaces it with the revised text before submitting.
          await tx.organizationPolicyVersionFile.create({
            data: {
              versionId: draftId!,
              fileName: source.file.fileName,
              contentType: source.file.contentType,
              size: source.file.size,
              data: source.file.data,
              sha256: createHash("sha256").update(source.file.data).digest("hex"),
              uploadedAt: now,
              uploadedById: actor.id,
            },
          });
          await appendHistory(tx, policyId, "DRAFT_COPY_ATTACHED", `Attached the retained copy of version ${label} to the draft: ${source.file.fileName}`, actor.id, draftId!);
        }
        return { reviewId: review.id, nextReviewOn: null, draftId };
      },
      { timeout: 20_000 },
    ),
  );
  return result.ok ? { ok: true, ...result.value, outcome: input.outcome } : result;
}
