import { Prisma, type EvidenceRenewalRequestState } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SYSTEM_ACTOR } from "@/lib/change-events";
import { controlAppliesToSystem } from "@/lib/control-applicability";
import { toOwnAssessment, loadEffectiveStatus } from "@/lib/effective-status-data";
import { isInheritanceSource, isSharedSource } from "@/lib/effective-status";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScope } from "@/lib/effective-framework-scope";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { lockTargetOf } from "@/lib/evidence-renewal-lock";

/**
 * Pausing and resuming Evidence renewal (#579, slice 4 of #548).
 *
 * A target is ELIGIBLE for renewal unless one of three things is true, judged live from the same records everything else reads
 * (nothing is copied or stored about it):
 *
 * 1. the System is closed (Rejected, or Not selected);
 * 2. the Control left scope: it no longer applies to the System (`controlAppliesToSystem`), or an Organization target's Control
 *    became Per-System and so has no Organization Control Implementation;
 * 3. the target moved to fully inherited coverage: the System's effective status is decided by a FULL inheritance source, the
 *    Organization's implementation or a Provider's Full Offering (`resolveEffectiveStatus`, the one definition of coverage).
 *    Renewal is then requested from that source, which has a setup of its own where someone opted it in. Shared coverage is NOT
 *    this: the System's own half stays its own work, so its request stays visible.
 *
 * `reconcileEvidenceRenewalEligibility` pauses a setup's request while the target is ineligible (state PAUSED, the reason on the
 * request and in the history) and resumes THE SAME request when it is eligible again: its due date, revisions and history are
 * untouched, and it goes back to the state it was paused from (derived from its revisions: a submission nobody decided is
 * Awaiting review, a returned one Returned, none Open). A paused request is still non-final, so the partial unique index and the
 * daily job treat the setup as having its one open request: no second request is ever opened for it. Pausing is not ending:
 * ending is a Compliance Manager disabling renewal (`endOpenRenewalRequest`), and it ends a paused request too.
 *
 * Who runs it: the daily job (`openDueEvidenceRenewals`) reconciles every setup first, which is the backstop for any change;
 * and the writes that close or reopen a System, change its scope, its dependencies or an Assessment call
 * `reconcileEvidenceRenewalForSystem` right after they commit, so the card shows the new state at once. Nothing here touches a
 * status, score, gate, Review Step or finding, and no Change Event is written: a renewal request is not a System record.
 */

type Db = Prisma.TransactionClient;

export const PAUSED_REQUEST_STATE: EvidenceRenewalRequestState = "PAUSED";

const REASON_CONTROL_LEFT_SCOPE = "The Control no longer applies to this System";
const REASON_ORGANIZATION_LEFT_SCOPE = "The Control is no longer an Organization Control";

/** The pause reason of a closed System, in the words of the refusal a write on it gets. */
const closedReason = (status: string) => (status === "NOT_SELECTED" ? "The System was not selected and is closed" : "The System was rejected and is closed");

/** The pause reason for a fully inherited source (Shared is not fully inherited), or null. */
function fullyInheritedReason(source: Parameters<typeof isInheritanceSource>[0]): string | null {
  if (!isInheritanceSource(source) || isSharedSource(source)) return null;
  return `${FULLY_INHERITED_PREFIX} ${source.kind === "ORGANIZATION" ? "the Organization" : `Provider ${source.provider.name}`}: renewal is requested there`;
}

export const FULLY_INHERITED_PREFIX = "Fully inherited from";

/**
 * Where a System's Control Assessment is fully inherited from, in words ("the Organization", "Provider X"), or null. Unlike
 * `renewalIneligibleReason` it needs no setup and no Assessment row, so the card and a first setup can ask it. Read-only.
 */
export async function fullyInheritedFrom(db: Db, systemId: string, controlId: string): Promise<string | null> {
  const [control, assessment] = await Promise.all([
    db.control.findUnique({ where: { id: controlId } }),
    db.controlAssessment.findFirst({ where: { systemId, controlId } }),
  ]);
  if (!control) return null;
  const effective = await loadEffectiveStatus(systemId, control, assessment ? toOwnAssessment(assessment) : null, db);
  const reason = fullyInheritedReason(effective.source);
  return reason && reason.slice(FULLY_INHERITED_PREFIX.length + 1).replace(": renewal is requested there", "");
}

type TargetKeys = { controlAssessmentId: string | null; organizationControlImplementationId: string | null };

/**
 * Why the target of a setup is ineligible right now (the pause reason), or null when it is eligible. Read on `db`; the caller
 * holds the target's lock when it acts on the answer.
 */
export async function renewalIneligibleReason(db: Db, setup: TargetKeys): Promise<string | null> {
  if (setup.controlAssessmentId) {
    const assessment = await db.controlAssessment.findUnique({
      where: { id: setup.controlAssessmentId },
      select: {
        status: true,
        assessedById: true,
        systemId: true,
        control: {
          select: {
            id: true,
            applicability: true,
            minSensitivityLevel: true,
            minIntegrityImpactLevel: true,
            minAvailabilityImpactLevel: true,
            deploymentFacets: { select: { id: true } },
            mappings: { select: { requirement: { select: { framework: { select: { id: true, status: true, isBase: true } } } } } },
          },
        },
        system: {
          select: {
            status: true,
            evaluationClosedAt: true,
            sensitivityLevel: true,
            integrityImpactLevel: true,
            availabilityImpactLevel: true,
            deploymentFacets: { select: { id: true } },
            ...EFFECTIVE_SCOPE_SELECT,
          },
        },
      },
    });
    if (!assessment) return null;
    if (assessment.system.evaluationClosedAt) return closedReason(assessment.system.status);
    if (!controlAppliesToSystem(assessment.control, withEffectiveScope(assessment.system))) return REASON_CONTROL_LEFT_SCOPE;
    const effective = await loadEffectiveStatus(assessment.systemId, assessment.control, toOwnAssessment(assessment), db);
    return fullyInheritedReason(effective.source);
  }
  if (setup.organizationControlImplementationId) {
    const implementation = await db.organizationControlImplementation.findUnique({
      where: { id: setup.organizationControlImplementationId },
      select: { control: { select: { applicability: true } } },
    });
    if (implementation && implementation.control.applicability === "PER_SYSTEM") return REASON_ORGANIZATION_LEFT_SCOPE;
  }
  return null;
}

