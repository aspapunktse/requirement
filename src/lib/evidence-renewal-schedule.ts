import { Prisma, type EvidenceRenewalHistoryKind, type EvidenceRenewalRequestState } from "@prisma/client";
import { SYSTEM_ACTOR } from "@/lib/change-events";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { prisma } from "@/lib/prisma";
import { expiryDueFromAccepted, nextCadenceDateAfter, nextRenewalDueDate, renewalHasOpened, type FinalRequest } from "@/lib/evidence-renewal-rules";
import type { EvidenceDates } from "@/lib/evidence";
import { utcToday } from "@/lib/vendor-review-rules";
import { lockTargetOf } from "@/lib/evidence-renewal-lock";
import { reconcileEvidenceRenewalEligibility, renewalIneligibleReason } from "@/lib/evidence-renewal-eligibility";

/**
 * The Evidence renewal schedule (#577, slice 2 of #548): the daily job that opens a request, completing one, and ending one when
 * renewal is disabled. The due-date maths is `nextRenewalDueDate` in `evidence-renewal-rules.ts`.
 *
 * Required Evidence (#578): once a reviewer has accepted a revision, the items they marked required in the LATEST accepted revision
 * drive an expiry-driven due date (`latestAcceptedRequired`); optional items and Evidence added by hand since don't. Before any
 * accepted revision exists, every current Evidence item on the target counts, as slice 2 had it.
 *
 * Every write and its history row commit in one transaction, every query on `tx`. The target's row (the Assessment or the
 * implementation) is the lock, taken `FOR UPDATE` first, the same one the setup writes take, so the job, a disable and a completion
 * never interleave. Nothing here touches a status, score, gate, Review Step or finding, and no Change Event is written: a renewal
 * request is not a System record.
 */

type Db = Prisma.TransactionClient;

export class EvidenceRenewalRequestError extends Error {}

const FINAL_STATES: EvidenceRenewalRequestState[] = ["ACCEPTED", "ENDED"];
/** The filter for the states that count as "open" (non-final). Matches the partial unique index. It includes Awaiting review, Returned (#578) and Paused (#579): a paused request still counts as the setup's one open request, so nothing opens a second. */
export const NON_FINAL_REQUEST: { notIn: EvidenceRenewalRequestState[] } = { notIn: FINAL_STATES };

async function history(db: Db, setupId: string, kind: EvidenceRenewalHistoryKind, detail: string, actorId: string, reason: string | null = null) {
  await db.evidenceRenewalHistory.create({ data: { setupId, kind, detail, reason, actorId } });
}

export { lockTargetOf };

/**
 * Ends the setup's open request, if there is one, with `reason` (renewal was disabled). Returns its due date, or null when nothing
 * was open. The caller holds the target's lock and runs this in the transaction of the disable.
 */
export async function endOpenRenewalRequest(tx: Db, setupId: string, reason: string, now = new Date()): Promise<Date | null> {
  const open = await tx.evidenceRenewalRequest.findFirst({ where: { setupId, state: NON_FINAL_REQUEST }, select: { id: true, dueDate: true } });
  if (!open) return null;
  await tx.evidenceRenewalRequest.update({ where: { id: open.id }, data: { state: "ENDED", endedAt: now, endReason: reason } });
  return open.dueDate;
}

/**
 * The Evidence items the reviewer marked required in the setup's latest accepted revision (dates only), or null when no revision
 * was ever accepted (an attestation alone gives an empty list: accepted, with nothing that expires). Read on `db`.
 */
export async function latestAcceptedRequired(db: Db, setupId: string): Promise<{ items: EvidenceDates[]; attestedOn: Date | null } | null> {
  const revision = await db.evidenceRenewalRevision.findFirst({
    where: { decision: "ACCEPTED", request: { setupId } },
    orderBy: [{ decidedAt: "desc" }, { id: "desc" }],
    select: { attestationCheckedOn: true, items: { where: { required: true }, select: { collectedAt: true, expiresAt: true } } },
  });
  return revision ? { items: revision.items, attestedOn: revision.attestationCheckedOn } : null;
}

