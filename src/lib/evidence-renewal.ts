import { Prisma, type EvidenceRenewalHistoryKind, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { closedRefusalText } from "@/lib/system-closed";
import { ensureAssessment } from "@/lib/status-history";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { formatDate, utcToday } from "@/lib/vendor-review-rules";
import { cannotScheduleNext, endOpenRenewalRequest, NON_FINAL_REQUEST } from "@/lib/evidence-renewal-schedule";
import { fullyInheritedFrom, renewalIneligibleReason } from "@/lib/evidence-renewal-eligibility";
import { loadLastAccepted, loadRevisionViews } from "@/lib/evidence-renewal-revisions";
import {
  canManageEvidenceRenewal,
  isEligibleRenewalReviewer,
  renewalProblems,
  RENEWAL_MODE_LABEL,
  type RenewalProblem,
  renewalIsOverdue,
  type RenewalMode,
  type RenewalRequestState,
  type RenewalView,
} from "@/lib/evidence-renewal-rules";

/**
 * Evidence renewal setup per target (#576, slice 1 of #548): reading it, and enabling, editing, disabling and reassigning it.
 * A target is a System's Control Assessment (`SYSTEM`) or an Organization Control Implementation (`ORGANIZATION`).
 *
 * Every write and its history row commit in one transaction, every query on `tx`. The target's row (the Assessment, or the
 * implementation) is locked `FOR UPDATE` first, so two writers never interleave; a refusal throws inside the transaction, which
 * also rolls back an Assessment or implementation row made on the way, so a refused write leaves nothing behind. Nothing here
 * writes a Change Event or touches any status, score, gate, Review Step or finding: renewal setup is not a System record.
 * The owner is never stored: it is read live (`System.ownerId`, `Control.ownerId`).
 */

export type RenewalTarget = { kind: "SYSTEM"; systemId: string; controlId: string } | { kind: "ORGANIZATION"; controlId: string };

export type Actor = { id: string; role: UserRole };
export type Db = Prisma.TransactionClient;
export type RenewalResult<T = object> = ({ status: 200 } & T) | { status: 400 | 403 | 404 | 409; error: string };

export class Refusal extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

/** Runs `work` in one transaction; a `Refusal` thrown inside rolls everything back and becomes the refusal result. */
export async function write<T extends object>(work: (tx: Db) => Promise<T>): Promise<RenewalResult<T>> {
  try {
    return { status: 200, ...(await prisma.$transaction(work)) };
  } catch (error) {
    if (error instanceof Refusal) return { status: error.status, error: error.message };
    // Two first-time enables at once: the loser hits the unique key on the target.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: 409, error: "Renewal was just set up on this target by someone else" };
    }
    throw error;
  }
}

export type Owner = { id: string; name: string; deactivatedAt: Date | null } | null;

/** The target's current owner and whether the target is closed, read on `db`. Throws a 404 Refusal when the System or Control is gone. */
export async function readOwner(db: Db, target: RenewalTarget): Promise<{ owner: Owner; closed: string | null }> {
  if (target.kind === "SYSTEM") {
    const system = await db.system.findUnique({
      where: { id: target.systemId },
      select: { status: true, evaluationClosedAt: true, owner: { select: { id: true, name: true, deactivatedAt: true } } },
    });
    if (!system) throw new Refusal(404, "System not found");
    return { owner: system.owner, closed: system.evaluationClosedAt ? closedRefusalText(system.status) : null };
  }
  const control = await db.control.findUnique({
    where: { id: target.controlId },
    select: { applicability: true, owner: { select: { id: true, name: true, deactivatedAt: true } } },
  });
  if (!control || control.applicability === "PER_SYSTEM") throw new Refusal(404, "Organizational or Both Control not found");
  return { owner: control.owner, closed: null };
}

const SETUP_INCLUDE = {
  reviewer: { select: { id: true, name: true, role: true, deactivatedAt: true } },
} satisfies Prisma.EvidenceRenewalSetupInclude;

/** The existing setup of the target (no row is made), or null. */
export async function findSetup(db: Db, target: RenewalTarget) {
  if (target.kind === "SYSTEM") {
    return db.evidenceRenewalSetup.findFirst({
      where: { controlAssessment: { systemId: target.systemId, controlId: target.controlId } },
      include: SETUP_INCLUDE,
    });
  }
  return db.evidenceRenewalSetup.findFirst({
    where: { implementation: { controlId: target.controlId } },
    include: SETUP_INCLUDE,
  });
}

