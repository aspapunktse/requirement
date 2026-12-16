import type { z } from "zod";
import { FUTURE_SLACK_MS } from "@/lib/organization-evidence";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { completeEvidenceRenewalRequest, lockTargetOf, NON_FINAL_REQUEST } from "@/lib/evidence-renewal-schedule";
import { outcomeOf } from "@/lib/evidence-renewal-revisions";
import { reconcileEvidenceRenewalEligibility, renewalIneligibleReason } from "@/lib/evidence-renewal-eligibility";
import { findSetup, readOwner, Refusal, write, type Actor, type Db, type RenewalResult, type RenewalTarget } from "@/lib/evidence-renewal";
import { isEligibleRenewalReviewer, renewalProblems, reviewRenewalSchema, submitRenewalSchema } from "@/lib/evidence-renewal-rules";

/**
 * Evidence renewal submission and review (#578, slice 3 of #548).
 *
 * The owner (the System's current owner, or the Control's current Control Owner; never stored) submits Evidence references,
 * or, only where the setup allows it, an attestation alone, as a new immutable revision of the open request, which goes to
 * Awaiting review. The named reviewer, who must not be the owner or the submitter, marks each item required or optional and
 * accepts, or returns it with a reason (the request keeps its original due date and the owner resubmits as a new revision).
 * Acceptance, in ONE transaction, adds the accepted Evidence to the target (an `EvidenceItem` of kind LINK, or an
 * `OrganizationEvidenceItem`), stamps the revision and completes the request through `completeEvidenceRenewalRequest`.
 *
 * A decided revision is never written again: the one decision write is conditional on `decision IS NULL`, and nothing else
 * updates a revision or its items. Like the rest of renewal, none of it touches a status, score, gate, Review Step or finding.
 * Adding the accepted Evidence therefore does NOT reopen approved Review Steps the way a hand-added System Evidence record does
 * (`reopenStepsAfterEdit`), and writes no Change Event (an evidence edit never has). Locking and refusals as in `evidence-renewal.ts`:
 * the target's row `FOR UPDATE` first, every query on `tx`, a refusal rolls everything back.
 */

export type SubmitInput = z.output<typeof submitRenewalSchema>;
export type ReviewInput = z.output<typeof reviewRenewalSchema>;

/** The setup of the target and its single open request, read under the target's lock; refusals with nothing written. */
async function lockedRequest(tx: Db, target: RenewalTarget) {
  const found = await findSetup(tx, target);
  if (!found || !found.enabled) throw new Refusal(404, "Renewal is not enabled on this target");
  await lockTargetOf(tx, found);
  // Then the row that holds the owner, so a handover can't commit between the owner read and the write. The order is always the
  // target first, then the System or Control: the owner-change writes lock only that one row, so there is no inversion.
  if (target.kind === "SYSTEM") await tx.$queryRaw`SELECT "id" FROM "System" WHERE "id" = ${target.systemId} FOR UPDATE`;
  else await tx.$queryRaw`SELECT "id" FROM "Control" WHERE "id" = ${target.controlId} FOR UPDATE`;
  const setup = await findSetup(tx, target);
  if (!setup || !setup.enabled) throw new Refusal(409, "Renewal was just disabled on this target");
  const request = await tx.evidenceRenewalRequest.findFirst({ where: { setupId: setup.id, state: NON_FINAL_REQUEST } });
  return { setup, request };
}

/** The 409 text for a submission or a review on a paused request (#579): nothing can be submitted or reviewed until it resumes. */
export const pausedRefusal = (reason: string | null) => `This renewal is paused${reason ? ` (${reason})` : ""} and can't be submitted or reviewed until it resumes`;

/**
 * Backstop for a trigger no hook caught (#579): under the locks, a live request on a target that is ineligible now is refused
 * with 409 and nothing written (the refusal rolls the transaction back, so `stale` records the setup), and `settle` then pauses
 * it in a transaction of its own, so the state is right for the next reader. Lock order as everywhere: target, then System or Control.
 */
async function refuseIfIneligible(tx: Db, setup: Parameters<typeof renewalIneligibleReason>[1] & { id: string }, request: { state: string } | null, stale: { setupId?: string }) {
  if (!request || request.state === "PAUSED") return;
  const reason = await renewalIneligibleReason(tx, setup);
  if (reason === null) return;
  stale.setupId = setup.id;
  throw new Refusal(409, pausedRefusal(reason));
}

async function settle<T>(done: Promise<T>, stale: { setupId?: string }): Promise<T> {
  const result = await done;
  if (stale.setupId) await reconcileEvidenceRenewalEligibility({ setupIds: [stale.setupId] }).catch((error) => console.error("evidence renewal settle failed", error));
  return result;
}

