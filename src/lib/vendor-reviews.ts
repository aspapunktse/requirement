import { Prisma, type UserRole, type VendorReviewHistoryKind } from "@prisma/client";
import { SYSTEM_ACTOR } from "@/lib/change-events";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { openFollowUpsOfVendor, type FollowUpView } from "@/lib/vendor-review-follow-ups";
import {
  addDays,
  canManageVendorReviews,
  canSeeVendorReviews,
  canSetCritical,
  DECISION_LABEL,
  formatDate,
  hasOpened,
  isEligibleReviewer,
  isOverdue,
  nextDueDateAfter,
  REVIEW_OPENS_DAYS_BEFORE,
  seriesDate,
  unavailablePeople,
  utcToday,
} from "@/lib/vendor-review-rules";

/**
 * Vendor reviews (#568, slice 2 of #549): the Critical flag, the review programme (relationship owner, reviewer, first due date),
 * the review record and its yearly schedule. The questionnaire, evidence and scope (#569) and the decision (#570) come later.
 *
 * Every write and its history row commit in one transaction, every query on `tx`. A Vendor's row is the lock for everything here
 * (the Critical flag, the programme, the nightly job), taken `FOR UPDATE` first, so two writers or two nightly runs never
 * interleave. No write here touches a System or writes a Change Event: a review programme is not a System record. The history of
 * the Critical flag goes to `VendorChange` (everyone who opens the Vendor sees it); everything about the programme goes to
 * `VendorReviewHistory`, which only the people who see the programme read.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;

export type VendorReviewResult<T = object> = ({ status: 200 } & T) | { status: 400 | 404 | 409; error: string };

const refuse = (status: 400 | 404 | 409, error: string): { status: 400 | 404 | 409; error: string } => ({ status, error });

/** Locks the Vendor row; null when there is none. */
export async function lockVendor(tx: Db, vendorId: string) {
  const rows = await tx.$queryRaw<{ id: string; name: string; critical: boolean; retiredAt: Date | null }[]>`
    SELECT "id", "name", "critical", "retiredAt" FROM "Vendor" WHERE "id" = ${vendorId} FOR UPDATE`;
  return rows[0] ?? null;
}

export async function writeHistory(
  tx: Db,
  entry: { vendorId: string; reviewId?: string | null; kind: VendorReviewHistoryKind; detail: string; reason?: string | null; actorId: string; systemId?: string | null },
) {
  await tx.vendorReviewHistory.create({
    data: { vendorId: entry.vendorId, reviewId: entry.reviewId ?? null, kind: entry.kind, detail: entry.detail, reason: entry.reason ?? null, actorId: entry.actorId, systemId: entry.systemId ?? null },
  });
}

const nameOf = async (tx: Db, id: string) => (await tx.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? "Unknown user";

// ---- The Critical flag ----

/**
 * Marks a Vendor Critical or clears the mark (Admin or Compliance Manager; the route checks), with a reason, recorded in the
 * Vendor history. Asking for the state it already has is a 409. Clearing is refused (409) while the schedule is running or a
 * review is open: only a Critical Vendor can have a review schedule, so stop the schedule first.
 */
export async function setVendorCritical(actor: Actor, vendorId: string, critical: boolean, reason: string): Promise<VendorReviewResult<{ critical: boolean }>> {
  return prisma.$transaction(async (tx) => {
    const vendor = await lockVendor(tx, vendorId);
    if (!vendor) return refuse(404, "Vendor not found");
    if (vendor.critical === critical) return refuse(409, critical ? "The Vendor is already Critical" : "The Vendor is not Critical");
    if (!critical) {
      const programme = await tx.vendorReviewProgramme.findUnique({ where: { vendorId }, select: { stoppedAt: true } });
      const open = await tx.vendorReview.count({ where: { vendorId, state: "OPEN" } });
      if ((programme && programme.stoppedAt === null) || open > 0) {
        return refuse(409, "Stop the review schedule before clearing Critical: only a Critical Vendor can have one");
      }
    }
    await tx.vendor.update({ where: { id: vendorId }, data: { critical } });
    await tx.vendorChange.create({
      data: { vendorId, kind: critical ? "CRITICAL_SET" : "CRITICAL_CLEARED", detail: `${critical ? "Marked Critical" : "Cleared the Critical mark"}: ${reason}`, actorId: actor.id },
    });
    return { status: 200, critical };
  });
}

// ---- The programme ----

/**
 * The first date of the series anchored on `first` (12 months apart, month-end clamped) from step `fromStep` on that has no review
 * row for this Vendor yet, so a restarted or stale schedule never aims at a date the unique key on (Vendor, due date) refuses.
 */
async function nextUnusedSeriesDate(tx: Db, vendorId: string, first: Date, fromStep = 0): Promise<Date> {
  const used = new Set((await tx.vendorReview.findMany({ where: { vendorId }, select: { dueDate: true } })).map((review) => review.dueDate.getTime()));
  let step = fromStep;
  while (used.has(seriesDate(first, step).getTime())) step += 1;
  return seriesDate(first, step);
}

type ProgrammeInput = { ownerId: string; reviewerId: string; firstDueDate: Date; reason: string };

/** Checks the owner (any active User) and the reviewer (an active Compliance Manager other than the owner); null when fine. */
async function checkPeople(tx: Db, ownerId: string, reviewerId: string, changed: { owner: boolean; reviewer: boolean }) {
  if (ownerId === reviewerId) return refuse(400, "The reviewer must be someone other than the relationship owner");
  if (changed.owner) {
    const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { deactivatedAt: true } });
    if (!owner || owner.deactivatedAt !== null) return refuse(400, "The relationship owner must be an active User");
  }
  if (changed.reviewer) {
    const reviewer = await tx.user.findUnique({ where: { id: reviewerId }, select: { id: true, role: true, deactivatedAt: true } });
    if (!reviewer || !isEligibleReviewer(reviewer)) return refuse(400, "The reviewer must be an active Compliance Manager");
  }
  return null;
}

