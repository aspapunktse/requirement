import { Prisma, type UserRole, type WaiverApprovalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { getApplicableControls } from "@/lib/control-assessments";
import { closedRefusalText } from "@/lib/system-closed";
import { lockSystem } from "@/lib/system-lock";
import { getSystemClassification, getVisibleSystem } from "@/lib/system-visibility";
import {
  approvedTerm,
  canDecideWaiverApproval,
  canRequestWaiverApproval,
  canRevokeWaiverApproval,
  canWithdrawWaiverApproval,
  WAIVER_END_CAUSE_LABEL,
  maxApprovedExpiry,
  parseCalendarDate,
  requestedExpiryProblem,
  utcCalendarDay,
  waiverIsCurrent,
  waiverState,
  type RequestWaiverApprovalInput,
} from "@/lib/waiver-approval-rules";

/**
 * Waiver Approvals (#603, #604, #605; slices 1 to 3 of #550): the request, the decision, the term, the renewal, withdrawal and revocation (scope loss and System close are in `waiver-approval-scope.ts`). The rules are in `waiver-approval-rules.ts`; this module
 * reads and writes them. Nothing here writes a Control Assessment status or touches Framework scoring, Risk, a staged gate, ATO or
 * Change Review: the record stands beside the Assessment's Waived status.
 *
 * Both writes run in one READ COMMITTED transaction that first takes the System's row lock (`lockSystem`), so requests and decisions
 * on one System go one after another, and every query in it uses `tx`. The database backs that up: a partial unique index allows one
 * PENDING row and one APPROVED row per System and Control, so a race the lock somehow missed fails instead of writing a second row.
 */

type Actor = { id: string; role: UserRole };
type VisibleSystem = NonNullable<Awaited<ReturnType<typeof getVisibleSystem>>>;

export type WaiverResult<T> = { ok: true; value: T } | { ok: false; status: 400 | 403 | 404 | 409; error: string };

/** Thrown inside a transaction to roll it back with a refusal. */
class Refusal extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

function refused<T>(error: unknown): WaiverResult<T> {
  if (error instanceof Refusal) return { ok: false, status: error.status, error: error.message };
  // The partial unique indexes: a second pending or approved row for one System and Control, however the race went.
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { ok: false, status: 409, error: "This Control already has a pending request or a current approval" };
  }
  throw error;
}

/** Reads the System under the lock and refuses a closed one: the System may have changed since the route read it. */
async function lockedOpenSystem(tx: Prisma.TransactionClient, systemId: string) {
  await lockSystem(tx, systemId);
  const system = await tx.system.findUnique({ where: { id: systemId }, select: { id: true, ownerId: true, status: true, evaluationClosedAt: true } });
  if (!system) throw new Refusal(404, "System not found");
  if (system.evaluationClosedAt) throw new Refusal(409, closedRefusalText(system.status));
  return system;
}

/**
 * Files a request on one applicable Control of `system` for its current owner. Refused (nothing written): not the owner (403); the
 * System is closed (409); the Control doesn't currently apply, or a compensating Control, Risk or Assessment doesn't belong to this
 * System (400); a request is already pending, or a current approval stands (409) unless the request renews it (`renewsId`, #604: the
 * current owner may renew a current approval before it expires; it is a new PENDING row linked to the earlier one, and the earlier
 * term is untouched until the renewal is approved); the expiry is past or beyond 90 days (400).
 * `system` is the route's visible read of it, used for its id only: applicability is decided on the classification (facets, levels,
 * effective Framework Scope) re-read under the System's lock, so a classification change that committed meanwhile counts.
 */
