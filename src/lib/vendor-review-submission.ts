import { Prisma, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { SYSTEM_ACTOR } from "@/lib/change-events";
import {
  canEditReviewTemplate,
  canReadReviewTemplate,
  canSeeVendorReviews,
  coverageGaps,
  evidenceVisible,
  formatDate,
  isOverdue,
  utcToday,
  type AnswerType,
  type Choice,
  isEscalationRecipient,
  type Decision,
  type RevisionSnapshot,
} from "@/lib/vendor-review-rules";
import { lockVendor, writeHistory } from "@/lib/vendor-reviews";
import { followUpsOfReview, openFollowUpsOfVendor, readableRisksWhere, type FollowUpView } from "@/lib/vendor-review-follow-ups";

/**
 * The questionnaire, answers, evidence, scope and submissions of a Vendor review (#569, slice 3 of #549).
 *
 * Every write takes the Vendor's row lock first (as slice 2's writes do), checks the actor and the review's state under it, and
 * writes its history row in the same transaction; every query uses `tx`. A refusal writes nothing. Reads are one snapshot.
 *
 * Who may do what: the people who can see the Vendor's programme (`canSeeVendorReviews`, with the review's owner and reviewer) read
 * the review; only its owner answers, adds or removes evidence and submits; only its reviewer changes the scope and returns it. All
 * edits stop at a decision (#570): the review must be OPEN. The owner can't edit between submitting and a return.
 *
 * Systems are shown by the reader's rights (`visibleSystemsWhere`): a System the reader can't read is left out of the scope, the
 * gaps and the stored revisions, and an evidence reference covering any such System is left out whole.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;

export type SubmissionResult<T = object> = ({ status: 200 } & T) | { status: 400 | 403 | 404 | 409; error: string };
export const refuse = (status: 400 | 403 | 404 | 409, error: string): { status: 400 | 403 | 404 | 409; error: string } => ({ status, error });

const NOT_FOUND = "Vendor review not found";
const CANT_SEE = "You can't see this Vendor's reviews";

/** The ids among `ids` the user can read. */
async function readableSystemIds(tx: Db, user: Actor, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const where = await visibleSystemsWhere(user, tx);
  const rows = await tx.system.findMany({ where: { AND: [where, { id: { in: ids } }] }, select: { id: true } });
  return new Set(rows.map((row) => row.id));
}

type Loaded = { id: string; vendorId: string; ownerId: string; reviewerId: string; state: "OPEN" | "COMPLETED" | "ENDED"; templateVersionId: string | null; submittedAt: Date | null };

/** A review under the Vendor's lock, after the visibility check: the 404 or 403 to refuse with, or the review. */
export async function lockReview(tx: Db, actor: Actor, vendorId: string, reviewId: string): Promise<{ refusal: ReturnType<typeof refuse> } | { review: Loaded }> {
  const vendor = await lockVendor(tx, vendorId);
  if (!vendor) return { refusal: refuse(404, "Vendor not found") };
  const review = await tx.vendorReview.findFirst({
    where: { id: reviewId, vendorId },
    select: { id: true, vendorId: true, ownerId: true, reviewerId: true, state: true, templateVersionId: true, submittedAt: true },
  });
  if (!review) return { refusal: refuse(404, NOT_FOUND) };
  if (!canSeeVendorReviews(actor, review)) return { refusal: refuse(403, CANT_SEE) };
  return { review };
}

/** The owner's edit rights: the owner, the review open, and not submitted (a returned review is open to edits again). */
function ownerEditRefusal(actor: Actor, review: Loaded) {
  if (review.ownerId !== actor.id) return refuse(403, "Only the relationship owner can do this");
  if (review.state !== "OPEN") return refuse(409, "The review is not open");
  if (review.submittedAt !== null) return refuse(409, "The review is submitted: wait for the reviewer to return it before editing");
  return null;
}

// ---- Answers ----

export async function saveAnswers(
  actor: Actor,
  vendorId: string,
  reviewId: string,
  answers: { questionId: string; text: string | null; choice: Choice | null; comment: string | null }[],
): Promise<SubmissionResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const refusal = ownerEditRefusal(actor, locked.review);
    if (refusal) return refusal;
    if (new Set(answers.map((answer) => answer.questionId)).size !== answers.length) return refuse(400, "Each question can be answered once");
    const questions = await tx.vendorReviewQuestion.findMany({ where: { versionId: locked.review.templateVersionId ?? "none" }, select: { id: true, answerType: true } });
    const types = new Map(questions.map((question) => [question.id, question.answerType]));
    for (const answer of answers) {
      const type = types.get(answer.questionId);
      if (!type) return refuse(400, "That question is not part of this review");
      if (type === "FREE_TEXT" && (answer.choice !== null || answer.comment !== null)) return refuse(400, "A free-text question takes text only");
      if (type === "YES_NO_NA" && answer.text !== null) return refuse(400, "A Yes / No / Not applicable question takes a choice and a comment");
    }
    for (const answer of answers) {
      const empty = answer.text === null && answer.choice === null && answer.comment === null;
      if (empty) {
        await tx.vendorReviewAnswer.deleteMany({ where: { reviewId, questionId: answer.questionId } });
        continue;
      }
      const data = { text: answer.text, choice: answer.choice, comment: answer.comment };
      await tx.vendorReviewAnswer.upsert({ where: { reviewId_questionId: { reviewId, questionId: answer.questionId } }, create: { reviewId, questionId: answer.questionId, ...data }, update: data });
    }
    return { status: 200 };
  });
}