/**
 * Sets the review programme of a Critical Vendor (Compliance Manager; the route checks): the relationship owner, the reviewer and
 * the first due date, with a reason. It also restarts a stopped schedule. Refused, nothing written: an unknown Vendor (404), a
 * Vendor that is not Critical or is retired, or a review that is open (409, reassign instead), an owner who is not an active User
 * or a reviewer who is not an active Compliance Manager other than the owner (400).
 */
export async function setReviewProgramme(actor: Actor, vendorId: string, input: ProgrammeInput): Promise<VendorReviewResult> {
  return prisma.$transaction(async (tx) => {
    const vendor = await lockVendor(tx, vendorId);
    if (!vendor) return refuse(404, "Vendor not found");
    if (!vendor.critical) return refuse(409, "Only a Critical Vendor can have a review schedule");
    if (vendor.retiredAt !== null) return refuse(409, "A retired Vendor can't have a review schedule");
    const existing = await tx.vendorReviewProgramme.findUnique({ where: { vendorId } });
    if (existing && existing.stoppedAt === null && (await tx.vendorReview.count({ where: { vendorId, state: "OPEN" } })) > 0) {
      return refuse(409, "A review is open: reassign the owner or reviewer, or stop the schedule");
    }
    const problem = await checkPeople(tx, input.ownerId, input.reviewerId, { owner: true, reviewer: true });
    if (problem) return problem;

    // Under the Vendor lock: the first series date with no review yet (a restart with the same first due date skips the ended one).
    const nextDueDate = await nextUnusedSeriesDate(tx, vendorId, input.firstDueDate);
    const data = { ownerId: input.ownerId, reviewerId: input.reviewerId, firstDueDate: input.firstDueDate, nextDueDate, stoppedAt: null, stoppedById: null, stoppedReason: null };
    await tx.vendorReviewProgramme.upsert({ where: { vendorId }, create: { vendorId, ...data }, update: data });
    const detail = `${existing ? (existing.stoppedAt ? "Restarted" : "Changed") : "Set"} the review programme: owner ${await nameOf(tx, input.ownerId)}, reviewer ${await nameOf(tx, input.reviewerId)}, first due ${formatDay((input.firstDueDate).toISOString())}, next ${formatDay(nextDueDate.toISOString())}`;
    await writeHistory(tx, { vendorId, kind: "PROGRAMME_SET", detail, reason: input.reason, actorId: actor.id });
    return { status: 200 };
  });
}

/**
 * Reassigns the relationship owner, the reviewer or both (Compliance Manager; the route checks), with a reason. The due date
 * stays; an open review is reassigned with the programme. The new owner must be an active User, the new reviewer an active
 * Compliance Manager, and the two different (400). A reviewer who submitted a revision of the open review is refused too (409): whoever
 * submits can't be the reviewer (#569).
 */