export async function requestWaiverApproval(actor: Actor, system: VisibleSystem, input: RequestWaiverApprovalInput, now = new Date()): Promise<WaiverResult<{ id: string }>> {
  const requestedExpiry = parseCalendarDate(input.requestedExpiry);
  if (!requestedExpiry) return { ok: false, status: 400, error: "The requested expiry must be a calendar date (YYYY-MM-DD)" };
  const expiryProblem = requestedExpiryProblem(requestedExpiry, now);
  if (expiryProblem) return { ok: false, status: 400, error: expiryProblem };
  const compensatingIds = [...new Set(input.compensatingControlIds)];
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockedOpenSystem(tx, system.id);
      if (!canRequestWaiverApproval(actor, locked)) throw new Refusal(403, "Only the System's current owner can request a Waiver Approval");

      const fresh = await getSystemClassification(tx, system.id);
      if (!fresh) throw new Refusal(404, "System not found");
      const applicable = await getApplicableControls(fresh, { controlIds: [input.controlId, ...compensatingIds] }, tx);
      if (!applicable.some((control) => control.id === input.controlId)) throw new Refusal(400, "This Control doesn't currently apply to the System");
      if (compensatingIds.includes(input.controlId)) throw new Refusal(400, "A Control can't compensate for its own waiver");
      if (compensatingIds.some((id) => !applicable.some((control) => control.id === id))) throw new Refusal(400, "Every compensating Control must currently apply to the same System");

      if (input.riskId && !(await tx.risk.findFirst({ where: { id: input.riskId, systemId: system.id }, select: { id: true } }))) {
        throw new Refusal(400, "The linked Risk isn't a Risk of this System");
      }
      if (input.controlAssessmentId) {
        const assessment = await tx.controlAssessment.findFirst({ where: { id: input.controlAssessmentId, systemId: system.id, controlId: input.controlId }, select: { status: true } });
        if (!assessment) throw new Refusal(400, "The linked Assessment isn't this Control's Assessment on this System");
        if (assessment.status !== "WAIVED") throw new Refusal(400, "Only a Waived Assessment can be linked");
      }

      const existing = await tx.waiverApproval.findMany({ where: { systemId: system.id, controlId: input.controlId, status: { in: ["PENDING", "APPROVED"] } }, select: { id: true, status: true, expiresOn: true } });
      if (existing.some((row) => row.status === "PENDING")) throw new Refusal(409, "A request for this Control is already waiting for a decision");
      const current = existing.filter((row) => waiverIsCurrent(row, now));
      if (input.renewsId) {
        // A renewal names the System's current approval of this Control; once that has expired, a fresh request is the way.
        const prior = await tx.waiverApproval.findUnique({ where: { id: input.renewsId }, select: { id: true, systemId: true, controlId: true } });
        if (!prior || prior.systemId !== system.id || prior.controlId !== input.controlId) throw new Refusal(400, "The approval to renew isn't an approval of this Control on this System");
        if (!current.some((row) => row.id === prior.id)) throw new Refusal(409, "That approval is no longer current: request a new Waiver Approval instead");
      } else if (current.length > 0) {
        throw new Refusal(409, "This Control already has a current Waiver Approval: request a renewal of it instead");
      }

      const created = await tx.waiverApproval.create({
        data: {
          systemId: system.id,
          controlId: input.controlId,
          requestedById: actor.id,
          requestedAt: now,
          rationale: input.rationale,
          residualExposure: input.residualExposure,
          requestedExpiry,
          compensatingExplanation: input.compensatingExplanation || null,
          riskId: input.riskId ?? null,
          controlAssessmentId: input.controlAssessmentId ?? null,
          renewsId: input.renewsId ?? null,
          compensatingControls: { create: compensatingIds.map((controlId) => ({ controlId })) },
        },
        select: { id: true },
      });
      return { ok: true as const, value: created };
    });
  } catch (error) {
    return refused(error);
  }
}

/**
 * Records the decision on a pending request. The caller has resolved the System as visible to `actor` (the route 404s otherwise).
 * Refused with nothing written: not eligible (403: the requester, the current owner, or not a Risk Owner or Admin); already decided
 * (409, the loser of a concurrent decision); the System is closed (409); an approval whose requested expiry has already passed (409:
 * reject it, and the owner asks again). An approval takes effect at once and runs through `min(requested expiry, the approver's
 * chosen date, decision day + 90)` (#604): a chosen date after either cap or before the decision day is refused (400), and one that
 * shortens the term needs a `termReason` (400). An earlier APPROVED row of the same System and Control is marked SUPERSEDED in the
 * same transaction: an expired one, or the current one this request renews (it takes effect at once; a rejected or pending renewal
 * leaves the earlier term alone). Any other current approval is a 409.
 */