/**
 * True when an enabled, expiry-driven setup has an accepted revision, no request open, and nothing to count the next due date
 * from: no required item expires and the Control has no Evidence validity period (or there is no attestation date). The daily job
 * skips such a setup without error; Compliance Managers are told on the Renewal card and in the queue. Read on `db`.
 */
export async function cannotScheduleNext(db: Db, setupId: string): Promise<boolean> {
  const setup = await db.evidenceRenewalSetup.findUnique({
    where: { id: setupId },
    select: {
      enabled: true,
      mode: true,
      controlAssessment: { select: { control: { select: { evidenceValidityMonths: true } } } },
      implementation: { select: { control: { select: { evidenceValidityMonths: true } } } },
    },
  });
  if (!setup || !setup.enabled || setup.mode !== "EXPIRY") return false;
  if (await db.evidenceRenewalRequest.findFirst({ where: { setupId, state: NON_FINAL_REQUEST }, select: { id: true } })) return false;
  const accepted = await latestAcceptedRequired(db, setupId);
  if (!accepted) return false;
  const validityMonths = (setup.controlAssessment ?? setup.implementation)?.control.evidenceValidityMonths ?? null;
  return expiryDueFromAccepted(accepted.items, accepted.attestedOn, validityMonths) === null;
}

export type OpenRenewalsSummary = { setups: number; opened: number; existing: number; failed: number; paused: number; resumed: number };

/**
 * The daily job: opens a request for every enabled setup that has none open and whose next due date is 30 calendar days away or
 * less (an overdue date opens at once). Safe to rerun and to run twice at once: each setup is handled under its target's lock, a
 * request already open is left alone, and the partial unique index refuses a second one that slips through. A setup that fails is
 * counted and the rest still run. It first reconciles eligibility (#579): a request whose target is ineligible (the System is
 * closed, the Control left scope, or the coverage is fully inherited) is paused and a paused one whose target is eligible again
 * is resumed (`reconcileEvidenceRenewalEligibility`, the backstop for any change that didn't reconcile at once). A paused request is
 * non-final, so its setup is never a candidate here: no second request is opened for it. A setup whose target is ineligible gets
 * no new request either. `options.setupIds` narrows the job (tests that share a database use it; the cron passes nothing).
 */
export async function openDueEvidenceRenewals(now = new Date(), options: { setupIds?: string[] } = {}): Promise<OpenRenewalsSummary> {
  const today = utcToday(now);
  const reconciled = await reconcileEvidenceRenewalEligibility({ setupIds: options.setupIds }, now);
  const candidates = await prisma.evidenceRenewalSetup.findMany({
    where: { enabled: true, requests: { none: { state: NON_FINAL_REQUEST } }, ...(options.setupIds && { id: { in: options.setupIds } }) },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const summary: OpenRenewalsSummary = { setups: candidates.length, opened: 0, existing: 0, failed: 0, paused: reconciled.paused, resumed: reconciled.resumed };
  for (const { id } of candidates) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const first = await tx.evidenceRenewalSetup.findUnique({ where: { id }, select: { controlAssessmentId: true, organizationControlImplementationId: true } });
        if (!first) return "skipped";
        await lockTargetOf(tx, first);
        // Re-read under the lock: it may have been disabled, edited or given a request since the list was read.
        const setup = await tx.evidenceRenewalSetup.findUnique({
          where: { id },
          include: {
            controlAssessment: { select: { id: true, control: { select: { evidenceValidityMonths: true } } } },
            implementation: { select: { id: true, control: { select: { evidenceValidityMonths: true } } } },
          },
        });
        if (!setup || !setup.enabled) return "skipped";
        // An ineligible target (closed System, Control out of scope, fully inherited coverage) opens nothing (#579).
        if ((await renewalIneligibleReason(tx, setup)) !== null) return "skipped";
        if (await tx.evidenceRenewalRequest.findFirst({ where: { setupId: id, state: NON_FINAL_REQUEST }, select: { id: true } })) return "existing";
        const validityMonths = (setup.controlAssessment ?? setup.implementation)?.control.evidenceValidityMonths ?? null;
        const evidence = setup.controlAssessment
          ? await tx.evidenceItem.findMany({ where: { controlAssessmentId: setup.controlAssessment.id }, select: { collectedAt: true, expiresAt: true } })
          : setup.implementation
            ? await tx.organizationEvidenceItem.findMany({ where: { organizationControlImplementationId: setup.implementation.id }, select: { collectedAt: true, expiresAt: true } })
            : [];
        const finals = (await tx.evidenceRenewalRequest.findMany({
          where: { setupId: id, state: { in: FINAL_STATES } },
          select: { state: true, dueDate: true, acceptedAt: true, endedAt: true },
        })) as FinalRequest[];
        const accepted = await latestAcceptedRequired(tx, id);
        const dueDate = nextRenewalDueDate(setup, evidence, validityMonths, finals, accepted?.items ?? null, accepted?.attestedOn ?? null);
        if (!dueDate || !renewalHasOpened(dueDate, today)) return "skipped";
        await tx.evidenceRenewalRequest.create({ data: { setupId: id, dueDate, openedAt: now } });
        await history(tx, id, "REQUEST_OPENED", `Opened the renewal request due ${formatDay(dueDate.toISOString())}`, SYSTEM_ACTOR);
        return "opened";
      });
      if (outcome === "opened") summary.opened += 1;
      else if (outcome === "existing") summary.existing += 1;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // A concurrent run won the race: a request is open, which is the goal.
        summary.existing += 1;
      } else {
        summary.failed += 1;
        console.error("evidence renewal opening failed", id, error);
      }
    }
  }
  return summary;
}