export async function reassignReview(actor: Actor, vendorId: string, input: { ownerId?: string; reviewerId?: string; reason: string }): Promise<VendorReviewResult> {
  return prisma.$transaction(async (tx) => {
    const vendor = await lockVendor(tx, vendorId);
    if (!vendor) return refuse(404, "Vendor not found");
    const programme = await tx.vendorReviewProgramme.findUnique({ where: { vendorId } });
    if (!programme || programme.stoppedAt !== null) return refuse(409, "The Vendor has no running review schedule");
    const ownerId = input.ownerId ?? programme.ownerId;
    const reviewerId = input.reviewerId ?? programme.reviewerId;
    const changed = { owner: ownerId !== programme.ownerId, reviewer: reviewerId !== programme.reviewerId };
    if (!changed.owner && !changed.reviewer) return refuse(409, "Nothing to change: that is already the owner and reviewer");
    const problem = await checkPeople(tx, ownerId, reviewerId, changed);
    if (problem) return problem;
    const open = await tx.vendorReview.findFirst({ where: { vendorId, state: "OPEN" }, select: { id: true } });
    if (open && changed.reviewer && (await tx.vendorReviewRevision.count({ where: { reviewId: open.id, submittedById: reviewerId } })) > 0) {
      return refuse(409, "That person submitted a revision of the open review, so they can't also be its reviewer");
    }

    await tx.vendorReviewProgramme.update({ where: { vendorId }, data: { ownerId, reviewerId } });
    if (open) await tx.vendorReview.update({ where: { id: open.id }, data: { ownerId, reviewerId } });
    const parts: string[] = [];
    if (changed.owner) parts.push(`owner ${await nameOf(tx, programme.ownerId)} to ${await nameOf(tx, ownerId)}`);
    if (changed.reviewer) parts.push(`reviewer ${await nameOf(tx, programme.reviewerId)} to ${await nameOf(tx, reviewerId)}`);
    await writeHistory(tx, { vendorId, reviewId: open?.id, kind: "REASSIGNED", detail: `Reassigned ${parts.join(" and ")}`, reason: input.reason, actorId: actor.id });
    return { status: 200 };
  });
}

/**
 * Stops the schedule (Compliance Manager; the route checks), for a Vendor relationship that has ended: no review opens again, and
 * the open review, if there is one, is ended with the reason. History is kept. Stopping a schedule that is not running is a 409.
 */
export async function stopReviewSchedule(actor: Actor, vendorId: string, reason: string): Promise<VendorReviewResult<{ endedReviewId: string | null }>> {
  return prisma.$transaction(async (tx) => {
    const vendor = await lockVendor(tx, vendorId);
    if (!vendor) return refuse(404, "Vendor not found");
    const programme = await tx.vendorReviewProgramme.findUnique({ where: { vendorId } });
    if (!programme || programme.stoppedAt !== null) return refuse(409, "The Vendor has no running review schedule");
    const now = new Date();
    await tx.vendorReviewProgramme.update({ where: { vendorId }, data: { stoppedAt: now, stoppedById: actor.id, stoppedReason: reason } });
    const open = await tx.vendorReview.findFirst({ where: { vendorId, state: "OPEN" }, select: { id: true, dueDate: true } });
    if (open) {
      await tx.vendorReview.update({ where: { id: open.id }, data: { state: "ENDED", endedAt: now, endedById: actor.id, endedReason: reason } });
      await writeHistory(tx, { vendorId, reviewId: open.id, kind: "REVIEW_ENDED", detail: `Ended the review due ${formatDay((open.dueDate).toISOString())}`, reason, actorId: actor.id });
    }
    await writeHistory(tx, { vendorId, kind: "SCHEDULE_STOPPED", detail: "Stopped the review schedule: no further reviews will open", reason, actorId: actor.id });
    return { status: 200, endedReviewId: open?.id ?? null };
  });
}

// ---- Opening and completing reviews ----

/**
 * Creates the review row for a programme's next due date: the one place a review is made. It captures, in the same transaction, the
 * questionnaire version the review opens with (the latest published one, or none: a review then has no questions) and the scope
 * (every System linked to the Vendor at this moment, whatever its status). The caller holds the Vendor's lock and has checked that no
 * review is open; the unique keys in the database are the backstop.
 */