// ---- Evidence ----

export async function addEvidence(
  actor: Actor,
  vendorId: string,
  reviewId: string,
  input: { title: string; url: string | null; reference: string | null; systemIds: string[] },
): Promise<SubmissionResult<{ evidenceId: string }>> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const refusal = ownerEditRefusal(actor, locked.review);
    if (refusal) return refusal;
    const systemIds = [...new Set(input.systemIds)];
    if (systemIds.length > 0) {
      // Every System must be in the review's scope, and one the owner can read (an unreadable System is reported like an unknown one).
      const inScope = await tx.vendorReviewScope.findMany({ where: { reviewId, systemId: { in: systemIds } }, select: { systemId: true } });
      const readable = await readableSystemIds(tx, actor, systemIds);
      const scoped = new Set(inScope.map((row) => row.systemId));
      if (systemIds.some((id) => !scoped.has(id) || !readable.has(id))) return refuse(400, "A reference can only cover Systems in the review's scope");
    }
    const evidence = await tx.vendorReviewEvidence.create({
      data: {
        reviewId,
        title: input.title,
        url: input.url,
        reference: input.reference,
        createdById: actor.id,
        systems: { create: systemIds.map((systemId) => ({ systemId })) },
      },
    });
    return { status: 200, evidenceId: evidence.id };
  });
}

export async function removeEvidence(actor: Actor, vendorId: string, reviewId: string, evidenceId: string): Promise<SubmissionResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const refusal = ownerEditRefusal(actor, locked.review);
    if (refusal) return refusal;
    const evidence = await tx.vendorReviewEvidence.findFirst({ where: { id: evidenceId, reviewId }, select: { id: true, systems: { select: { systemId: true } } } });
    if (!evidence) return refuse(404, "Evidence reference not found");
    // An owner who can't read one of its Systems can't see it, so can't remove it either.
    const readable = await readableSystemIds(tx, actor, evidence.systems.map((row) => row.systemId));
    if (!evidenceVisible({ systemIds: evidence.systems.map((row) => row.systemId) }, readable)) return refuse(404, "Evidence reference not found");
    await tx.vendorReviewEvidence.delete({ where: { id: evidenceId } });
    return { status: 200 };
  });
}

// ---- Scope ----

/**
 * The reviewer adds a System currently linked to the Vendor, or removes one from the scope, while the review is open, with a
 * reason; each change is a history row. A System closed or unlinked since the review opened stays in the scope until removed here.
 */
