import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { formatDate, canSeeVendorReviews, DECISION_LABEL, isEscalationRecipient, type Decision, type RevisionSnapshot, canMarkFollowUpDone } from "@/lib/vendor-review-rules";
import { completeVendorReviewCycle, lockVendor, VendorReviewError, writeHistory } from "@/lib/vendor-reviews";
import { lockReview, refuse, scopeDiffers, type SubmissionResult } from "@/lib/vendor-review-submission";
import { FOLLOW_UP_SELECT, readableRiskIds, toFollowUpViews, type FollowUpView } from "@/lib/vendor-review-follow-ups";

/**
 * The decision of a Vendor review, the acknowledgement of an escalation and marking follow-ups done (#570, slice 4 of #549).
 *
 * Every write takes the Vendor's row lock first (through `lockReview` or `lockVendor`), checks the actor and the state under it,
 * and writes its history row in the same transaction; every query uses `tx`. A refusal writes nothing. No write here touches a
 * System: deciding a review changes no System's assessment, onboarding status or any other field, and writes no Change Event.
 */

type Actor = { id: string; role: UserRole };

export type DecisionInput = {
  decision: Decision;
  rationale: string;
  followUps: { title: string; ownerId: string; dueDate: Date; riskId: string | null }[];
  escalateToId: string | null;
};

/**
 * The reviewer finalizes a submitted review: Approved, Approved with follow-up or Escalate, each with a rationale. It decides on the
 * latest revision, whose stored gaps (every gap, whether or not the reviewer can see the System) block a plain Approved with 409.
 * Approved with follow-up needs at least one action with an owner (an active User), a due date and optionally a Risk the reviewer
 * can read; Escalate needs a recipient who is an active Admin or Compliance Manager other than the reviewer. The review becomes
 * Completed and the schedule moves on in the same transaction (`completeVendorReviewCycle`).
 *
 * Refused, nothing written: anyone who can't see the Vendor's reviews or isn't its reviewer (403), a review that is not open or not
 * submitted (409), a gap on a plain Approved (409), a body whose parts don't fit the decision, an owner or recipient who isn't
 * eligible (400), a Risk the reviewer can't read or that doesn't exist (404, so its existence isn't revealed).
 */
export async function decideReview(actor: Actor, vendorId: string, reviewId: string, input: DecisionInput): Promise<SubmissionResult<{ nextDueDate: string }>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockReview(tx, actor, vendorId, reviewId);
      if ("refusal" in locked) return locked.refusal;
      const { review } = locked;
      if (review.reviewerId !== actor.id || actor.role !== "COMPLIANCE_MANAGER") return refuse(403, "Only the reviewer can decide the review");
      if (review.state !== "OPEN") return refuse(409, "The review is not open");
      if (review.submittedAt === null) return refuse(409, "The review has not been submitted");

      const { decision, rationale, followUps, escalateToId } = input;
      if (decision === "APPROVED_WITH_FOLLOW_UP" && followUps.length === 0) return refuse(400, "Approved with follow-up needs at least one follow-up");
      if (decision !== "APPROVED_WITH_FOLLOW_UP" && followUps.length > 0) return refuse(400, "Only Approved with follow-up takes follow-ups");
      if (decision === "ESCALATED" && !escalateToId) return refuse(400, "Choose who the escalation goes to");
      if (decision !== "ESCALATED" && escalateToId) return refuse(400, "Only an escalation names a recipient");

      const latest = await tx.vendorReviewRevision.findFirst({ where: { reviewId }, orderBy: { number: "desc" } });
      if (!latest) return refuse(409, "The review has no submitted revision");
      const snapshot = latest.snapshot as unknown as RevisionSnapshot;
      // The scope can change after submission; the decision rests on the submitted revision, so it must still describe the scope.
      const liveScope = await tx.vendorReviewScope.findMany({ where: { reviewId }, select: { systemId: true } });
      if (scopeDiffers(liveScope.map((row) => ({ id: row.systemId })), snapshot.scope)) {
        return refuse(409, "The scope changed after submission: return the review so the owner can resubmit");
      }
      if (decision === "APPROVED" && snapshot.gaps.length > 0) {
        return refuse(409, "The review has a coverage gap: choose Approved with follow-up or Escalate");
      }

      let recipientName: string | null = null;
      if (escalateToId) {
        const recipient = await tx.user.findUnique({ where: { id: escalateToId }, select: { name: true, role: true, deactivatedAt: true } });
        if (!recipient || !isEscalationRecipient(recipient)) return refuse(400, "An escalation goes to an active Admin or Compliance Manager");
        if (escalateToId === actor.id) return refuse(400, "Escalate to someone other than yourself");
        recipientName = recipient.name;
      }
      if (followUps.length > 0) {
        const ownerIds = [...new Set(followUps.map((item) => item.ownerId))];
        const owners = await tx.user.count({ where: { id: { in: ownerIds }, deactivatedAt: null } });
        if (owners !== ownerIds.length) return refuse(400, "Each follow-up owner must be an active User");
        const riskIds = [...new Set(followUps.map((item) => item.riskId).filter((id): id is string => id !== null))];
        const readable = await readableRiskIds(tx, actor, riskIds);
        if (riskIds.some((id) => !readable.has(id))) return refuse(404, "Risk not found");
      }

      // Under the Vendor's lock: completes the review and moves the schedule on (it throws, rolling everything back, if it can't).
      const now = new Date();
      const { nextDueDate } = await completeVendorReviewCycle(tx, reviewId, { now, actorId: actor.id });
      await tx.vendorReview.update({
        where: { id: reviewId },
        data: { decision, decisionRationale: rationale, decidedById: actor.id, decidedAt: now, escalatedToId: escalateToId },
      });
      if (followUps.length > 0) {
        await tx.vendorReviewFollowUp.createMany({
          data: followUps.map((item) => ({ vendorId, reviewId, title: item.title, ownerId: item.ownerId, dueDate: item.dueDate, riskId: item.riskId })),
        });
      }
      const detail =
        decision === "ESCALATED"
          ? `Decided: ${DECISION_LABEL[decision]} to ${recipientName}`
          : decision === "APPROVED_WITH_FOLLOW_UP"
            ? `Decided: ${DECISION_LABEL[decision]} (${followUps.length} ${followUps.length === 1 ? "action" : "actions"})`
            : `Decided: ${DECISION_LABEL[decision]}`;
      await writeHistory(tx, { vendorId, reviewId, kind: "REVIEW_DECIDED", detail, reason: rationale, actorId: actor.id });
      return { status: 200, nextDueDate: formatDate(nextDueDate) };
    });
  } catch (error) {
    if (error instanceof VendorReviewError) return refuse(409, error.message);
    throw error;
  }
}