export async function decideWaiverApproval(
  actor: Actor,
  approvalId: string,
  systemId: string,
  input: { decision: "APPROVE" | "REJECT"; reason: string; expiresOn?: string | null; termReason?: string | null },
  now = new Date(),
): Promise<WaiverResult<{ id: string; status: WaiverApprovalStatus }>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const system = await lockedOpenSystem(tx, systemId);
      const approval = await tx.waiverApproval.findUnique({ where: { id: approvalId }, select: { id: true, systemId: true, controlId: true, status: true, requestedById: true, requestedExpiry: true, renewsId: true } });
      if (!approval || approval.systemId !== systemId) throw new Refusal(404, "Waiver Approval not found");
      if (!canDecideWaiverApproval(actor, approval, system)) throw new Refusal(403, "Only a Risk Owner or an Admin who is neither the requester nor the System's current owner can decide this request");
      if (approval.status !== "PENDING") throw new Refusal(409, "This request has already been decided");

      const approve = input.decision === "APPROVE";
      let term: { expiresOn: Date; reason: string | null } | null = null;
      if (approve) {
        if (approval.requestedExpiry.getTime() < utcCalendarDay(now).getTime()) throw new Refusal(409, "The requested expiry has passed: reject this request, and the owner can ask again");
        const chosen = input.expiresOn ? parseCalendarDate(input.expiresOn) : null;
        if (input.expiresOn && !chosen) throw new Refusal(400, "The approved expiry must be a calendar date (YYYY-MM-DD)");
        const resolved = approvedTerm(approval.requestedExpiry, chosen, now);
        if (!resolved.ok) throw new Refusal(400, resolved.problem);
        const termReason = input.termReason?.trim() || null;
        if (resolved.shortened && !termReason) throw new Refusal(400, "A reason is required for shortening the term");
        term = { expiresOn: resolved.expiresOn, reason: resolved.shortened ? termReason : null };

        const earlier = await tx.waiverApproval.findMany({ where: { systemId, controlId: approval.controlId, status: "APPROVED" }, select: { id: true, status: true, expiresOn: true } });
        // Only the approval this request renews may still be current; it makes way at once, like an expired one (the unique index
        // allows one APPROVED row).
        if (earlier.some((row) => waiverIsCurrent(row, now) && row.id !== approval.renewsId)) throw new Refusal(409, "This Control already has a current Waiver Approval");
        for (const row of earlier) await tx.waiverApproval.update({ where: { id: row.id }, data: { status: "SUPERSEDED", supersededById: approval.id } });
      } else if (input.expiresOn || input.termReason) {
        throw new Refusal(400, "A rejection has no term");
      }
      const status: WaiverApprovalStatus = approve ? "APPROVED" : "REJECTED";
      const claimed = await tx.waiverApproval.updateMany({
        where: { id: approvalId, status: "PENDING" },
        data: { status, decidedById: actor.id, decidedAt: now, decisionReason: input.reason, expiresOn: term?.expiresOn ?? null, termReason: term?.reason ?? null },
      });
      if (claimed.count !== 1) throw new Refusal(409, "This request has already been decided");
      return { ok: true as const, value: { id: approvalId, status } };
    });
  } catch (error) {
    return refused(error);
  }
}

/**
 * Withdraws a pending request (#605). Only the System's current owner (403 for anyone else, the original requester after a handover
 * included), with a written reason (the route validates it). Refused with nothing written: not pending (409: already decided,
 * withdrawn or ended); the System is closed (409, though closing already resolved its pending requests). The decision fields stay null;
 * the row records who withdrew it, when and why. Writes no Assessment status and moves no scoring, Risk, staged gate, ATO or Change Review.
 */
export async function withdrawWaiverApproval(actor: Actor, approvalId: string, systemId: string, reason: string, now = new Date()): Promise<WaiverResult<{ id: string; status: WaiverApprovalStatus }>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const system = await lockedOpenSystem(tx, systemId);
      const approval = await tx.waiverApproval.findUnique({ where: { id: approvalId }, select: { id: true, systemId: true, status: true } });
      if (!approval || approval.systemId !== systemId) throw new Refusal(404, "Waiver Approval not found");
      if (!canWithdrawWaiverApproval(actor, system)) throw new Refusal(403, "Only the System's current owner can withdraw a request");
      if (approval.status !== "PENDING") throw new Refusal(409, "Only a pending request can be withdrawn");
      const claimed = await tx.waiverApproval.updateMany({ where: { id: approvalId, status: "PENDING" }, data: { status: "WITHDRAWN", endedAt: now, endedById: actor.id, endReason: reason } });
      if (claimed.count !== 1) throw new Refusal(409, "Only a pending request can be withdrawn");
      return { ok: true as const, value: { id: approvalId, status: "WITHDRAWN" as const } };
    });
  } catch (error) {
    return refused(error);
  }
}