/** Where a paused request goes back to, from its revisions: Awaiting review, Returned, or Open. */
async function stateToResumeTo(db: Db, requestId: string): Promise<"OPEN" | "AWAITING_REVIEW" | "RETURNED"> {
  const latest = await db.evidenceRenewalRevision.findFirst({ where: { requestId }, orderBy: { number: "desc" }, select: { decision: true } });
  if (!latest) return "OPEN";
  return latest.decision === null ? "AWAITING_REVIEW" : latest.decision === "RETURNED" ? "RETURNED" : "OPEN";
}

export type ReconcileSummary = { checked: number; paused: number; resumed: number };

/**
 * Brings the non-final request of each setup in line with its target's eligibility: pauses one that should be paused, resumes
 * one that should run, and updates the reason of one that stays paused for another reason now. Each setup is handled in its own
 * transaction under its target's lock (the target row first, as every renewal write does), with every query on `tx`, so a
 * submission, a review, a disable or the daily job never interleaves. Safe to repeat and to run twice at once. A setup with no
 * non-final request needs nothing: eligibility is judged again when the job would open one. `options.setupIds` and
 * `options.systemId` narrow the work (the job passes its own list; a System-level change passes the System).
 */
export async function reconcileEvidenceRenewalEligibility(
  options: { setupIds?: string[]; systemId?: string } = {},
  now = new Date(),
): Promise<ReconcileSummary> {
  const candidates = await prisma.evidenceRenewalSetup.findMany({
    where: {
      enabled: true,
      requests: { some: { state: { notIn: ["ACCEPTED", "ENDED"] } } },
      ...(options.setupIds && { id: { in: options.setupIds } }),
      ...(options.systemId && { controlAssessment: { systemId: options.systemId } }),
    },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  const summary: ReconcileSummary = { checked: candidates.length, paused: 0, resumed: 0 };
  for (const { id } of candidates) {
    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const first = await tx.evidenceRenewalSetup.findUnique({ where: { id }, select: { controlAssessmentId: true, organizationControlImplementationId: true } });
        if (!first) return null;
        await lockTargetOf(tx, first);
        // Re-read under the lock: it may have been disabled, or its request ended or accepted, since the list was read.
        const setup = await tx.evidenceRenewalSetup.findUnique({ where: { id }, select: { id: true, enabled: true, controlAssessmentId: true, organizationControlImplementationId: true } });
        if (!setup || !setup.enabled) return null;
        const request = await tx.evidenceRenewalRequest.findFirst({ where: { setupId: id, state: { notIn: ["ACCEPTED", "ENDED"] } }, select: { id: true, state: true, dueDate: true, pauseReason: true } });
        if (!request) return null;
        const reason = await renewalIneligibleReason(tx, setup);
        const due = formatDay(request.dueDate.toISOString());
        if (reason !== null) {
          if (request.state === "PAUSED") {
            if (request.pauseReason === reason) return null;
            await tx.evidenceRenewalRequest.update({ where: { id: request.id }, data: { pauseReason: reason } });
            await tx.evidenceRenewalHistory.create({ data: { setupId: id, kind: "REQUEST_PAUSED", detail: `Still paused: the renewal request due ${due}`, reason, actorId: SYSTEM_ACTOR } });
            return null;
          }
          await tx.evidenceRenewalRequest.update({ where: { id: request.id }, data: { state: "PAUSED", pausedAt: now, pauseReason: reason } });
          await tx.evidenceRenewalHistory.create({ data: { setupId: id, kind: "REQUEST_PAUSED", detail: `Paused the renewal request due ${due}`, reason, actorId: SYSTEM_ACTOR } });
          return "paused" as const;
        }
        if (request.state !== "PAUSED") return null;
        const resumeTo = await stateToResumeTo(tx, request.id);
        await tx.evidenceRenewalRequest.update({ where: { id: request.id }, data: { state: resumeTo, pausedAt: null, pauseReason: null } });
        await tx.evidenceRenewalHistory.create({ data: { setupId: id, kind: "REQUEST_RESUMED", detail: `Resumed the renewal request, still due ${due}`, reason: request.pauseReason, actorId: SYSTEM_ACTOR } });
        return "resumed" as const;
      });
      if (outcome === "paused") summary.paused += 1;
      else if (outcome === "resumed") summary.resumed += 1;
    } catch (error) {
      console.error("evidence renewal eligibility reconcile failed", id, error);
    }
  }
  return summary;
}

/**
 * Reconciles every setup of one System's Assessments (or, with no System, every setup with a non-final request), for the writes that can change eligibility (close, reopen, scope, a
 * dependency, an Assessment). Called after the write has committed, in transactions of its own, and never throws: a failure
 * here must not fail the write that triggered it, and the daily job reconciles again. A System with no renewal setup costs one
 * query.
 */
export async function reconcileEvidenceRenewalForSystem(systemId?: string): Promise<void> {
  try {
    await reconcileEvidenceRenewalEligibility(systemId ? { systemId } : {});
  } catch (error) {
    console.error("evidence renewal reconcile for a System failed", systemId, error);
  }
}