/**
 * Submits a revision (the owner only). Refused with nothing written: not the owner (403); a closed System, or no request waiting
 * for a submission, or one already Awaiting review (409); no Evidence and no allowed attestation, a collected date in the
 * future, an expiry that isn't after the collected date, an attestation dated in the future (400).
 */
export async function submitRenewal(actor: Actor, target: RenewalTarget, input: SubmitInput, now = new Date()): Promise<RenewalResult> {
  const stale: { setupId?: string } = {};
  return settle(submitIn(actor, target, input, now, stale), stale);
}

async function submitIn(actor: Actor, target: RenewalTarget, input: SubmitInput, now: Date, stale: { setupId?: string }): Promise<RenewalResult> {
  return write(async (tx) => {
    const { setup, request } = await lockedRequest(tx, target);
    const { owner, closed } = await readOwner(tx, target); // under the locks
    if (closed) throw new Refusal(409, closed);
    if (!owner || owner.deactivatedAt !== null || owner.id !== actor.id) throw new Refusal(403, "Only the current owner can submit renewed Evidence");
    if (!request) throw new Refusal(409, "There is no renewal request to submit to yet");
    if (request.state === "PAUSED") throw new Refusal(409, pausedRefusal(request.pauseReason));
    await refuseIfIneligible(tx, setup, request, stale);
    if (request.state === "AWAITING_REVIEW") throw new Refusal(409, "This renewal is already awaiting review");
    if (request.state !== "OPEN" && request.state !== "RETURNED") throw new Refusal(409, "This renewal can't take a submission now");

    const attestation = input.attestation ?? null;
    if (input.items.length === 0) {
      if (!setup.allowAttestationOnly) throw new Refusal(400, "Add at least one Evidence reference: an attestation alone isn't allowed on this target");
      if (!attestation) throw new Refusal(400, "Add an Evidence reference, or an attestation saying what was checked and when");
    }
    const latest = now.getTime() + FUTURE_SLACK_MS;
    for (const item of input.items) {
      if (item.collectedAt.getTime() > latest) throw new Refusal(400, "The collected date can't be in the future");
      if (item.expiresAt && item.expiresAt.getTime() <= item.collectedAt.getTime()) throw new Refusal(400, "The expiry date must be after the collected date");
    }
    if (attestation && attestation.checkedOn.getTime() > latest) throw new Refusal(400, "The day it was checked can't be in the future");

    const previous = await tx.evidenceRenewalRevision.aggregate({ where: { requestId: request.id }, _max: { number: true } });
    const number = (previous._max.number ?? 0) + 1;
    await tx.evidenceRenewalRevision.create({
      data: {
        requestId: request.id,
        number,
        submittedById: actor.id,
        submittedAt: now,
        attestationChecked: attestation?.checked ?? null,
        attestationCheckedOn: attestation?.checkedOn ?? null,
        items: { create: input.items.map((item, position) => ({ position, url: item.url, title: item.title || null, collectedAt: item.collectedAt, expiresAt: item.expiresAt ?? null })) },
      },
    });
    await tx.evidenceRenewalRequest.update({ where: { id: request.id }, data: { state: "AWAITING_REVIEW" } });
    await tx.evidenceRenewalHistory.create({
      data: {
        setupId: setup.id,
        kind: "REQUEST_SUBMITTED",
        detail: `Submitted revision ${number} of the renewal request due ${formatDay(request.dueDate.toISOString())}: ${input.items.length === 0 ? "an owner attestation alone" : `${input.items.length} Evidence ${input.items.length === 1 ? "reference" : "references"}`}`,
        actorId: actor.id,
      },
    });
    return {};
  });
}

/**
 * Reviews the Awaiting review request (the named reviewer only): accepts it, marking every item required or optional, or returns
 * it with a reason. Refused with nothing written: not the named, eligible reviewer, or the owner, or the submitter (403); a closed
 * System, no revision waiting, a reviewer who is unavailable or the owner so that a Compliance Manager must name another first
 * (409); marks that don't cover exactly the revision's items, or no item marked required (400).
 */
export async function reviewRenewal(actor: Actor, target: RenewalTarget, input: ReviewInput, now = new Date()): Promise<RenewalResult<{ outcome?: "EVIDENCE" | "ATTESTATION" }>> {
  const stale: { setupId?: string } = {};
  return settle(reviewIn(actor, target, input, now, stale), stale);
}