export async function createVendorReview(tx: Db, programme: { vendorId: string; ownerId: string; reviewerId: string; nextDueDate: Date }, actorId: string) {
  const template = await tx.vendorReviewTemplateVersion.findFirst({ where: { publishedAt: { not: null } }, orderBy: { version: "desc" }, select: { id: true } });
  const systems = await tx.system.findMany({ where: { vendorId: programme.vendorId }, select: { id: true } });
  const review = await tx.vendorReview.create({
    data: { vendorId: programme.vendorId, dueDate: programme.nextDueDate, ownerId: programme.ownerId, reviewerId: programme.reviewerId, templateVersionId: template?.id ?? null },
  });
  if (systems.length > 0) await tx.vendorReviewScope.createMany({ data: systems.map((system) => ({ reviewId: review.id, systemId: system.id, addedById: actorId })) });
  await writeHistory(tx, {
    vendorId: programme.vendorId,
    reviewId: review.id,
    kind: "REVIEW_OPENED",
    detail: `Opened the review due ${formatDay((programme.nextDueDate).toISOString())} with ${systems.length} ${systems.length === 1 ? "System" : "Systems"} in scope`,
    actorId,
  });
  return review;
}

export type OpenReviewsSummary = { programmes: number; opened: number; existing: number; advanced: number; failed: number };

/**
 * The nightly job: opens a review for every running programme of a Critical, active Vendor whose next due date is 30 calendar days
 * away or less and that has no review open. Safe to rerun and to run twice at once: each Vendor is handled under its row lock, a
 * review already open is left alone, and the unique keys on (Vendor, due date) and on the one open review per Vendor refuse a
 * second row that slips through. A Vendor that fails is counted and the rest still run. `options.vendorIds` narrows the job (tests
 * that share a database use it; the cron passes nothing).
 */
export async function openDueVendorReviews(now = new Date(), options: { vendorIds?: string[] } = {}): Promise<OpenReviewsSummary> {
  const today = utcToday(now);
  const due = await prisma.vendorReviewProgramme.findMany({
    where: {
      stoppedAt: null,
      nextDueDate: { lte: addDays(today, REVIEW_OPENS_DAYS_BEFORE) },
      vendor: { critical: true, retiredAt: null },
      ...(options.vendorIds && { vendorId: { in: options.vendorIds } }),
    },
    select: { vendorId: true },
    orderBy: { vendorId: "asc" },
  });
  const summary: OpenReviewsSummary = { programmes: due.length, opened: 0, existing: 0, advanced: 0, failed: 0 };
  for (const { vendorId } of due) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const vendor = await lockVendor(tx, vendorId);
        // Re-read under the lock: it may have been stopped, retired, cleared or reassigned since the list was read.
        const programme = await tx.vendorReviewProgramme.findUnique({ where: { vendorId } });
        if (!vendor || !vendor.critical || vendor.retiredAt !== null || !programme || programme.stoppedAt !== null || !hasOpened(programme.nextDueDate, today)) return "skipped";
        if (await tx.vendorReview.findFirst({ where: { vendorId, state: "OPEN" }, select: { id: true } })) return "existing";
        await createVendorReview(tx, programme, SYSTEM_ACTOR);
        return "opened";
      });
      if (outcome === "opened") summary.opened += 1;
      else if (outcome === "existing") summary.existing += 1;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // Either a concurrent run won the race (a review is open: the goal), or the schedule is stale: it aims at a date that
        // already has a review and none is open, so it would never move on. Advance it to the next unused series date.
        try {
          const advanced = await prisma.$transaction(async (tx) => {
            await lockVendor(tx, vendorId);
            const programme = await tx.vendorReviewProgramme.findUnique({ where: { vendorId } });
            if (!programme || programme.stoppedAt !== null) return false;
            if (await tx.vendorReview.findFirst({ where: { vendorId, state: "OPEN" }, select: { id: true } })) return false;
            const start = Math.max(0, programme.nextDueDate.getUTCFullYear() - programme.firstDueDate.getUTCFullYear());
            let step = start > 0 ? start - 1 : 0;
            while (seriesDate(programme.firstDueDate, step).getTime() < programme.nextDueDate.getTime()) step += 1;
            const used = await tx.vendorReview.findFirst({ where: { vendorId, dueDate: programme.nextDueDate }, select: { id: true } });
            if (!used) return false;
            const nextDueDate = await nextUnusedSeriesDate(tx, vendorId, programme.firstDueDate, step);
            await tx.vendorReviewProgramme.update({ where: { vendorId }, data: { nextDueDate } });
            console.warn("vendor review schedule was stale, advanced", vendorId);
            return true;
          });
          if (advanced) summary.advanced += 1;
          else summary.existing += 1;
        } catch (inner) {
          summary.failed += 1;
          console.error("vendor review advance failed", vendorId, inner);
        }
      } else {
        summary.failed += 1;
        console.error("vendor review opening failed", vendorId, error);
      }
    }
  }
  return summary;
}