export async function changeScope(actor: Actor, vendorId: string, reviewId: string, input: { action: "add" | "remove"; systemId: string; reason: string }): Promise<SubmissionResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const { review } = locked;
    if (review.reviewerId !== actor.id) return refuse(403, "Only the reviewer can change the scope");
    if (review.state !== "OPEN") return refuse(409, "The review is not open");
    const inScope = await tx.vendorReviewScope.findUnique({ where: { reviewId_systemId: { reviewId, systemId: input.systemId } } });
    if (input.action === "add") {
      if (inScope) return refuse(409, "That System is already in the scope");
      const where = await visibleSystemsWhere(actor, tx);
      const system = await tx.system.findFirst({ where: { AND: [where, { id: input.systemId, vendorId }] }, select: { id: true, name: true } });
      if (!system) return refuse(400, "Only a System currently linked to this Vendor can be added");
      await tx.vendorReviewScope.create({ data: { reviewId, systemId: system.id, addedById: actor.id } });
      await writeHistory(tx, { vendorId, reviewId, kind: "SCOPE_ADDED", detail: `Added ${system.name} to the scope`, reason: input.reason, actorId: actor.id, systemId: system.id });
      return { status: 200 };
    }
    if (!inScope) return refuse(404, "That System is not in the scope");
    const system = await tx.system.findUnique({ where: { id: input.systemId }, select: { name: true } });
    await tx.vendorReviewScope.delete({ where: { reviewId_systemId: { reviewId, systemId: input.systemId } } });
    await writeHistory(tx, { vendorId, reviewId, kind: "SCOPE_REMOVED", detail: `Removed ${system?.name ?? "a System"} from the scope`, reason: input.reason, actorId: actor.id, systemId: input.systemId });
    return { status: 200 };
  });
}

// ---- Submit and return ----

/** The review's current content, unfiltered: the snapshot a submission stores. Gaps are computed here, from the whole scope. */
async function currentContent(tx: Db, review: { id: string; templateVersionId: string | null }): Promise<RevisionSnapshot> {
  const questions = await tx.vendorReviewQuestion.findMany({ where: { versionId: review.templateVersionId ?? "none" }, orderBy: { position: "asc" } });
  const answers = await tx.vendorReviewAnswer.findMany({ where: { reviewId: review.id } });
  const evidence = await tx.vendorReviewEvidence.findMany({
    where: { reviewId: review.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { systems: { include: { system: { select: { id: true, name: true } } } } },
  });
  const scope = await tx.vendorReviewScope.findMany({ where: { reviewId: review.id }, include: { system: { select: { id: true, name: true } } } });
  const scopeList = scope.map((row) => ({ id: row.system.id, name: row.system.name })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const gapIds = new Set(coverageGaps(scopeList.map((system) => system.id), evidence.map((item) => ({ systemIds: item.systems.map((row) => row.systemId) }))));
  return {
    questions: questions.map((question) => ({ id: question.id, text: question.text, helpText: question.helpText, answerType: question.answerType })),
    answers: answers.map((answer) => ({ questionId: answer.questionId, text: answer.text, choice: answer.choice, comment: answer.comment })),
    evidence: evidence.map((item) => ({
      id: item.id,
      title: item.title,
      url: item.url,
      reference: item.reference,
      systems: item.systems.map((row) => ({ id: row.system.id, name: row.system.name })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    })),
    scope: scopeList,
    gaps: scopeList.filter((system) => gapIds.has(system.id)),
  };
}

/**
 * The owner submits: an immutable revision (the next number) stores the answers, the evidence references, the scope and the gaps,
 * and the review waits for the reviewer. Refused (nothing written): anyone but the owner (403), the reviewer (403), a review that is
 * not open or is already submitted (409). The due date is never touched.
 */
export async function submitReview(actor: Actor, vendorId: string, reviewId: string): Promise<SubmissionResult<{ revision: number }>> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const { review } = locked;
    if (review.reviewerId === actor.id) return refuse(403, "The reviewer can't submit the review");
    const refusal = ownerEditRefusal(actor, review);
    if (refusal) return refusal;
    const snapshot = await currentContent(tx, review);
    const last = await tx.vendorReviewRevision.aggregate({ where: { reviewId }, _max: { number: true } });
    const number = (last._max.number ?? 0) + 1;
    await tx.vendorReviewRevision.create({ data: { reviewId, number, submittedById: actor.id, snapshot: snapshot as unknown as Prisma.InputJsonValue } });
    await tx.vendorReview.update({ where: { id: reviewId }, data: { submittedAt: new Date(), returnedAt: null, returnComment: null } });
    const gaps = snapshot.gaps.length;
    await writeHistory(tx, { vendorId, reviewId, kind: "REVIEW_SUBMITTED", detail: `Submitted revision ${number}: ${gaps} coverage ${gaps === 1 ? "gap" : "gaps"}`, actorId: actor.id });
    return { status: 200, revision: number };
  });
}

