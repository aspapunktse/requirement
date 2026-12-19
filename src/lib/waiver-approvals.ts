import { Prisma, type UserRole, type WaiverApprovalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { getApplicableControls } from "@/lib/control-assessments";
import { closedRefusalText } from "@/lib/system-closed";
import { lockSystem } from "@/lib/system-lock";
import { getSystemClassification, getVisibleSystem } from "@/lib/system-visibility";
import {
  canDecideWaiverApproval,
  canRequestWaiverApproval,
  parseCalendarDate,
  requestedExpiryProblem,
  utcCalendarDay,
  waiverIsCurrent,
  waiverState,
  type RequestWaiverApprovalInput,
} from "@/lib/waiver-approval-rules";

/**
 * Waiver Approvals (#603, slice 1 of #550): the request and the decision. The rules are in `waiver-approval-rules.ts`; this module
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
 * System (400); a request is already pending, or a current approval stands (409); the expiry is past or beyond 90 days (400).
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

      const existing = await tx.waiverApproval.findMany({ where: { systemId: system.id, controlId: input.controlId, status: { in: ["PENDING", "APPROVED"] } }, select: { status: true, expiresOn: true } });
      if (existing.some((row) => row.status === "PENDING")) throw new Refusal(409, "A request for this Control is already waiting for a decision");
      if (existing.some((row) => waiverIsCurrent(row, now))) throw new Refusal(409, "This Control already has a current Waiver Approval");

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
 * reject it, and the owner asks again). An approval takes effect at once and runs through the requested date; an earlier, expired
 * APPROVED row of the same System and Control is marked SUPERSEDED in the same transaction.
 */
export async function decideWaiverApproval(
  actor: Actor,
  approvalId: string,
  systemId: string,
  input: { decision: "APPROVE" | "REJECT"; reason: string },
  now = new Date(),
): Promise<WaiverResult<{ id: string; status: WaiverApprovalStatus }>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const system = await lockedOpenSystem(tx, systemId);
      const approval = await tx.waiverApproval.findUnique({ where: { id: approvalId }, select: { id: true, systemId: true, controlId: true, status: true, requestedById: true, requestedExpiry: true } });
      if (!approval || approval.systemId !== systemId) throw new Refusal(404, "Waiver Approval not found");
      if (!canDecideWaiverApproval(actor, approval, system)) throw new Refusal(403, "Only a Risk Owner or an Admin who is neither the requester nor the System's current owner can decide this request");
      if (approval.status !== "PENDING") throw new Refusal(409, "This request has already been decided");

      const approve = input.decision === "APPROVE";
      if (approve) {
        if (approval.requestedExpiry.getTime() < utcCalendarDay(now).getTime()) throw new Refusal(409, "The requested expiry has passed: reject this request, and the owner can ask again");
        const earlier = await tx.waiverApproval.findMany({ where: { systemId, controlId: approval.controlId, status: "APPROVED" }, select: { id: true, status: true, expiresOn: true } });
        if (earlier.some((row) => waiverIsCurrent(row, now))) throw new Refusal(409, "This Control already has a current Waiver Approval");
        // An expired approval makes way for its successor (the unique index allows one APPROVED row).
        for (const row of earlier) await tx.waiverApproval.update({ where: { id: row.id }, data: { status: "SUPERSEDED", supersededById: approval.id } });
      }
      const status: WaiverApprovalStatus = approve ? "APPROVED" : "REJECTED";
      const claimed = await tx.waiverApproval.updateMany({
        where: { id: approvalId, status: "PENDING" },
        data: { status, decidedById: actor.id, decidedAt: now, decisionReason: input.reason, expiresOn: approve ? approval.requestedExpiry : null },
      });
      if (claimed.count !== 1) throw new Refusal(409, "This request has already been decided");
      return { ok: true as const, value: { id: approvalId, status } };
    });
  } catch (error) {
    return refused(error);
  }
}

const DETAIL_SELECT = {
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
  requestedById: true,
  requestedBy: { select: { id: true, name: true } },
  decidedBy: { select: { id: true, name: true } },
  system: { select: { id: true, name: true, ownerId: true, owner: { select: { name: true } }, evaluationClosedAt: true } },
  control: { select: { id: true, code: true, title: true } },
  risk: { select: { id: true, title: true, systemId: true } },
  controlAssessment: { select: { id: true, status: true } },
  compensatingControls: { select: { control: { select: { id: true, code: true, title: true } } } },
} satisfies Prisma.WaiverApprovalSelect;

type DetailRow = Prisma.WaiverApprovalGetPayload<{ select: typeof DETAIL_SELECT }>;

/** One Waiver Approval as the page and the API show it, with what the reader may do with it. */
function toDetail(row: DetailRow, actor: Actor, now: Date) {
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
    canDecide: row.status === "PENDING" && !closed && canDecideWaiverApproval(actor, row, row.system),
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
) {
  const run = async (tx: Prisma.TransactionClient) => {
    const applicable = await getApplicableControls(system, {}, tx);
    if (!applicable.some((control) => control.id === controlId)) return null;
    const [risks, assessment, open] = await Promise.all([
      tx.risk.findMany({ where: { systemId: system.id }, select: { id: true, title: true }, orderBy: { createdAt: "desc" } }),
      tx.controlAssessment.findUnique({ where: { systemId_controlId: { systemId: system.id, controlId } }, select: { id: true, status: true } }),
      tx.waiverApproval.findFirst({ where: { systemId: system.id, controlId, status: "PENDING" }, select: { id: true } }),
    ]);
    return {
      compensatingControls: applicable.filter((control) => control.id !== controlId).map((control) => ({ id: control.id, code: control.code, title: control.title })),
      risks,
      waivedAssessmentId: assessment?.status === "WAIVED" ? assessment.id : null,
      hasPending: open !== null,
    };
  };
  return tx ? run(tx) : prisma.$transaction(run, READ_SNAPSHOT);
}