/**
 * The person an escalation names acknowledges it: its My tasks item goes, and who and when is kept on the review and in its
 * history. Refused, nothing written: anyone else (403), a review that is not an escalation or is already acknowledged (409).
 */
export async function acknowledgeEscalation(actor: Actor, vendorId: string, reviewId: string): Promise<SubmissionResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const review = await tx.vendorReview.findUniqueOrThrow({
      where: { id: reviewId },
      select: { decision: true, escalatedToId: true, escalationAcknowledgedAt: true, escalatedTo: { select: { role: true, deactivatedAt: true } } },
    });
    // The recipient acknowledges; if they became unavailable, any Compliance Manager may (their My tasks item says so).
    const recipientGone = review.escalatedTo !== null && !isEscalationRecipient(review.escalatedTo);
    if (review.escalatedToId !== actor.id && !(recipientGone && actor.role === "COMPLIANCE_MANAGER")) return refuse(403, "Only the person the review was escalated to can acknowledge it");
    if (review.decision !== "ESCALATED") return refuse(409, "The review was not escalated");
    if (review.escalationAcknowledgedAt !== null) return refuse(409, "The escalation is already acknowledged");
    await tx.vendorReview.update({ where: { id: reviewId }, data: { escalationAcknowledgedAt: new Date(), escalationAcknowledgedById: actor.id } });
    await writeHistory(tx, { vendorId, reviewId, kind: "ESCALATION_ACKNOWLEDGED", detail: "Acknowledged the escalation", actorId: actor.id });
    return { status: 200 };
  });
}

/**
 * Marks a follow-up done: its owner, the reviewer of the review that made it, or a Compliance Manager. Refused, nothing written:
 * anyone else (403), an unknown follow-up (404), one already done (409).
 */
export async function markFollowUpDone(actor: Actor, vendorId: string, followUpId: string): Promise<SubmissionResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockVendor(tx, vendorId))) return refuse(404, "Vendor not found");
    const followUp = await tx.vendorReviewFollowUp.findFirst({ where: { id: followUpId, vendorId }, select: { id: true, title: true, ownerId: true, reviewId: true, doneAt: true, review: { select: { reviewerId: true } } } });
    if (!followUp) return refuse(404, "Follow-up not found");
    if (!canMarkFollowUpDone(actor, followUp, followUp.review)) return refuse(403, "Only the owner, the reviewer or a Compliance Manager can mark a follow-up done");
    if (followUp.doneAt !== null) return refuse(409, "The follow-up is already done");
    await tx.vendorReviewFollowUp.update({ where: { id: followUpId }, data: { doneAt: new Date(), doneById: actor.id } });
    await writeHistory(tx, { vendorId, reviewId: followUp.reviewId, kind: "FOLLOW_UP_DONE", detail: `Marked the follow-up done: ${followUp.title}`, actorId: actor.id });
    return { status: 200 };
  });
}

// ---- The follow-up page ----

export type FollowUpPageView = {
  vendorId: string;
  vendorName: string;
  followUp: FollowUpView;
  /** The review that made it, for a reader who can see the Vendor's reviews; null for anyone else, who sees the action only. */
  reviewHref: string | null;
};

export type FollowUpPageRead = { status: 200; view: FollowUpPageView } | { status: 403 | 404; error: string };

/**
 * One follow-up as its owner's task opens it: the action, the Vendor name and the due date, and nothing of the review. Seen by its
 * owner, the reviewer of the review that made it, and anyone who can see the Vendor's reviews; a 403 for everyone else.
 */
export async function getFollowUpPageView(user: Actor, vendorId: string, followUpId: string, now = new Date()): Promise<FollowUpPageRead> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.vendorReviewFollowUp.findFirst({ where: { id: followUpId, vendorId }, select: { ...FOLLOW_UP_SELECT, reviewId: true, vendor: { select: { name: true } }, review: { select: { reviewerId: true, ownerId: true, dueDate: true } } } });
    if (!row) return { status: 404, error: "Follow-up not found" };
    const canSeeReview = canSeeVendorReviews(user, row.review);
    if (!canSeeReview && row.ownerId !== user.id) return { status: 403, error: "You can't see this follow-up" };
    const [followUp] = await toFollowUpViews(tx, user, [row], now);
    return { status: 200, view: { vendorId, vendorName: row.vendor.name, followUp, reviewHref: canSeeReview ? `/vendors/${vendorId}/reviews/${row.reviewId}` : null } };
  }, READ_SNAPSHOT);
}