/**
 * Revokes a current approval (#605): authorization ends at once (the row stops being APPROVED, so it stops being current and its
 * expiry reminder goes), with a written reason. A Risk Owner or an Admin who isn't the System's current owner (403 otherwise; the route
 * refuses a Business Risk Owner by role first). Refused with nothing written: not an approval, or one that already expired, was
 * superseded, revoked or ended (409); the System is closed (409). A renewal still waiting for a decision is left as it is. The decision
 * and term fields stay as they were: history keeps both the decision and its end.
 */
export async function revokeWaiverApproval(actor: Actor, approvalId: string, systemId: string, reason: string, now = new Date()): Promise<WaiverResult<{ id: string; status: WaiverApprovalStatus }>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const system = await lockedOpenSystem(tx, systemId);
      const approval = await tx.waiverApproval.findUnique({ where: { id: approvalId }, select: { id: true, systemId: true, status: true, expiresOn: true } });
      if (!approval || approval.systemId !== systemId) throw new Refusal(404, "Waiver Approval not found");
      if (!canRevokeWaiverApproval(actor, system)) throw new Refusal(403, "Only a Risk Owner or an Admin who isn't the System's current owner can revoke an approval");
      if (!waiverIsCurrent(approval, now)) throw new Refusal(409, "Only a current approval can be revoked");
      const claimed = await tx.waiverApproval.updateMany({ where: { id: approvalId, status: "APPROVED" }, data: { status: "REVOKED", endedAt: now, endedById: actor.id, endReason: reason } });
      if (claimed.count !== 1) throw new Refusal(409, "Only a current approval can be revoked");
      return { ok: true as const, value: { id: approvalId, status: "REVOKED" as const } };
    });
  } catch (error) {
    return refused(error);
  }
}

export const DETAIL_SELECT = {
  id: true,
  systemId: true,
  controlId: true,
  status: true,
  requestedAt: true,
  rationale: true,
  residualExposure: true,
  requestedExpiry: true,
  compensatingExplanation: true,
  decidedAt: true,
  decisionReason: true,
  expiresOn: true,
  termReason: true,
  renewsId: true,
  supersededById: true,
  endedAt: true,
  endReason: true,
  endCause: true,
  requestedById: true,
  requestedBy: { select: { id: true, name: true } },
  decidedBy: { select: { id: true, name: true } },
  endedBy: { select: { id: true, name: true } },
  system: { select: { id: true, name: true, ownerId: true, owner: { select: { name: true } }, evaluationClosedAt: true } },
  control: { select: { id: true, code: true, title: true } },
  risk: { select: { id: true, title: true, systemId: true } },
  controlAssessment: { select: { id: true, status: true } },
  compensatingControls: { select: { control: { select: { id: true, code: true, title: true } } } },
} satisfies Prisma.WaiverApprovalSelect;

export type DetailRow = Prisma.WaiverApprovalGetPayload<{ select: typeof DETAIL_SELECT }>;