export class VendorReviewError extends Error {}

/**
 * Completes an open review and moves the schedule on: the review becomes Completed and the programme's next due date becomes the
 * next future date on the original yearly cycle (strictly after today and after this review's own due date; no catch-up reviews,
 * and an early completion moves to next year, not back to the same date). Called by the decision of #570 inside its transaction,
 * so the decision and the schedule move commit together; `actorId` is that decision's author. Throws `VendorReviewError`, with
 * nothing written, when the review is missing or not open. Every query uses `tx`.
 */
export async function completeVendorReviewCycle(tx: Db, reviewId: string, options: { now?: Date; actorId?: string } = {}): Promise<{ nextDueDate: Date }> {
  const found = await tx.vendorReview.findUnique({ where: { id: reviewId }, select: { vendorId: true } });
  if (!found) throw new VendorReviewError("Vendor review not found");
  await lockVendor(tx, found.vendorId);
  const review = await tx.vendorReview.findUnique({ where: { id: reviewId } });
  if (!review || review.state !== "OPEN") throw new VendorReviewError("The review is not open");
  const programme = await tx.vendorReviewProgramme.findUnique({ where: { vendorId: review.vendorId } });
  if (!programme) throw new VendorReviewError("The Vendor has no review programme");

  const now = options.now ?? new Date();
  const today = utcToday(now);
  const after = today.getTime() > review.dueDate.getTime() ? today : review.dueDate;
  const nextDueDate = nextDueDateAfter(programme.firstDueDate, after);
  await tx.vendorReview.update({ where: { id: reviewId }, data: { state: "COMPLETED", completedAt: now } });
  await tx.vendorReviewProgramme.update({ where: { vendorId: review.vendorId }, data: { nextDueDate } });
  await writeHistory(tx, {
    vendorId: review.vendorId,
    reviewId,
    kind: "REVIEW_COMPLETED",
    detail: `Completed the review due ${formatDay((review.dueDate).toISOString())}; the next is due ${formatDay((nextDueDate).toISOString())}`,
    actorId: options.actorId ?? SYSTEM_ACTOR,
  });
  return { nextDueDate };
}

// ---- Reading ----

type PersonView = { id: string; name: string; deactivated: boolean };

export type VendorReviewView = {
  critical: boolean;
  /** An Admin or Compliance Manager can mark the Vendor Critical or clear it. */
  canSetCritical: boolean;
  /** A Compliance Manager sets the programme, reassigns and stops it. */
  canManage: boolean;
  programme: null | {
    owner: PersonView;
    reviewer: PersonView & { role: UserRole };
    firstDueDate: string;
    nextDueDate: string;
    stoppedAt: string | null;
    stoppedReason: string | null;
    /** Derived: the owner is deactivated, or the reviewer is deactivated or no longer a Compliance Manager. */
    unavailable: { owner: boolean; reviewer: boolean };
  };
  currentReview: null | { id: string; dueDate: string; state: "OPEN" | "OVERDUE"; openedAt: string; submitted: boolean; returned: boolean };
  /**
   * The summary of the review programme (#570), for the same readers as the rest of this view: the last decided review, the next
   * due date and the open follow-ups. It has no count of Systems or evidence and no hint of a Risk the reader can't read, so
   * nothing restricted can be inferred from it.
   */
  summary: {
    lastDecision: null | { reviewId: string; date: string; decision: string; label: string };
    nextDueDate: string | null;
    openFollowUps: FollowUpView[];
  };
  history: { id: string; kind: VendorReviewHistoryKind; detail: string; reason: string | null; who: string; at: string }[];
  /** For a Compliance Manager's forms: active Users (owner) and active Compliance Managers (reviewer). Null for everyone else. */
  people: { id: string; name: string; role: UserRole }[] | null;
  retired: boolean;
};

export type VendorReviewRead = { status: 200; view: VendorReviewView } | { status: 403 | 404; error: string };