/** The reviewer returns a submitted review for updates, with a comment; the owner can edit and submit again. */
export async function returnReview(actor: Actor, vendorId: string, reviewId: string, comment: string): Promise<SubmissionResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockReview(tx, actor, vendorId, reviewId);
    if ("refusal" in locked) return locked.refusal;
    const { review } = locked;
    if (review.reviewerId !== actor.id) return refuse(403, "Only the reviewer can return the review");
    if (review.state !== "OPEN") return refuse(409, "The review is not open");
    if (review.submittedAt === null) return refuse(409, "The review has not been submitted");
    await tx.vendorReview.update({ where: { id: reviewId }, data: { submittedAt: null, returnedAt: new Date(), returnComment: comment } });
    await writeHistory(tx, { vendorId, reviewId, kind: "REVIEW_RETURNED", detail: "Returned the review for updates", reason: comment, actorId: actor.id });
    return { status: 200 };
  });
}

// ---- Reading a review ----

export type ReviewPageView = {
  review: {
    id: string;
    vendorId: string;
    vendorName: string;
    dueDate: string;
    state: "OPEN" | "OVERDUE" | "COMPLETED" | "ENDED";
    owner: { id: string; name: string };
    reviewer: { id: string; name: string };
    submittedAt: string | null;
    returnedAt: string | null;
    returnComment: string | null;
    templateVersion: number | null;
  };
  can: { answer: boolean; submit: boolean; return: boolean; changeScope: boolean; decide: boolean; acknowledge: boolean; /** Reviewer only: the scope no longer matches the latest submitted revision. */ scopeChangedSinceSubmission: boolean };
  /** The decision (#570) of a Completed review, with its rationale; null until then. */
  decision: null | {
    kind: Decision;
    rationale: string;
    decidedBy: string;
    decidedAt: string;
    escalatedTo: { id: string; name: string } | null;
    acknowledged: null | { by: string; at: string };
  };
  /** The follow-up actions this review made (a Completed review's), with whether each is done now. */
  followUps: FollowUpView[];
  /** Open follow-ups from this Vendor's earlier reviews, read-only with their original owner and date; only while the review is open. */
  carriedFollowUps: FollowUpView[];
  /** What the reviewer picks from when deciding (only while they can decide): people for follow-ups and the escalation, Risks to link. */
  decideOptions: null | { people: { id: string; name: string }[]; recipients: { id: string; name: string }[]; risks: { id: string; title: string }[] };
  questions: RevisionSnapshot["questions"];
  answers: RevisionSnapshot["answers"];
  evidence: (Omit<RevisionSnapshot["evidence"][number], "systems"> & { systems: { id: string; name: string }[] })[];
  scope: { id: string; name: string; closed: boolean }[];
  gaps: { id: string; name: string }[];
  /** Gaps on Systems the reader can't read: a count only, so the page never claims full coverage while one exists. */
  hiddenGapCount: number;
  /** Systems linked to the Vendor now that are not in the scope: the reviewer's choices to add (reviewer only, open review). */
  addable: { id: string; name: string }[];
  revisions: { id: string; number: number; submittedAt: string; submittedBy: string; snapshot: RevisionSnapshot; hiddenGapCount: number }[];
  history: { id: string; kind: string; detail: string; reason: string | null; who: string; at: string }[];
};