async function reviewIn(actor: Actor, target: RenewalTarget, input: ReviewInput, now: Date, stale: { setupId?: string }): Promise<RenewalResult<{ outcome?: "EVIDENCE" | "ATTESTATION" }>> {
  return write(async (tx) => {
    const { setup, request } = await lockedRequest(tx, target);
    const { owner, closed } = await readOwner(tx, target); // under the locks
    if (closed) throw new Refusal(409, closed);
    if (setup.reviewerId !== actor.id) throw new Refusal(403, "Only the named reviewer can review this renewal");
    if (owner && owner.id === actor.id) throw new Refusal(403, "The owner can't review their own renewal");
    if (request?.state === "PAUSED") throw new Refusal(409, pausedRefusal(request.pauseReason));
    await refuseIfIneligible(tx, setup, request, stale);
    if (!request || request.state !== "AWAITING_REVIEW") throw new Refusal(409, "No submission is awaiting review");
    const revision = await tx.evidenceRenewalRevision.findFirst({ where: { requestId: request.id }, orderBy: { number: "desc" }, include: { items: { orderBy: { position: "asc" } } } });
    if (!revision || revision.decision !== null) throw new Refusal(409, "No submission is awaiting review");
    if (input.revisionId !== revision.id) throw new Refusal(409, "This submission changed; reload it and review the current one");
    if (revision.submittedById === actor.id) throw new Refusal(403, "The reviewer can't review a submission they made");
    const problems = renewalProblems(owner, setup.reviewer);
    if (problems.includes("REVIEWER_UNAVAILABLE") || problems.includes("REVIEWER_IS_OWNER") || !isEligibleRenewalReviewer(setup.reviewer)) {
      throw new Refusal(409, "The reviewer is unavailable: a Compliance Manager must name an eligible reviewer before this can be reviewed");
    }

    if (input.decision === "RETURN") {
      const decided = await tx.evidenceRenewalRevision.updateMany({
        where: { id: revision.id, decision: null },
        data: { decision: "RETURNED", decidedById: actor.id, decidedAt: now, returnReason: input.reason },
      });
      if (decided.count !== 1) throw new Refusal(409, "This submission was already decided");
      await tx.evidenceRenewalRequest.update({ where: { id: request.id }, data: { state: "RETURNED" } });
      await tx.evidenceRenewalHistory.create({
        data: { setupId: setup.id, kind: "REQUEST_RETURNED", detail: `Returned revision ${revision.number} of the renewal request due ${formatDay(request.dueDate.toISOString())}`, reason: input.reason, actorId: actor.id },
      });
      return {};
    }

    const marks = new Map<string, boolean>();
    for (const mark of input.marks) {
      if (marks.has(mark.itemId)) throw new Refusal(400, "Mark each item once");
      marks.set(mark.itemId, mark.required);
    }
    if (marks.size !== revision.items.length || revision.items.some((item) => !marks.has(item.id))) throw new Refusal(400, "Mark every item of the submission required or optional");
    if (revision.items.length > 0 && !revision.items.some((item) => marks.get(item.id) === true)) throw new Refusal(400, "Mark at least one item required: it sets when the Evidence is next due");

    const decided = await tx.evidenceRenewalRevision.updateMany({
      where: { id: revision.id, decision: null },
      data: { decision: "ACCEPTED", decidedById: actor.id, decidedAt: now },
    });
    if (decided.count !== 1) throw new Refusal(409, "This submission was already decided");
    // The items are written only now, in the transaction that decides, so a decided revision is never changed afterwards.
    for (const item of revision.items) {
      const evidenceId = setup.controlAssessmentId
        ? (
            await tx.evidenceItem.create({
              data: { controlAssessmentId: setup.controlAssessmentId, kind: "LINK", url: item.url, title: item.title, collectedAt: item.collectedAt, expiresAt: item.expiresAt, createdById: actor.id },
              select: { id: true },
            })
          ).id
        : (
            await tx.organizationEvidenceItem.create({
              data: { organizationControlImplementationId: setup.organizationControlImplementationId!, url: item.url, title: item.title, collectedAt: item.collectedAt, expiresAt: item.expiresAt, createdById: actor.id },
              select: { id: true },
            })
          ).id;
      await tx.evidenceRenewalRevisionItem.update({ where: { id: item.id }, data: { required: marks.get(item.id) ?? false, acceptedEvidenceId: evidenceId } });
    }
    const outcome = outcomeOf(revision);
    await completeEvidenceRenewalRequest(tx, request.id, now, { actorId: actor.id, note: outcome === "EVIDENCE" ? `accepted Evidence, revision ${revision.number}` : `accepted owner attestation, revision ${revision.number}` });
    return { outcome };
  });
}