/** One Waiver Approval as the page and the API show it, with what the reader may do with it. */
export function toDetail(row: DetailRow, actor: Actor, now: Date) {
  const closed = row.system.evaluationClosedAt !== null;
  return {
    id: row.id,
    status: row.status,
    state: waiverState(row, now),
    system: { id: row.system.id, name: row.system.name, ownerName: row.system.owner.name, closed },
    control: row.control,
    requestedBy: row.requestedBy,
    requestedAt: row.requestedAt.toISOString(),
    rationale: row.rationale,
    residualExposure: row.residualExposure,
    requestedExpiry: row.requestedExpiry.toISOString().slice(0, 10),
    compensatingExplanation: row.compensatingExplanation,
    compensatingControls: row.compensatingControls.map((link) => link.control).sort((a, b) => a.code.localeCompare(b.code)),
    risk: row.risk ? { id: row.risk.id, title: row.risk.title } : null,
    assessmentStatus: row.controlAssessment?.status ?? null,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionReason: row.decisionReason,
    expiresOn: row.expiresOn?.toISOString().slice(0, 10) ?? null,
    termReason: row.termReason,
    renewsId: row.renewsId,
    supersededById: row.supersededById,
    // How it ended (#605): who (null when the system ended it), when and why. The decision above stays as it was.
    endedBy: row.endedBy,
    endedAt: row.endedAt?.toISOString() ?? null,
    endReason: row.endReason,
    endCause: row.endCause,
    endCauseLabel: row.endCause ? WAIVER_END_CAUSE_LABEL[row.endCause] : null,
    // For a pending request: the latest expiry the approver may choose today (the requested date or 90 days from now, whichever is sooner).
    maxExpiry: row.status === "PENDING" ? maxApprovedExpiry(row.requestedExpiry, now).toISOString().slice(0, 10) : null,
    // May the reader file a request or a renewal on this Control now (#606): the System's current owner, on an open System. Whether a
    // request is already pending or a current approval stands is the server's call when the request arrives.
    canRequest: !closed && canRequestWaiverApproval(actor, row.system),
    canDecide: row.status === "PENDING" && !closed && canDecideWaiverApproval(actor, row, row.system),
    canWithdraw: row.status === "PENDING" && !closed && canWithdrawWaiverApproval(actor, row.system),
    canRevoke: waiverIsCurrent(row, now) && !closed && canRevokeWaiverApproval(actor, row.system),
  };
}

export type WaiverApprovalDetail = ReturnType<typeof toDetail>;

/** One Waiver Approval, or null when it doesn't exist or its System isn't visible to `actor` (the two are alike, so existence isn't leaked). */
export async function getWaiverApproval(actor: Actor, id: string, now = new Date()): Promise<WaiverApprovalDetail | null> {
  const row = await prisma.waiverApproval.findUnique({ where: { id }, select: DETAIL_SELECT });
  if (!row || !(await getVisibleSystem(actor, row.systemId))) return null;
  return toDetail(row, actor, now);
}

/** The Waiver Approvals of one System, newest first, optionally of one Control. The caller has already resolved the System as visible. */
export async function listWaiverApprovals(
  actor: Actor,
  systemId: string,
  controlId?: string,
  now = new Date(),
  // Pass a transaction client to read in the caller's snapshot.
  db: Pick<Prisma.TransactionClient, "waiverApproval"> = prisma,
): Promise<WaiverApprovalDetail[]> {
  const rows = await db.waiverApproval.findMany({
    where: { systemId, ...(controlId && { controlId }) },
    select: DETAIL_SELECT,
    orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
  });
  return rows.map((row) => toDetail(row, actor, now));
}

/** What the owner's request form offers for one Control: the other applicable Controls, the System's Risks, and whether its Assessment is Waived. */
export async function getWaiverRequestOptions(
  system: VisibleSystem,
  controlId: string,
  // Pass a transaction client to read in the caller's snapshot; without one it opens its own RepeatableRead snapshot.
  tx?: Prisma.TransactionClient,
  now = new Date(),
) {
  const run = async (tx: Prisma.TransactionClient) => {
    const applicable = await getApplicableControls(system, {}, tx);
    if (!applicable.some((control) => control.id === controlId)) return null;
    const [risks, assessment, open, approved] = await Promise.all([
      tx.risk.findMany({ where: { systemId: system.id }, select: { id: true, title: true }, orderBy: { createdAt: "desc" } }),
      tx.controlAssessment.findUnique({ where: { systemId_controlId: { systemId: system.id, controlId } }, select: { id: true, status: true } }),
      tx.waiverApproval.findFirst({ where: { systemId: system.id, controlId, status: "PENDING" }, select: { id: true } }),
      tx.waiverApproval.findMany({ where: { systemId: system.id, controlId, status: "APPROVED" }, select: { id: true, status: true, expiresOn: true } }),
    ]);
    return {
      compensatingControls: applicable.filter((control) => control.id !== controlId).map((control) => ({ id: control.id, code: control.code, title: control.title })),
      risks,
      waivedAssessmentId: assessment?.status === "WAIVED" ? assessment.id : null,
      hasPending: open !== null,
      // The approval a renewal would renew (#604): the current one, while it is current.
      currentApprovalId: approved.find((row) => waiverIsCurrent(row, now))?.id ?? null,
    };
  };
  return tx ? run(tx) : prisma.$transaction(run, READ_SNAPSHOT);
}
