import type { CorrectiveActionDecision, CorrectiveActionStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logChangeEvent } from "@/lib/change-events";
import { CheckUpResponseError } from "@/lib/check-up-responses";
import {
  canDecideCorrectiveActionRevisions,
  describeCorrectiveActionEvent,
  revisionDecisionRefusal,
  revisionSubmissionRefusal,
  validateRevisionInput,
} from "@/lib/corrective-action-rules";
import { ACTION_ACCESS_SELECT, canReadActionIn, correctiveActionEventSubject, isEligibleAssignee, lockCorrectiveAction, refuseIfActionPaused } from "@/lib/corrective-actions";

/**
 * Submitting and verifying a Corrective Action's fix (#588, slice 3 of #547). Both take the action's row lock first and check every
 * precondition after it, so a submission and a decision, or two decisions, run one after the other and the loser is refused with
 * nothing changed. Every query uses `tx`. Each writes the revision rows, the action's status and one Change Event in one transaction,
 * and nothing else: not the Risk, the Control Assessment or Organization Control Implementation status, inheritance, Evidence or any
 * OSCAL Release. The stored `status` is the one source of truth for "awaiting verification": it is SUBMITTED exactly while the
 * action's latest revision has no decision, and both functions change it only together with that revision.
 */

/**
 * The current, eligible assignee submits a revision: a description and at least one evidence reference. Allowed while the action is
 * Open or Returned (a resubmission is a new revision, numbered after the last). Throws `CheckUpResponseError`: 404 if there is no
 * such action, 403 for an Internal Auditor or the target owner (who follow read-only), 404 for anyone else but the current assignee while still eligible (active, can access the target, not an Internal
 * Auditor: `isEligibleAssignee`), 409 if a revision already awaits a decision, the action is Verified or paused (its System is closed, #589), 400 for an invalid
 * description or reference. A refusal changes nothing.
 */
export async function submitRevision(
  actionId: string,
  user: { id: string; role: UserRole },
  input: { description: string; references: { url: string; note?: string | null }[] },
): Promise<{ id: string; number: number; status: CorrectiveActionStatus }> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockCorrectiveAction(tx, actionId))) throw new CheckUpResponseError(404, "Corrective Action not found");
    const action = await tx.correctiveAction.findUnique({ where: { id: actionId }, select: ACTION_ACCESS_SELECT });
    if (!action) throw new CheckUpResponseError(404, "Corrective Action not found");
    // Someone who can't read the action (not an Internal Auditor, its current eligible assignee or its target owner) doesn't know it exists.
    if (!(await canReadActionIn(tx, user, action))) throw new CheckUpResponseError(404, "Corrective Action not found");
    const assigneeEligible = action.assigneeId === user.id && (await isEligibleAssignee(tx, user.id, action.checkUp.systemId));
    const refusal = revisionSubmissionRefusal(user, { status: action.status, assigneeId: action.assigneeId, assigneeEligible });
    // A paused action (its System is closed) is read-only: the closed wording, whatever its status, but a Verified one is final first.
    if (refusal && (refusal.status === 403 || action.status === "VERIFIED")) throw new CheckUpResponseError(refusal.status, refusal.message);
    await refuseIfActionPaused(tx, action);
    if (refusal) throw new CheckUpResponseError(refusal.status, refusal.message);
    const valid = validateRevisionInput(input);
    if (!valid.ok) throw new CheckUpResponseError(400, valid.error);

    const last = await tx.correctiveActionRevision.findFirst({ where: { correctiveActionId: actionId }, orderBy: { number: "desc" }, select: { number: true } });
    const number = (last?.number ?? 0) + 1;
    const revision = await tx.correctiveActionRevision.create({
      data: {
        correctiveActionId: actionId,
        number,
        description: valid.description,
        submittedById: user.id,
        references: { create: valid.references.map((reference, position) => ({ position, url: reference.url, note: reference.note })) },
      },
      select: { id: true },
    });
    await tx.correctiveAction.update({ where: { id: actionId }, data: { status: "SUBMITTED" } });
    await logChangeEvent(null, "CORRECTIVE_ACTION_SUBMITTED", describeCorrectiveActionEvent(`revision ${number} submitted`, await correctiveActionEventSubject(tx, actionId)), user.id, tx);
    return { id: revision.id, number, status: "SUBMITTED" as const };
  });
}

/**
 * An Internal Auditor decides a submitted revision: Verified, or Returned with a required reason. The first valid decision wins.
 * Throws `CheckUpResponseError`: 404 if the action or the revision isn't there or `user` can't read the action, 403 unless `user` is an Internal Auditor
 * or if they submitted the revision themselves (self-verification), 409 if the revision was already
 * decided, the action isn't awaiting verification or it is paused (its System is closed, #589), 400 for a Return without a reason. A refusal changes nothing. Verified is
 * final. The decider need not be the original evaluator, and a submitter who has since lost eligibility doesn't matter.
 */
export async function decideRevision(
  actionId: string,
  revisionId: string,
  user: { id: string; role: UserRole },
  decision: CorrectiveActionDecision,
  reason: string,
  now = new Date(),
): Promise<{ id: string; status: CorrectiveActionStatus; decision: CorrectiveActionDecision }> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockCorrectiveAction(tx, actionId))) throw new CheckUpResponseError(404, "Corrective Action not found");
    const action = await tx.correctiveAction.findUnique({ where: { id: actionId }, select: ACTION_ACCESS_SELECT });
    if (!action) throw new CheckUpResponseError(404, "Corrective Action not found");
    // Someone who can't read the action (not an Internal Auditor, its current eligible assignee or its target owner) learns nothing about it: 404.
    if (!(await canReadActionIn(tx, user, action))) throw new CheckUpResponseError(404, "Corrective Action not found");
    if (!canDecideCorrectiveActionRevisions(user)) throw new CheckUpResponseError(403, "Only an Internal Auditor can decide a revision");
    const revision = await tx.correctiveActionRevision.findUnique({
      where: { id: revisionId },
      select: { correctiveActionId: true, number: true, decision: true, submittedById: true, correctiveAction: { select: { status: true } } },
    });
    if (!revision || revision.correctiveActionId !== actionId) throw new CheckUpResponseError(404, "Revision not found");
    // A paused action (its System is closed) can't be decided, a submitted revision included; Verified is final and refused below.
    if (action.status !== "VERIFIED") await refuseIfActionPaused(tx, action);
    const refusal = revisionDecisionRefusal(user, revision, decision, reason);
    if (refusal) throw new CheckUpResponseError(refusal.status, refusal.message);
    if (revision.correctiveAction.status !== "SUBMITTED") throw new CheckUpResponseError(409, "This Corrective Action is not awaiting verification");

    const trimmed = reason.trim();
    await tx.correctiveActionRevision.update({
      where: { id: revisionId },
      data: { decision, decidedById: user.id, decidedAt: now, decisionReason: trimmed === "" ? null : trimmed },
    });
    const status = decision === "VERIFIED" ? ("VERIFIED" as const) : ("RETURNED" as const);
    await tx.correctiveAction.update({ where: { id: actionId }, data: { status } });
    await logChangeEvent(
      null,
      "CORRECTIVE_ACTION_DECIDED",
      describeCorrectiveActionEvent(`revision ${revision.number} ${decision === "VERIFIED" ? "verified" : "returned"}`, await correctiveActionEventSubject(tx, actionId)),
      user.id,
      tx,
    );
    return { id: actionId, status, decision };
  });
}