/**
 * Completes an open renewal request as accepted at `acceptedAt` (called by the acceptance of #578 inside its transaction, so the
 * acceptance and the schedule move commit together; `options.actorId` is the reviewer). The request becomes Accepted and its
 * history row is written. For a cadence the next due date is the first cadence date strictly after the later of the acceptance
 * day and the request's own due date: a late acceptance skips the missed dates (no catch-up requests), and an early one moves on
 * rather than reopening the same date. It is returned for the caller to show; the job derives it again from the final requests,
 * so nothing more is stored. An expiry-driven setup returns null: its next date comes from the Evidence accepted with it.
 * Throws `EvidenceRenewalRequestError`, with nothing written, when the request is missing or already final. Every query uses `tx`.
 */
export async function completeEvidenceRenewalRequest(tx: Db, requestId: string, acceptedAt: Date, options: { actorId?: string; note?: string } = {}): Promise<{ nextDueDate: Date | null }> {
  const found = await tx.evidenceRenewalRequest.findUnique({
    where: { id: requestId },
    select: { setup: { select: { controlAssessmentId: true, organizationControlImplementationId: true } } },
  });
  if (!found) throw new EvidenceRenewalRequestError("Renewal request not found");
  await lockTargetOf(tx, found.setup);
  const request = await tx.evidenceRenewalRequest.findUnique({ where: { id: requestId }, include: { setup: true } });
  if (!request || FINAL_STATES.includes(request.state)) throw new EvidenceRenewalRequestError("The renewal request is not open");
  if (request.state === "PAUSED") throw new EvidenceRenewalRequestError("The renewal request is paused");
  const day = utcToday(acceptedAt);
  const after = day.getTime() > request.dueDate.getTime() ? day : request.dueDate;
  const { setup } = request;
  const nextDueDate = setup.mode === "CADENCE" && setup.cadenceMonths !== null ? nextCadenceDateAfter(setup.firstDueDate, setup.cadenceMonths, after) : null;
  await tx.evidenceRenewalRequest.update({ where: { id: requestId }, data: { state: "ACCEPTED", acceptedAt } });
  await history(
    tx,
    setup.id,
    "REQUEST_ACCEPTED",
    `Accepted the renewal request due ${formatDay(request.dueDate.toISOString())}${nextDueDate ? `; the next is due ${formatDay(nextDueDate.toISOString())}` : ""}${options.note ? ` (${options.note})` : ""}`,
    options.actorId ?? SYSTEM_ACTOR,
  );
  return { nextDueDate };
}