/** Makes sure the target's row exists (an untouched Assessment, or a Not Started implementation) and locks it; returns its id. */
async function lockTarget(db: Db, target: RenewalTarget, actorId: string): Promise<string> {
  if (target.kind === "SYSTEM") {
    const assessment = await ensureAssessment(db, { systemId: target.systemId, controlId: target.controlId }, actorId);
    await db.$queryRaw`SELECT "id" FROM "ControlAssessment" WHERE "id" = ${assessment.id} FOR UPDATE`;
    return assessment.id;
  }
  const implementation = await db.organizationControlImplementation.upsert({
    where: { controlId: target.controlId },
    create: { controlId: target.controlId },
    update: {},
    select: { id: true },
  });
  await db.$queryRaw`SELECT "id" FROM "OrganizationControlImplementation" WHERE "id" = ${implementation.id} FOR UPDATE`;
  return implementation.id;
}

const targetKey = (target: RenewalTarget, targetId: string) =>
  target.kind === "SYSTEM" ? { controlAssessmentId: targetId } : { organizationControlImplementationId: targetId };

const nameOf = async (db: Db, id: string) => (await db.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? "Unknown user";

/** A reviewer who is an active Compliance Manager and not the owner; throws a 400 Refusal otherwise. */
async function checkReviewer(db: Db, reviewerId: string, owner: Owner) {
  const reviewer = await db.user.findUnique({ where: { id: reviewerId }, select: { id: true, role: true, deactivatedAt: true } });
  if (!reviewer || !isEligibleRenewalReviewer(reviewer)) throw new Refusal(400, "The reviewer must be an active Compliance Manager");
  if (owner && owner.id === reviewerId) throw new Refusal(400, "The reviewer must be someone other than the owner of the work");
}

type SetupInput = { reviewerId: string; mode: RenewalMode; cadenceMonths?: number | null; firstDueDate: Date; allowAttestationOnly: boolean; reason: string | null };

const describeSetup = (reviewerName: string, input: SetupInput) =>
  `reviewer ${reviewerName}, ${input.mode === "CADENCE" ? `every ${input.cadenceMonths} ${input.cadenceMonths === 1 ? "month" : "months"}` : RENEWAL_MODE_LABEL.EXPIRY.toLowerCase()}, first due ${formatDay(input.firstDueDate.toISOString())}, attestation alone ${input.allowAttestationOnly ? "allowed" : "not allowed"}`;

async function addHistory(db: Db, setupId: string, kind: EvidenceRenewalHistoryKind, detail: string, reason: string | null, actorId: string) {
  await db.evidenceRenewalHistory.create({ data: { setupId, kind, detail, reason, actorId } });
}

/**
 * Enables renewal on a target, re-enables a disabled setup, or edits an enabled one (Compliance Manager; the route checks), in
 * one write. An existing setup keeps its reviewer here: changing the reviewer is a reassignment with a reason (400). Refused
 * with nothing written: a closed System (409), a reviewer who isn't an active Compliance Manager or is the owner (400), an edit
 * that changes nothing (409). A target with no owner can be set up: Compliance Managers get a task for it.
 */
export async function saveRenewalSetup(actor: Actor, target: RenewalTarget, input: SetupInput): Promise<RenewalResult> {
  return write(async (tx) => {
    const { owner, closed } = await readOwner(tx, target);
    if (closed) throw new Refusal(409, closed);
    const targetId = await lockTarget(tx, target, actor.id);
    // Renewal is requested from the source of fully inherited coverage, not from the dependent (#579).
    const inheritedFrom = target.kind === "SYSTEM" ? await fullyInheritedFrom(tx, target.systemId, target.controlId) : null;
    if (inheritedFrom) throw new Refusal(409, `This Control's Evidence is inherited from ${inheritedFrom}; set up renewal there`);
    const existing = await findSetup(tx, target);
    if (existing && existing.reviewerId !== input.reviewerId) {
      throw new Refusal(400, "To change the reviewer, reassign it with a reason");
    }
    if (!existing || !existing.enabled || existing.reviewerId !== input.reviewerId) await checkReviewer(tx, input.reviewerId, owner);
    const data = {
      enabled: true,
      reviewerId: input.reviewerId,
      mode: input.mode,
      cadenceMonths: input.mode === "CADENCE" ? (input.cadenceMonths ?? null) : null,
      firstDueDate: input.firstDueDate,
      allowAttestationOnly: input.allowAttestationOnly,
    };
    const reviewerName = await nameOf(tx, input.reviewerId);
    if (!existing) {
      const created = await tx.evidenceRenewalSetup.create({ data: { ...targetKey(target, targetId), ...data } });
      await addHistory(tx, created.id, "ENABLED", `Enabled renewal: ${describeSetup(reviewerName, input)}`, input.reason, actor.id);
      return {};
    }
    const unchanged =
      existing.enabled &&
      existing.mode === data.mode &&
      existing.cadenceMonths === data.cadenceMonths &&
      formatDate(existing.firstDueDate) === formatDate(input.firstDueDate) &&
      existing.allowAttestationOnly === data.allowAttestationOnly;
    if (unchanged) throw new Refusal(409, "Nothing to change: the setup is already like that");
    await tx.evidenceRenewalSetup.update({ where: { id: existing.id }, data });
    await addHistory(
      tx,
      existing.id,
      existing.enabled ? "UPDATED" : "RE_ENABLED",
      `${existing.enabled ? "Changed the setup" : "Re-enabled renewal"}: ${describeSetup(reviewerName, input)}`,
      input.reason,
      actor.id,
    );
    return {};
  });
}

/**
 * Disables renewal on a target (Compliance Manager; the route checks), with a required reason. The setup and its history stay.
 * 404 when the target has no setup, 409 when it is already disabled or the System is closed.
 */
export async function disableRenewal(actor: Actor, target: RenewalTarget, reason: string): Promise<RenewalResult> {
  return write(async (tx) => {
    const { closed } = await readOwner(tx, target);
    if (closed) throw new Refusal(409, closed);
    const existing = await findSetup(tx, target);
    if (!existing) throw new Refusal(404, "Renewal is not set up on this target");
    // Re-read under the target's lock so two disables never both write.
    await lockTarget(tx, target, actor.id);
    const locked = await findSetup(tx, target);
    if (!locked || !locked.enabled) throw new Refusal(409, "Renewal is already disabled on this target");
    await tx.evidenceRenewalSetup.update({ where: { id: locked.id }, data: { enabled: false } });
    // The open request ends with the disable's reason, in the same transaction (#577).
    const endedDue = await endOpenRenewalRequest(tx, locked.id, reason);
    await addHistory(tx, locked.id, "DISABLED", endedDue ? `Disabled renewal; ended the request due ${formatDay(endedDue.toISOString())}` : "Disabled renewal", reason, actor.id);
    return {};
  });
}

/**
 * Names a new reviewer (Compliance Manager; the route checks), with a required reason, recorded in the history. The new reviewer
 * must be an active Compliance Manager other than the owner (400); the same person is a 409; a target with no setup is a 404.
 */
export async function reassignRenewalReviewer(actor: Actor, target: RenewalTarget, reviewerId: string, reason: string): Promise<RenewalResult> {
  return write(async (tx) => {
    const { owner, closed } = await readOwner(tx, target);
    if (closed) throw new Refusal(409, closed);
    if (!(await findSetup(tx, target))) throw new Refusal(404, "Renewal is not set up on this target");
    await lockTarget(tx, target, actor.id);
    const existing = await findSetup(tx, target);
    if (!existing) throw new Refusal(404, "Renewal is not set up on this target");
    if (existing.reviewerId === reviewerId) throw new Refusal(409, "Nothing to change: that is already the reviewer");
    await checkReviewer(tx, reviewerId, owner);
    await tx.evidenceRenewalSetup.update({ where: { id: existing.id }, data: { reviewerId } });
    await addHistory(tx, existing.id, "REASSIGNED", `Reassigned the reviewer from ${existing.reviewer.name} to ${await nameOf(tx, reviewerId)}`, reason, actor.id);
    return {};
  });
}

/**
 * What the Renewal card shows for one target, read in one snapshot. The setup and the owner are readable by everyone who can see
 * the target (the route checks that); the history only by Compliance Managers and Admins; the reviewer choices only by someone
 * who can manage. A target that has never been set up reads as `setup: null`, and no row is made.
 */
export async function loadRenewalView(user: Actor, target: RenewalTarget): Promise<RenewalResult<{ view: RenewalView }>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const { owner, closed } = await readOwner(tx, target);
      const setup = await findSetup(tx, target);
      const canManage = canManageEvidenceRenewal(user) && closed === null;
      const showHistory = user.role === "COMPLIANCE_MANAGER" || user.role === "ADMIN";
      const history =
        setup && showHistory
          ? await tx.evidenceRenewalHistory.findMany({ where: { setupId: setup.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50 })
          : [];
      const actorIds = [...new Set(history.map((entry) => entry.actorId))];
      const actors = actorIds.length === 0 ? [] : await tx.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
      const actorName = new Map(actors.map((person) => [person.id, person.name]));
      const reviewers = canManage
        ? await tx.user.findMany({
            where: { role: "COMPLIANCE_MANAGER", deactivatedAt: null, ...(owner && { id: { not: owner.id } }) },
            select: { id: true, name: true },
            orderBy: [{ name: "asc" }, { id: "asc" }],
          })
        : [];
      const open = setup ? await tx.evidenceRenewalRequest.findFirst({ where: { setupId: setup.id, state: NON_FINAL_REQUEST }, select: { id: true, state: true, dueDate: true, pausedAt: true, pauseReason: true } }) : null;
      const problems: RenewalProblem[] = setup?.enabled ? renewalProblems(owner, setup.reviewer) : [];
      const reviewProblems = [...problems]; // what blocks a review: not the scheduling note below
      if (setup?.enabled && canManage && (await cannotScheduleNext(tx, setup.id))) problems.push("NO_NEXT_DUE_DATE");
      // The pending submission's content is for the people who work on it: the owner, the named reviewer, Compliance Managers and Admins.
      const sees = showHistory || (owner !== null && owner.id === user.id) || (setup !== null && setup.reviewerId === user.id);
      const revisions = open && sees ? await loadRevisionViews(tx, open.id) : [];
      const openState = open ? (open.state as RenewalRequestState) : null;
      const latest = revisions[revisions.length - 1];
      const canSubmit = setup?.enabled === true && closed === null && owner !== null && owner.id === user.id && owner.deactivatedAt === null && (openState === "OPEN" || openState === "RETURNED");
      const canReview =
        setup?.enabled === true &&
        closed === null &&
        openState === "AWAITING_REVIEW" &&
        setup.reviewerId === user.id &&
        isEligibleRenewalReviewer(setup.reviewer) &&
        !reviewProblems.includes("REVIEWER_IS_OWNER") &&
        (owner === null || owner.id !== user.id) &&
        latest !== undefined &&
        latest.decision === null &&
        latest.submittedById !== user.id;
      const lastAccepted = setup ? await loadLastAccepted(tx, setup.id) : null;
      // An enabled setup says why it is paused; a target with no enabled setup says where renewal is requested instead (#579).
      const inheritedFrom = !setup?.enabled && !closed && target.kind === "SYSTEM" ? await fullyInheritedFrom(tx, target.systemId, target.controlId) : null;
      const ineligibleReason = setup?.enabled ? await renewalIneligibleReason(tx, setup) : inheritedFrom && `Fully inherited from ${inheritedFrom}: renewal is requested there`;
      const view: RenewalView = {
        canManage,
        readOnlyReason: closed,
        setup: setup && {
          enabled: setup.enabled,
          reviewer: { id: setup.reviewer.id, name: setup.reviewer.name },
          mode: setup.mode,
          cadenceMonths: setup.cadenceMonths,
          firstDueDate: formatDate(setup.firstDueDate),
          allowAttestationOnly: setup.allowAttestationOnly,
        },
        owner: owner && { id: owner.id, name: owner.name, deactivated: owner.deactivatedAt !== null },
        request: open && {
          id: open.id,
          state: open.state as RenewalRequestState,
          dueDate: formatDate(open.dueDate),
          overdue: open.state !== "PAUSED" && renewalIsOverdue(open.dueDate, utcToday(new Date())),
          paused: open.state === "PAUSED" ? { reason: open.pauseReason ?? "Paused", since: open.pausedAt?.toISOString() ?? null } : null,
          revisions,
        },
        ineligibleReason,
        canSubmit,
        canReview,
        lastAccepted,
        problems,
        history: history.map((entry) => ({
          at: entry.createdAt.toISOString(),
          by: actorName.get(entry.actorId) ?? "Unknown user",
          kind: entry.kind,
          detail: entry.detail,
          reason: entry.reason,
        })),
        reviewers,
      };
      return { status: 200 as const, view };
    }, READ_SNAPSHOT);
  } catch (error) {
    if (error instanceof Refusal) return { status: error.status, error: error.message };
    throw error;
  }
}