/** Whether two scopes name different Systems (ids only). */
export function scopeDiffers(a: { id: string }[], b: { id: string }[]): boolean {
  const ids = new Set(a.map((system) => system.id));
  return ids.size !== b.length || b.some((system) => !ids.has(system.id));
}

export type ReviewPageRead = { status: 200; view: ReviewPageView } | { status: 403 | 404; error: string };

function filterSnapshot(snapshot: RevisionSnapshot, readable: Set<string>): RevisionSnapshot {
  return {
    ...snapshot,
    evidence: snapshot.evidence.filter((item) => evidenceVisible({ systemIds: item.systems.map((system) => system.id) }, readable)),
    scope: snapshot.scope.filter((system) => readable.has(system.id)),
    gaps: snapshot.gaps.filter((system) => readable.has(system.id)),
  };
}

/**
 * One review as its page shows it, in one snapshot, for anyone who can see the Vendor's reviews (403 for everyone else, 404 for a
 * review that is not the Vendor's). The gaps shown are live: computed now from the whole scope, then limited to what the reader
 * can read.
 */
export async function getReviewPageView(user: Actor, vendorId: string, reviewId: string, now = new Date()): Promise<ReviewPageRead> {
  return prisma.$transaction(async (tx) => {
    const review = await tx.vendorReview.findFirst({
      where: { id: reviewId, vendorId },
      include: { vendor: { select: { name: true } }, owner: { select: { id: true, name: true } }, reviewer: { select: { id: true, name: true } }, templateVersion: { select: { version: true } }, escalatedTo: { select: { id: true, name: true, role: true, deactivatedAt: true } } },
    });
    if (!review) return { status: 404, error: NOT_FOUND };
    if (!canSeeVendorReviews(user, review)) return { status: 403, error: CANT_SEE };

    const revisions = await tx.vendorReviewRevision.findMany({ where: { reviewId }, orderBy: { number: "desc" } });
    // A decided review renders from its latest revision's stored snapshot, so later edits to the Vendor's Systems, the evidence rows or the
    // template never change it. (A review completed with no revision, only possible outside the decision, falls back to live content.)
    const frozen = review.state === "COMPLETED" && revisions.length > 0;
    const content = frozen ? (revisions[0].snapshot as unknown as RevisionSnapshot) : await currentContent(tx, review);
    const history = await tx.vendorReviewHistory.findMany({ where: { reviewId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 });
    const linked = review.state === "OPEN" && review.reviewerId === user.id ? await tx.system.findMany({ where: { vendorId }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }) : [];

    const snapshots = revisions.map((revision) => revision.snapshot as unknown as RevisionSnapshot);
    const candidateIds = new Set<string>([
      ...content.scope.map((system) => system.id),
      ...content.evidence.flatMap((item) => item.systems.map((system) => system.id)),
      ...snapshots.flatMap((snapshot) => [...snapshot.scope, ...snapshot.gaps, ...snapshot.evidence.flatMap((item) => item.systems)].map((system) => system.id)),
      ...history.map((entry) => entry.systemId).filter((id): id is string => id !== null),
      ...linked.map((system) => system.id),
    ]);
    const readable = await readableSystemIds(tx, user, [...candidateIds]);
    const filtered = filterSnapshot(content, readable);
    const closed = frozen ? [] : await tx.system.findMany({ where: { id: { in: filtered.scope.map((system) => system.id) }, evaluationClosedAt: { not: null } }, select: { id: true } });
    const closedIds = new Set(closed.map((system) => system.id));

    const submitters = await tx.user.findMany({
      where: { id: { in: [...new Set([...revisions.map((revision) => revision.submittedById), ...history.map((entry) => entry.actorId).filter((id) => id !== SYSTEM_ACTOR)])] } },
      select: { id: true, name: true },
    });
    const names = new Map(submitters.map((person) => [person.id, person.name]));
    const open = review.state === "OPEN";
    const reviewerMayDecide = open && review.reviewerId === user.id && review.submittedAt !== null && user.role === "COMPLIANCE_MANAGER";
    // The scope can change after submission (#569); a decision rests on the latest revision, so it waits for a resubmission. Only the
    // person who can decide is told (the comparison uses ids the reader may not see).
    const scopeChanged = reviewerMayDecide && revisions.length > 0 && scopeDiffers(content.scope, (revisions[0].snapshot as unknown as RevisionSnapshot).scope);
    const canDecide = reviewerMayDecide && !scopeChanged;
    const decided = review.decision !== null && review.decisionRationale !== null && review.decidedAt !== null;
    const involved = decided ? await tx.user.findMany({ where: { id: { in: [review.decidedById, review.escalationAcknowledgedById].filter((id): id is string => id !== null) } }, select: { id: true, name: true } }) : [];
    const involvedNames = new Map(involved.map((person) => [person.id, person.name]));
    const followUps = await followUpsOfReview(tx, user, reviewId, now);
    const carriedFollowUps = open ? await openFollowUpsOfVendor(tx, user, vendorId, reviewId, now) : [];
    let decideOptions: ReviewPageView["decideOptions"] = null;
    if (canDecide) {
      const people = await tx.user.findMany({ where: { deactivatedAt: null }, select: { id: true, name: true, role: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
      const risks = await tx.risk.findMany({ where: { status: { not: "CLOSED" }, ...(await readableRisksWhere(tx, user)) }, select: { id: true, title: true }, orderBy: [{ title: "asc" }, { id: "asc" }], take: 500 });
      decideOptions = {
        people: people.map(({ id, name }) => ({ id, name })),
        recipients: people.filter((person) => person.id !== user.id && isEscalationRecipient({ role: person.role, deactivatedAt: null })).map(({ id, name }) => ({ id, name })),
        risks,
      };
    }
    const today = utcToday(now);
    const inScope = new Set(content.scope.map((system) => system.id));
    return {
      status: 200,
      view: {
        review: {
          id: review.id,
          vendorId,
          vendorName: review.vendor.name,
          dueDate: formatDate(review.dueDate),
          state: open ? (isOverdue(review.dueDate, today) ? "OVERDUE" : "OPEN") : review.state,
          owner: review.owner,
          reviewer: review.reviewer,
          submittedAt: review.submittedAt?.toISOString() ?? null,
          returnedAt: review.returnedAt?.toISOString() ?? null,
          returnComment: review.returnComment,
          templateVersion: review.templateVersion?.version ?? null,
        },
        can: {
          answer: open && review.ownerId === user.id && review.submittedAt === null,
          submit: open && review.ownerId === user.id && review.reviewerId !== user.id && review.submittedAt === null,
          return: open && review.reviewerId === user.id && review.submittedAt !== null,
          changeScope: open && review.reviewerId === user.id,
          decide: canDecide,
          scopeChangedSinceSubmission: scopeChanged,
          acknowledge:
            decided &&
            review.decision === "ESCALATED" &&
            review.escalationAcknowledgedAt === null &&
            (review.escalatedToId === user.id || (user.role === "COMPLIANCE_MANAGER" && review.escalatedTo !== null && !isEscalationRecipient(review.escalatedTo))),
        },
        decision: decided
          ? {
              kind: review.decision!,
              rationale: review.decisionRationale!,
              decidedBy: (review.decidedById && involvedNames.get(review.decidedById)) || "Unknown user",
              decidedAt: review.decidedAt!.toISOString(),
              escalatedTo: review.escalatedTo,
              acknowledged: review.escalationAcknowledgedAt ? { by: (review.escalationAcknowledgedById && involvedNames.get(review.escalationAcknowledgedById)) || "Unknown user", at: review.escalationAcknowledgedAt.toISOString() } : null,
            }
          : null,
        followUps,
        carriedFollowUps,
        decideOptions,
        questions: filtered.questions,
        answers: filtered.answers,
        evidence: filtered.evidence,
        scope: filtered.scope.map((system) => ({ ...system, closed: closedIds.has(system.id) })),
        gaps: filtered.gaps,
        hiddenGapCount: content.gaps.length - filtered.gaps.length,
        addable: linked.filter((system) => readable.has(system.id) && !inScope.has(system.id)),
        revisions: revisions.map((revision, index) => ({
          id: revision.id,
          number: revision.number,
          submittedAt: revision.submittedAt.toISOString(),
          submittedBy: names.get(revision.submittedById) ?? "Unknown user",
          snapshot: filterSnapshot(snapshots[index], readable),
          hiddenGapCount: snapshots[index].gaps.length - filterSnapshot(snapshots[index], readable).gaps.length,
        })),
        history: history
          .filter((entry) => entry.systemId === null || readable.has(entry.systemId))
          .map((entry) => ({
            id: entry.id,
            kind: entry.kind,
            detail: entry.detail,
            reason: entry.reason,
            who: entry.actorId === SYSTEM_ACTOR ? "The nightly job" : (names.get(entry.actorId) ?? "Unknown user"),
            at: entry.createdAt.toISOString(),
          })),
      },
    };
  }, READ_SNAPSHOT);
}

// ---- The questionnaire template ----

type TemplateQuestion = { text: string; helpText: string | null; answerType: AnswerType };

export type TemplateView = {
  canEdit: boolean;
  /** The latest published version, which new reviews open with. */
  published: null | { version: number; publishedAt: string; questions: TemplateQuestion[] };
  draft: null | { version: number; questions: TemplateQuestion[] };
  versions: { version: number; publishedAt: string; publishedBy: string; questionCount: number }[];
};

export type TemplateRead = { status: 200; view: TemplateView } | { status: 403; error: string };

const toQuestion = (question: { text: string; helpText: string | null; answerType: AnswerType }): TemplateQuestion => ({ text: question.text, helpText: question.helpText, answerType: question.answerType });

/** The questionnaire template for a Compliance Manager (edits) or an Admin (reads); 403 for everyone else. */
export async function getTemplateView(user: Actor): Promise<TemplateRead> {
  if (!canReadReviewTemplate(user)) return { status: 403, error: "Only a Compliance Manager or an Admin can open the Vendor review questionnaire" };
  return prisma.$transaction(async (tx) => {
    const rows = await tx.vendorReviewTemplateVersion.findMany({ orderBy: { version: "desc" }, include: { questions: { orderBy: { position: "asc" } } } });
    const draft = rows.find((row) => row.publishedAt === null) ?? null;
    const publishedRows = rows.filter((row) => row.publishedAt !== null);
    const latest = publishedRows[0] ?? null;
    const people = await tx.user.findMany({ where: { id: { in: publishedRows.map((row) => row.publishedById).filter((id): id is string => id !== null) } }, select: { id: true, name: true } });
    const names = new Map(people.map((person) => [person.id, person.name]));
    return {
      status: 200,
      view: {
        canEdit: canEditReviewTemplate(user),
        published: latest && { version: latest.version, publishedAt: latest.publishedAt!.toISOString(), questions: latest.questions.map(toQuestion) },
        draft: draft && { version: draft.version, questions: draft.questions.map(toQuestion) },
        versions: publishedRows.map((row) => ({
          version: row.version,
          publishedAt: row.publishedAt!.toISOString(),
          publishedBy: row.publishedById ? (names.get(row.publishedById) ?? "Unknown user") : "Unknown user",
          questionCount: row.questions.length,
        })),
      },
    };
  }, READ_SNAPSHOT);
}

/**
 * One lock serialises saving, publishing and discarding the draft, taken first in each transaction. Without it a save that read the
 * draft could delete and rewrite the questions of a version a publish committed in between.
 */
const lockTemplate = (tx: Prisma.TransactionClient) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('vendor-review-template'))`;

/**
 * Saves the draft (creating it if there is none) as exactly this ordered list. Published versions are never touched. With
 * `expectedVersion` (the draft the editor loaded), the save is refused with 409 if that draft was published or discarded meanwhile.
 */
export async function saveTemplateDraft(actor: Actor, questions: TemplateQuestion[], expectedVersion?: number): Promise<SubmissionResult<{ version: number }>> {
  if (!canEditReviewTemplate(actor)) return refuse(403, "Only a Compliance Manager can edit the Vendor review questionnaire");
  try {
    return await prisma.$transaction(async (tx) => {
      await lockTemplate(tx);
      let draft = await tx.vendorReviewTemplateVersion.findFirst({ where: { publishedAt: null } });
      if (expectedVersion !== undefined && draft?.version !== expectedVersion) return refuse(409, "The draft was published or discarded meanwhile: reload and try again");
      if (!draft) {
        const last = await tx.vendorReviewTemplateVersion.aggregate({ _max: { version: true } });
        draft = await tx.vendorReviewTemplateVersion.create({ data: { version: (last._max.version ?? 0) + 1, createdById: actor.id } });
      } else {
        await tx.vendorReviewQuestion.deleteMany({ where: { versionId: draft.id } });
      }
      if (questions.length > 0) {
        await tx.vendorReviewQuestion.createMany({ data: questions.map((question, position) => ({ versionId: draft.id, position, text: question.text, helpText: question.helpText, answerType: question.answerType })) });
      }
      await tx.vendorReviewTemplateVersion.update({ where: { id: draft.id }, data: { updatedAt: new Date() } });
      return { status: 200, version: draft.version };
    });
  } catch (error) {
    // Two Compliance Managers creating the first draft at once: the unique keys let one win.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return refuse(409, "Someone else just started a draft: reload and try again");
    throw error;
  }
}

/** Publishes the draft as the next version: it is frozen, and reviews that open from now on use it. */
export async function publishTemplateDraft(actor: Actor): Promise<SubmissionResult<{ version: number }>> {
  if (!canEditReviewTemplate(actor)) return refuse(403, "Only a Compliance Manager can publish the Vendor review questionnaire");
  return prisma.$transaction(async (tx) => {
    await lockTemplate(tx);
    const draft = await tx.vendorReviewTemplateVersion.findFirst({ where: { publishedAt: null }, include: { questions: { orderBy: { position: "asc" } } } });
    if (!draft) return refuse(409, "There is no draft to publish");
    if (draft.questions.length === 0) return refuse(400, "Add at least one question before publishing");
    const latest = await tx.vendorReviewTemplateVersion.findFirst({ where: { publishedAt: { not: null } }, orderBy: { version: "desc" }, include: { questions: { orderBy: { position: "asc" } } } });
    const same =
      latest !== null &&
      latest.questions.length === draft.questions.length &&
      latest.questions.every((question, index) => {
        const other = draft.questions[index];
        return question.text === other.text && question.helpText === other.helpText && question.answerType === other.answerType;
      });
    if (same) return refuse(409, `The draft is the same as version ${latest.version}: change it first`);
    await tx.vendorReviewTemplateVersion.update({ where: { id: draft.id }, data: { publishedAt: new Date(), publishedById: actor.id } });
    return { status: 200, version: draft.version };
  });
}

/** Deletes the draft; published versions are never deleted. */
export async function discardTemplateDraft(actor: Actor): Promise<SubmissionResult> {
  if (!canEditReviewTemplate(actor)) return refuse(403, "Only a Compliance Manager can discard the draft");
  return prisma.$transaction(async (tx) => {
    await lockTemplate(tx);
    const { count } = await tx.vendorReviewTemplateVersion.deleteMany({ where: { publishedAt: null } });
    return count === 0 ? refuse(409, "There is no draft to discard") : { status: 200 };
  });
}