/**
 * The review programme and review state of a Vendor, read in one snapshot, for the people allowed to see it (Admins, Compliance
 * Managers, the named owner and reviewer). Anyone else gets a 403 and nothing about the Vendor's reviews, not even whether it is
 * Critical.
 */
export async function getVendorReviewView(user: Actor, vendorId: string, now = new Date()): Promise<VendorReviewRead> {
  return prisma.$transaction(async (tx) => {
    const vendor = await tx.vendor.findUnique({ where: { id: vendorId }, select: { id: true, critical: true, retiredAt: true } });
    if (!vendor) return { status: 404, error: "Vendor not found" };
    const programme = await tx.vendorReviewProgramme.findUnique({
      where: { vendorId },
      include: { owner: { select: { id: true, name: true, deactivatedAt: true } }, reviewer: { select: { id: true, name: true, role: true, deactivatedAt: true } } },
    });
    if (!canSeeVendorReviews(user, programme)) return { status: 403, error: "You can't see this Vendor's reviews" };

    const open = await tx.vendorReview.findFirst({ where: { vendorId, state: "OPEN" } });
    const lastDecided = await tx.vendorReview.findFirst({ where: { vendorId, decision: { not: null } }, orderBy: [{ decidedAt: "desc" }, { id: "desc" }], select: { id: true, decision: true, decidedAt: true } });
    const openFollowUps = await openFollowUpsOfVendor(tx, user, vendorId, undefined, now);
    const today = utcToday(now);
    const allHistory = await tx.vendorReviewHistory.findMany({ where: { vendorId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 });
    // A scope change names a System: only a reader who can read that System is shown it.
    const scopeSystemIds = [...new Set(allHistory.map((entry) => entry.systemId).filter((id): id is string => id !== null))];
    const readable = new Set(
      scopeSystemIds.length === 0 ? [] : (await tx.system.findMany({ where: { AND: [await visibleSystemsWhere(user, tx), { id: { in: scopeSystemIds } }] }, select: { id: true } })).map((system) => system.id),
    );
    const history = allHistory.filter((entry) => entry.systemId === null || readable.has(entry.systemId));
    const actorIds = [...new Set(history.map((entry) => entry.actorId).filter((id) => id !== SYSTEM_ACTOR))];
    const actors = await tx.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
    const names = new Map(actors.map((actor) => [actor.id, actor.name]));
    const manage = canManageVendorReviews(user);
    const people = manage
      ? await tx.user.findMany({ where: { deactivatedAt: null }, select: { id: true, name: true, role: true }, orderBy: [{ name: "asc" }, { id: "asc" }] })
      : null;
    return {
      status: 200,
      view: {
        critical: vendor.critical,
        canSetCritical: canSetCritical(user),
        canManage: manage,
        retired: vendor.retiredAt !== null,
        programme: programme && {
          owner: { id: programme.owner.id, name: programme.owner.name, deactivated: programme.owner.deactivatedAt !== null },
          reviewer: { id: programme.reviewer.id, name: programme.reviewer.name, deactivated: programme.reviewer.deactivatedAt !== null, role: programme.reviewer.role },
          firstDueDate: formatDate(programme.firstDueDate),
          nextDueDate: formatDate(programme.nextDueDate),
          stoppedAt: programme.stoppedAt?.toISOString() ?? null,
          stoppedReason: programme.stoppedReason,
          unavailable: unavailablePeople(programme.owner, programme.reviewer),
        },
        currentReview: open && { id: open.id, dueDate: formatDate(open.dueDate), state: isOverdue(open.dueDate, today) ? "OVERDUE" : "OPEN", openedAt: open.openedAt.toISOString(), submitted: open.submittedAt !== null, returned: open.returnedAt !== null },
        summary: {
          lastDecision: lastDecided && lastDecided.decision && lastDecided.decidedAt ? { reviewId: lastDecided.id, date: formatDate(lastDecided.decidedAt), decision: lastDecided.decision, label: DECISION_LABEL[lastDecided.decision] } : null,
          nextDueDate: programme && programme.stoppedAt === null ? formatDate(programme.nextDueDate) : null,
          openFollowUps,
        },
        history: history.map((entry) => ({
          id: entry.id,
          kind: entry.kind,
          detail: entry.detail,
          reason: entry.reason,
          who: entry.actorId === SYSTEM_ACTOR ? "The nightly job" : (names.get(entry.actorId) ?? "Unknown user"),
          at: entry.createdAt.toISOString(),
        })),
        people,
      },
    };
  }, READ_SNAPSHOT);
}
