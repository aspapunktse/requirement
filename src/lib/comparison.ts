import { reconcileEvidenceRenewalForSystem } from "@/lib/evidence-renewal-eligibility";
import { DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { Prisma, type UserRole } from "@prisma/client";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScope } from "@/lib/effective-framework-scope";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logChangeEvent } from "@/lib/change-events";
import { classificationDifferences, orderCandidates } from "@/lib/comparison-score";
import { loadComparisonScores } from "@/lib/comparison-score-data";
import { isNotTopScorer, outcomeSnapshotSchema, type CandidateFigures, type ControlGroups, type OutcomeSnapshot } from "@/lib/comparison-outcome";
import { readLiveMarkingsByFramework } from "@/lib/first-round";
import { readStagedEvaluationEnabled } from "@/lib/app-settings";
import { listOwnerCandidates } from "@/lib/system-owner";
import { endWaiverApprovalsAfterClose } from "@/lib/waiver-approval-end";
import { FULL_VISIBILITY_ROLES, visibleSystemsWhere } from "@/lib/system-visibility";
import { canBeSystemOwner, canCreateSystem, isSystemOwnerOrAdmin, NEW_OWNER_REFUSAL } from "@/lib/system-permissions";
import { VENDOR_NAME_SELECT, effectiveVendorName } from "@/lib/vendor-rules";

/**
 * A Comparison (#372; CONTEXT.md "Evaluation"; docs/how-it-works/comparison.md): its model rules and API logic. The routes
 * under `api/comparisons` resolve the acting user and call these. Terms: Comparison, Candidate (a System in a Comparison),
 * Comparison Score (`comparison-score.ts`). Recording the outcome closes it (#375; `comparison-outcome.ts`) and can close the Candidates
 * not chosen as Not selected in the same transaction (#376, ADR 0015), or that can be done afterwards from the closed Comparison.
 *
 * - Create: a role that may create a System (`canCreateSystem`); the creator is the owner.
 * - Rename, edit the need, name and remove participants, delete: the owner or an Admin (`isSystemOwnerOrAdmin`, so a
 *   read-only System role is never an owner in effect). Only an Admin changes the owner, to a System-creating role.
 * - Add a Candidate: the owner adds a System they can see (`visibleSystemsWhere`), a participant a System they own, an
 *   Admin any. Refused (409) when the System is not staged, is closed, is already a Candidate or the Comparison has
 *   five. Remove: the owner, an Admin, or the System's owner for their own System.
 * - Record the outcome, reopen: the owner or an Admin. Recording needs two to five Candidates, a comment, and either one Candidate that
 *   was not rejected at a gate or "none chosen"; it closes the Comparison, freezes the figures and writes one Change Event on every
 *   Candidate, in one RepeatableRead transaction. A closed Comparison refuses every write (409, `CLOSED_COMPARISON_REFUSAL`): rename,
 *   need, owner, participants, adding and removing a Candidate (by any route, `planCandidates` included), delete. Reopening clears the outcome and frozen figures.
 * - Close as Not selected (#376): a Candidate still in evaluation (staged, Draft, not closed: no ATO, not Onboarded) that was not chosen.
 *   The Comparison's owner closes the Candidates they own, an Admin any (a participant none). The whole request is refused when any
 *   one can't be closed (403 not yours, 409 no longer in evaluation, 400 not a Candidate, 409 the chosen one): nothing is written.
 *   One Change Event per System. A Not selected System can't be added to a Comparison while closed.
 * - Who sees a Comparison: see `comparisonsVisibleWhere`. A hidden one is 404.
 * - A reader gets only the limited summary of a Candidate (`CandidateSummary`), built field by field; being a Candidate,
 *   owner or participant gives no right on a System and never widens `visibleSystemsWhere`.
 * - Adding and removing a Candidate write one Change Event on that System in the same transaction. Every way of adding
 *   (one System, several from the Systems list, a new Comparison with Candidates, a new System from the onboarding interview)
 *   runs `planCandidates`, so the rules can't drift; adding several is all or nothing.
 *
 * Deleting a System removes its Candidate rows (database cascade); the Comparison just loses that Candidate. A User who
 * owns a Comparison can't be deleted (Restrict) until it is handed over or deleted; a participant row goes with its User;
 * the "added by" of a Candidate is cleared.
 */

/** A Comparison holds at most this many Candidates (two to five; fewer is allowed while it is being put together). */
export const MAX_CANDIDATES = 5;

export const NOT_STAGED_REFUSAL = "Only a staged System can be a Candidate";
export const CLOSED_REFUSAL = "A closed System can't be added to a Comparison";
export const NOT_SELECTED_REFUSAL = "A Not selected System can't be added to a Comparison until an Admin reopens it";
export const DUPLICATE_REFUSAL = "This System is already a Candidate in this Comparison";
export const FULL_REFUSAL = `A Comparison holds at most ${MAX_CANDIDATES} Candidates`;
export const CLOSED_COMPARISON_REFUSAL = "This Comparison is closed. Reopen it to change it.";
export const STAGING_OFF_REFUSAL = "Staged evaluation for new Systems is off, so a new System would not be staged and can't be a Candidate. An Admin can switch it on in Settings.";

type Actor = { id: string; role: UserRole };
type Tx = Prisma.TransactionClient;

export const comparisonNameSchema = z.string().trim().min(1, "A name is required").max(200);
export const comparisonNeedSchema = z
  .string()
  .trim()
  .max(5000)
  .transform((value) => (value === "" ? null : value));

/** The Comparisons `user` sees: its owner, its participants, the owner and Business System Owner of any Candidate, and the roles that see every System. */
export function comparisonsVisibleWhere(user: Actor): Prisma.ComparisonWhereInput {
  if (FULL_VISIBILITY_ROLES.includes(user.role)) return {};
  return {
    OR: [
      { ownerId: user.id },
      { participants: { some: { userId: user.id } } },
      { candidates: { some: { system: { OR: [{ ownerId: user.id }, { businessSystemOwnerId: user.id }] } } } },
    ],
  };
}

/** Why one System in a bulk add can't be added (the whole add is then refused, and nothing is written). */
export type CandidateFailure = { systemId: string; error: string };

type Refusal = { ok: false; status: 400 | 403 | 404 | 409; error: string; failures?: CandidateFailure[] };
export type ComparisonResult<T = object> = ({ ok: true } & T) | Refusal;

class Abort extends Error {
  constructor(readonly result: Refusal) {
    super(result.error);
  }
}
const refuse = (status: 400 | 403 | 404 | 409, error: string) => new Abort({ ok: false, status, error });
const NOT_FOUND = "Comparison not found";

/** Prisma reports a Postgres serialization failure (40001) as P2034 from a model query, and as P2010 carrying the SQLSTATE from `$queryRaw` (the row lock). */
function isSerializationFailure(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2034") return true;
  return error.code === "P2010" && /40001|could not serialize/i.test(`${JSON.stringify(error.meta ?? {})} ${error.message}`);
}

async function run<T>(work: (tx: Tx) => Promise<T>, options?: Parameters<typeof prisma.$transaction>[1]): Promise<ComparisonResult<{ value: T }>> {
  try {
    return { ok: true, value: await prisma.$transaction(work, options) };
  } catch (error) {
    if (error instanceof Abort) return error.result;
    // A RepeatableRead transaction that met a concurrent change to the Comparison row: nothing was written; ask the caller to retry.
    if (isSerializationFailure(error)) return { ok: false, status: 409, error: "The Comparison was changed at the same time. Try again." };
    throw error;
  }
}

/** After a write that may have closed Systems as Not selected has committed, their open renewal requests pause (#579). */
async function afterClosing<T extends { ok: boolean }>(result: Promise<T>, closedIds: string[] = []): Promise<T> {
  const done = await result;
  if (done.ok) {
    await reconcileEvidenceRenewalForSystem();
    // Waiver Approvals end after the commit, in a READ COMMITTED transaction under each System's lock (#605): this RepeatableRead
    // transaction can't see a request filed after its snapshot, even once it holds the lock. A request filed after the close
    // committed finds the System closed and is refused, so none is left pending.
    if (closedIds.length > 0) await endWaiverApprovalsAfterClose(closedIds);
  }
  return done;
}

/**
 * Every change to a Comparison's Candidates calls this in the same transaction. A Candidate is a row of its own, so without it the
 * Comparison row is untouched, and a RepeatableRead transaction that locked the row (`recordOutcome`) after waiting for this one
 * would carry on with a snapshot taken before the change and freeze the old Candidate set. Touching the row makes that
 * transaction fail with a serialization error instead (`run` answers 409), so it can never freeze a stale set.
 */
const touchComparison = (tx: Tx, id: string) => tx.comparison.update({ where: { id }, data: { updatedAt: new Date() }, select: { id: true } });

/** Locks the Comparison row for the rest of the transaction (so the Candidate count and a delete can't race); false when it doesn't exist. */
async function lockComparison(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Comparison" WHERE "id" = ${id} FOR UPDATE`;
  return rows.length === 1;
}

/** The Comparison `actor` sees, locked, or a 404 abort (a Comparison they can't see is not found). */
async function loadVisibleLocked(tx: Tx, actor: Actor, id: string) {
  if (!(await lockComparison(tx, id))) throw refuse(404, NOT_FOUND);
  const comparison = await tx.comparison.findFirst({
    where: { AND: [{ id }, comparisonsVisibleWhere(actor)] },
    select: { id: true, name: true, ownerId: true, outcomeRecordedAt: true, participants: { select: { userId: true } } },
  });
  if (!comparison) throw refuse(404, NOT_FOUND);
  return comparison;
}

const canManage = (actor: Actor, comparison: { ownerId: string }) => isSystemOwnerOrAdmin(actor, comparison);
/** A closed Comparison is read-only: refused (409), after the permission check, so a reader who may not change it still gets 403. */
const requireOpen = (comparison: { outcomeRecordedAt: Date | null }) => {
  if (comparison.outcomeRecordedAt) throw refuse(409, CLOSED_COMPARISON_REFUSAL);
};
const isParticipant = (actor: { id: string }, comparison: { participants: { userId: string }[] }) =>
  comparison.participants.some((participant) => participant.userId === actor.id);

/** Is the System still in evaluation, so that it can be closed as Not selected: staged, a Draft (no ATO, not Onboarded, not In Review) and not closed. */
const stillInEvaluation = (system: { status: string; evaluationStage: string | null; evaluationClosedAt: Date | null }) =>
  system.status === "DRAFT" && system.evaluationStage !== null && system.evaluationClosedAt === null;

/** May `actor` close this Candidate as Not selected: it is still in evaluation, and they are an Admin or the Comparison's owner who owns the System. */
const mayCloseAsNotSelected = (actor: Actor, manager: boolean, system: { status: string; evaluationStage: string | null; evaluationClosedAt: Date | null; ownerId: string }) =>
  stillInEvaluation(system) && (actor.role === "ADMIN" || (manager && system.ownerId === actor.id));

// ---------------------------------------------------------------------------------------------------------------------
// Reads

export type ComparisonListItem = {
  id: string;
  name: string;
  need: string | null;
  owner: { id: string; name: string };
  candidateCount: number;
  participantCount: number;
  /** Closed by a recorded outcome (#375): read-only. The list shows an Open and a Closed section. */
  closed: boolean;
  canManage: boolean;
  /** `actor` may add a Candidate to it now (the owner, an Admin or a participant, while it is open and has room): for "Add to Comparison". */
  canAddCandidate: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/** The Comparisons `actor` sees, newest first (one snapshot). */
export async function listComparisons(actor: Actor): Promise<ComparisonListItem[]> {
  const rows = await prisma.$transaction(
    (tx) =>
      tx.comparison.findMany({
        where: comparisonsVisibleWhere(actor),
        select: {
          id: true,
          name: true,
          need: true,
          ownerId: true,
          owner: { select: { id: true, name: true } },
          createdAt: true,
          updatedAt: true,
          outcomeRecordedAt: true,
          participants: { where: { userId: actor.id }, select: { userId: true } },
          _count: { select: { candidates: true, participants: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      }),
    { isolationLevel: "RepeatableRead" },
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    need: row.need,
    owner: row.owner,
    candidateCount: row._count.candidates,
    participantCount: row._count.participants,
    closed: row.outcomeRecordedAt !== null,
    canManage: canManage(actor, row),
    canAddCandidate: row.outcomeRecordedAt === null && (canManage(actor, row) || row.participants.length > 0) && row._count.candidates < MAX_CANDIDATES,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

/**
 * What a reader gets about one Candidate, whether or not they can open it as a System: name, vendor, owner,
 * classification, Comparison Score, counts and the status per first-round Control, Open Risk counts by severity, and
 * `canOpen`. Built field by field; never evidence, notes, Risk details or any other System field.
 */
export type CandidateSummary = {
  systemId: string;
  name: string;
  vendor: string | null;
  owner: { id: string; name: string };
  /** Whether the reader can open the System (`visibleSystemsWhere`). Being in the Comparison doesn't change that. */
  canOpen: boolean;
  /** The System's current evaluation stage (`EvaluationStage`); null when it is no longer staged. */
  stage: string | null;
  /** True when the System was rejected at a gate while in the Comparison (status REJECTED); its stage then no longer says where it is. */
  rejected: boolean;
  addedAt: Date;
  addedBy: { id: string; name: string } | null;
  /** The chosen Candidate of the recorded outcome (#375). */
  chosen: boolean;
  /** The System is closed as Not selected (#376): shown as Not selected, whatever its stage. */
  notSelected: boolean;
  /** The reader may close it as Not selected now (#376): it is still in evaluation, was not chosen, and they own it or are an Admin. */
  canCloseAsNotSelected: boolean;
} & CandidateFigures;

const byControlCode = (a: { code: string; controlId: string }, b: { code: string; controlId: string }) =>
  a.code.localeCompare(b.code, "en", { numeric: true }) || (a.controlId < b.controlId ? -1 : 1);

export type ComparisonView = {
  id: string;
  name: string;
  need: string | null;
  owner: { id: string; name: string };
  participants: { id: string; name: string }[];
  /** Complete ones first, highest score first (`orderCandidates`). */
  candidates: CandidateSummary[];
  /** Which parts of the classification differ between the Candidates (`classificationDifferences`). */
  classificationDifferences: string[];
  /**
   * The first-round Controls of any Candidate for the Control-by-Control table, grouped by Framework: a Control sits under the
   * first Framework (the base Framework first, then by name) in a Candidate's scope whose owner marked it first round.
   * Groups follow that order; a Control with no live marking (not expected) is listed under a group with `framework: null`.
   * Controls within a group are in code order. Each Candidate's `score.controls` holds its own status per Control.
   */
  controlGroups: ControlGroups;
  closed: boolean;
  /** The recorded outcome of a closed Comparison (#375); null while it is open. The figures above are then the ones frozen with it. */
  outcome: {
    /** The chosen Candidate when it was recorded; null is "None chosen". */
    chosen: { id: string; name: string } | null;
    comment: string;
    recordedBy: { id: string; name: string } | null;
    recordedAt: Date;
    /** The chosen Candidate did not have the highest Comparison Score. Said on the page, never blocks. */
    chosenNotTopScorer: boolean;
  } | null;
  canManage: boolean;
  /** The reader may add some System as a Candidate (the owner, an Admin, a participant), while there is room. */
  canAddCandidate: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * What the page shows for each System of `systemIds` as it is now, and for the set: the Candidate figures (`CandidateFigures`) with the
 * System's name, the Control-by-Control table's grouping and the classification differences. Reads on `tx` (the Comparison Score
 * loader included). It is the live view of an open Comparison and what recording the outcome freezes, so the two can't drift.
 */
async function readLiveFigures(tx: Tx, systemIds: string[]) {
  const figures = await loadComparisonScores(systemIds, tx);
  const facetIds = new Set<string>();
  const frameworkIds = new Set<string>();
  for (const figure of figures.values()) {
    figure.classification.deploymentFacetIds.forEach((facetId) => facetIds.add(facetId));
    figure.classification.frameworkScopeIds.forEach((frameworkId) => frameworkIds.add(frameworkId));
  }
  const facets = facetIds.size === 0 ? [] : await tx.deploymentFacet.findMany({ where: { id: { in: [...facetIds] } }, select: { id: true, name: true } });
  const frameworks = frameworkIds.size === 0 ? [] : await tx.framework.findMany({ where: { id: { in: [...frameworkIds] } }, select: { id: true, name: true, isBase: true } });
  const facetName = new Map(facets.map((facet) => [facet.id, facet.name]));
  const frameworkName = new Map(frameworks.map((framework) => [framework.id, framework.name]));
  const named = (ids: readonly string[], names: Map<string, string>) =>
    ids.flatMap((entryId) => (names.has(entryId) ? [{ id: entryId, name: names.get(entryId)! }] : [])).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

  const candidates = new Map<string, CandidateFigures & { name: string }>();
  for (const [systemId, figure] of figures) {
    candidates.set(systemId, {
      name: figure.name,
      classification: {
        deploymentFacets: named(figure.classification.deploymentFacetIds, facetName),
        sensitivityLevel: figure.classification.sensitivityLevel,
        integrityImpactLevel: figure.classification.integrityImpactLevel,
        availabilityImpactLevel: figure.classification.availabilityImpactLevel,
        frameworkScope: named(figure.classification.frameworkScopeIds, frameworkName),
      },
      score: {
        score: figure.score,
        firstRoundCount: figure.firstRoundCount,
        countedCount: figure.countedCount,
        fulfilledCount: figure.fulfilledCount,
        answeredCount: figure.answeredCount,
        complete: figure.complete,
        mandatoryNotFulfilledCount: figure.mandatoryNotFulfilledCount,
        controls: figure.controls.map((control) => ({ controlId: control.controlId, code: control.code, title: control.title, mandatory: control.mandatory, status: control.status })),
      },
      openRisks: { ...figure.openRisks },
    });
  }

  // The Control-by-Control table's rows, grouped by the Framework whose owner marked each Control first round.
  const controlsById = new Map<string, { controlId: string; code: string; title: string; mandatory: boolean }>();
  for (const candidate of candidates.values()) {
    for (const control of candidate.score.controls) {
      controlsById.set(control.controlId, { controlId: control.controlId, code: control.code, title: control.title, mandatory: control.mandatory });
    }
  }
  const markings = controlsById.size === 0 || frameworkIds.size === 0 ? new Map<string, Set<string>>() : await readLiveMarkingsByFramework(tx, [...frameworkIds], [...controlsById.keys()]);
  const orderedFrameworks = [...frameworks].sort((a, b) => Number(b.isBase) - Number(a.isBase) || a.name.localeCompare(b.name, "en", { numeric: true }) || (a.id < b.id ? -1 : 1));
  const grouped = new Set<string>();
  const controlGroups: ControlGroups = [];
  for (const framework of orderedFrameworks) {
    const marked = markings.get(framework.id);
    const entries = [...controlsById.values()].filter((control) => marked?.has(control.controlId) && !grouped.has(control.controlId));
    entries.forEach((control) => grouped.add(control.controlId));
    if (entries.length > 0) controlGroups.push({ framework: { id: framework.id, name: framework.name }, controls: entries.sort(byControlCode) });
  }
  const ungrouped = [...controlsById.values()].filter((control) => !grouped.has(control.controlId));
  if (ungrouped.length > 0) controlGroups.push({ framework: null, controls: ungrouped.sort(byControlCode) });

  return { candidates, controlGroups, classificationDifferences: classificationDifferences([...figures.values()].map((figure) => figure.classification)) };
}

/**
 * One Comparison as `actor` sees it, or null when it doesn't exist or they can't see it. Every read is in one
 * RepeatableRead transaction on `tx`. An open Comparison shows live figures; a closed one shows the figures frozen when its outcome was recorded
 * (`outcomeSnapshotSchema`; a snapshot that doesn't validate throws rather than show wrong figures).
 */
export async function readComparison(actor: Actor, id: string): Promise<ComparisonView | null> {
  return prisma.$transaction(
    async (tx) => {
      const comparison = await tx.comparison.findFirst({
        where: { AND: [{ id }, comparisonsVisibleWhere(actor)] },
        select: {
          id: true,
          name: true,
          need: true,
          ownerId: true,
          owner: { select: { id: true, name: true } },
          createdAt: true,
          updatedAt: true,
          outcomeRecordedAt: true,
          outcomeComment: true,
          outcomeSnapshot: true,
          outcomeRecordedBy: { select: { id: true, name: true } },
          participants: { select: { user: { select: { id: true, name: true } } }, orderBy: [{ addedAt: "asc" }, { userId: "asc" }] },
          candidates: {
            select: {
              systemId: true,
              addedAt: true,
              addedBy: { select: { id: true, name: true } },
              system: { select: { name: true, vendor: true, ...VENDOR_NAME_SELECT, evaluationStage: true, evaluationClosedAt: true, status: true, ownerId: true, owner: { select: { id: true, name: true } } } },
            },
            orderBy: [{ addedAt: "asc" }, { systemId: "asc" }],
          },
        },
      });
      if (!comparison) return null;

      const systemIds = comparison.candidates.map((candidate) => candidate.systemId);
      const closed = comparison.outcomeRecordedAt !== null;
      const snapshot = closed ? outcomeSnapshotSchema.parse(comparison.outcomeSnapshot) : null;
      const live = snapshot ? null : await readLiveFigures(tx, systemIds);
      const openable =
        systemIds.length === 0
          ? []
          : await tx.system.findMany({ where: { AND: [{ id: { in: systemIds } }, await visibleSystemsWhere(actor, tx)] }, select: { id: true } });
      const openableIds = new Set(openable.map((system) => system.id));

      const manager = canManage(actor, comparison);
      const summaries: CandidateSummary[] = [];
      for (const candidate of comparison.candidates) {
        // A Candidate missing from the figures was deleted after the read began (the snapshot makes that unreachable) or, on a closed
        // Comparison, is not part of the frozen set (not expected: a closed Comparison takes no new Candidate); skipped either way.
        const figures = snapshot ? snapshot.candidates[candidate.systemId] : live!.candidates.get(candidate.systemId);
        if (!figures) continue;
        summaries.push({
          systemId: candidate.systemId,
          name: candidate.system.name,
          // A closed Comparison shows the Vendor captured at closure; one closed before the capture shows the live Vendor.
          vendor: snapshot?.vendors?.[candidate.systemId] ? snapshot.vendors[candidate.systemId].name : effectiveVendorName(candidate.system),
          owner: candidate.system.owner,
          canOpen: openableIds.has(candidate.systemId),
          stage: candidate.system.evaluationStage,
          rejected: candidate.system.status === "REJECTED",
          addedAt: candidate.addedAt,
          addedBy: candidate.addedBy,
          chosen: snapshot?.chosen?.id === candidate.systemId,
          notSelected: candidate.system.status === "NOT_SELECTED",
          canCloseAsNotSelected: snapshot?.chosen?.id !== candidate.systemId && mayCloseAsNotSelected(actor, manager, candidate.system),
          classification: figures.classification,
          score: figures.score,
          openRisks: figures.openRisks,
        });
      }
      const ordered = orderCandidates(summaries.map((summary) => ({ ...summary, ...summary.score }))).map((entry) => summaries.find((summary) => summary.systemId === entry.systemId)!);

      const participant = comparison.participants.some((entry) => entry.user.id === actor.id);
      return {
        id: comparison.id,
        name: comparison.name,
        need: comparison.need,
        owner: comparison.owner,
        participants: comparison.participants.map((entry) => entry.user),
        candidates: ordered,
        classificationDifferences: snapshot ? snapshot.classificationDifferences : live!.classificationDifferences,
        controlGroups: snapshot ? snapshot.controlGroups : live!.controlGroups,
        closed,
        outcome:
          snapshot && comparison.outcomeRecordedAt
            ? {
                chosen: snapshot.chosen,
                comment: comparison.outcomeComment ?? "",
                recordedBy: comparison.outcomeRecordedBy,
                recordedAt: comparison.outcomeRecordedAt,
                chosenNotTopScorer: isNotTopScorer(snapshot.chosen?.id ?? null, Object.entries(snapshot.candidates).map(([systemId, figures]) => ({ systemId, score: figures.score }))),
              }
            : null,
        canManage: manager,
        canAddCandidate: !closed && (manager || participant) && ordered.length < MAX_CANDIDATES,
        createdAt: comparison.createdAt,
        updatedAt: comparison.updatedAt,
      };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000 },
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Writes. Each refusal throws an Abort inside the transaction, so nothing is written; every query is on `tx`.

export type ComparisonBase = { id: string; name: string; need: string | null; ownerId: string; createdAt: Date; updatedAt: Date };

/** Creates a Comparison owned by `actor`. The caller has checked `canCreateSystem`. */
export async function createComparison(actor: Actor, input: { name: string; need: string | null }) {
  return prisma.comparison.create({ data: { name: input.name, need: input.need, ownerId: actor.id } });
}

export type ComparisonUpdate = { name?: string; need?: string | null; ownerId?: string };

/** Renames, edits the need, or (an Admin only) hands the Comparison to another owner who has a System-creating role. */
export function updateComparison(actor: Actor, id: string, update: ComparisonUpdate) {
  return run(async (tx) => {
    const comparison = await loadVisibleLocked(tx, actor, id);
    if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can change it");
    requireOpen(comparison);
    const handsOver = update.ownerId !== undefined && update.ownerId !== comparison.ownerId;
    if (handsOver && actor.role !== "ADMIN") throw refuse(403, "Only an Admin can change a Comparison's owner");
    if (handsOver) {
      const next = await tx.user.findUnique({ where: { id: update.ownerId }, select: { id: true, role: true, deactivatedAt: true } });
      if (!next) throw refuse(400, "The new owner doesn't exist");
      if (next.deactivatedAt) throw refuse(400, DEACTIVATED_ASSIGNEE_ERROR);
      if (!canBeSystemOwner(next)) throw refuse(400, NEW_OWNER_REFUSAL);
      // The new owner no longer needs to be named a participant.
      await tx.comparisonParticipant.deleteMany({ where: { comparisonId: id, userId: next.id } });
    }
    return tx.comparison.update({
      where: { id },
      data: {
        ...(update.name !== undefined ? { name: update.name } : {}),
        ...(update.need !== undefined ? { need: update.need } : {}),
        ...(handsOver ? { ownerId: update.ownerId } : {}),
      },
    });
  });
}

/** Deletes the Comparison and, by cascade, its Candidate and participant rows. The Systems are untouched. */
export function deleteComparison(actor: Actor, id: string) {
  return run(async (tx) => {
    const comparison = await loadVisibleLocked(tx, actor, id);
    if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can delete it");
    requireOpen(comparison);
    await tx.comparison.delete({ where: { id } });
    return { id };
  });
}

type LoadedComparison = { id: string; name: string; ownerId: string; outcomeRecordedAt: Date | null; participants: { userId: string }[] };

/**
 * The one place the rules for adding a System as a Candidate live (see the top of the file); the single add, the bulk add, creating
 * a Comparison with Candidates and creating a System into a Comparison all go through it. Checks `systemIds` (in order, each once)
 * for `actor` and writes nothing: the Systems that can be added, and a failure with its reason for each that can't. Every query is on `tx`.
 * An access failure (403, 404) never names the System, so a hidden one is not revealed.
 */
async function planCandidates(tx: Tx, actor: Actor, comparison: LoadedComparison, systemIds: string[]) {
  const manager = canManage(actor, comparison);
  if (!manager && !isParticipant(actor, comparison)) throw refuse(403, "Only the Comparison's owner, a participant or an Admin can add a Candidate");
  requireOpen(comparison);

  const ids = [...new Set(systemIds)];
  const systems = await tx.system.findMany({ where: { id: { in: ids } }, select: { id: true, ownerId: true, evaluationStage: true, evaluationClosedAt: true, status: true } });
  const found = new Map(systems.map((system) => [system.id, system]));
  const visible =
    actor.role !== "ADMIN" && manager && systems.length > 0
      ? new Set((await tx.system.findMany({ where: { AND: [{ id: { in: ids } }, await visibleSystemsWhere(actor, tx)] }, select: { id: true } })).map((system) => system.id))
      : null;
  const existing = new Set((await tx.comparisonCandidate.findMany({ where: { comparisonId: comparison.id }, select: { systemId: true } })).map((row) => row.systemId));

  const add: { id: string }[] = [];
  const failures: { systemId: string; status: 403 | 404 | 409; error: string }[] = [];
  for (const systemId of ids) {
    const system = found.get(systemId);
    const fail = (status: 403 | 404 | 409, error: string) => failures.push({ systemId, status, error });
    if (actor.role === "ADMIN") {
      if (!system) fail(404, "System not found");
    } else if (manager) {
      // The owner adds a System they can see; one they can't is not found, as everywhere.
      if (!system || !visible?.has(systemId)) fail(404, "System not found");
    } else if (!system || !isSystemOwnerOrAdmin(actor, system)) {
      fail(403, "A participant can add only a System they own");
    }
    if (failures.at(-1)?.systemId === systemId) continue;
    if (system!.evaluationStage === null) fail(409, NOT_STAGED_REFUSAL);
    else if (system!.status === "NOT_SELECTED") fail(409, NOT_SELECTED_REFUSAL);
    else if (system!.evaluationClosedAt) fail(409, CLOSED_REFUSAL);
    else if (existing.has(systemId)) fail(409, DUPLICATE_REFUSAL);
    else if (existing.size + add.length >= MAX_CANDIDATES) fail(409, FULL_REFUSAL);
    else add.push({ id: systemId });
  }
  return { add, failures };
}

/** Writes the Candidates `planCandidates` accepted, each with one Change Event on its System, in the caller's transaction. */
async function writeCandidates(tx: Tx, actor: Actor, comparison: LoadedComparison, add: { id: string }[]) {
  const rows = [];
  for (const { id: systemId } of add) {
    rows.push(await tx.comparisonCandidate.create({ data: { comparisonId: comparison.id, systemId, addedById: actor.id } }));
    await logChangeEvent(systemId, "COMPARISON_CANDIDATE_ADDED", `Added as a Candidate to the Comparison "${comparison.name}"`, actor.id, tx);
  }
  if (add.length > 0) await touchComparison(tx, comparison.id);
  return rows;
}

/** All or nothing: adds every System of `systemIds`, or throws an Abort (`single`: the one System's own refusal; several: 409 with the reason for each that can't). */
async function addAll(tx: Tx, actor: Actor, comparison: LoadedComparison, systemIds: string[], single = false) {
  const { add, failures } = await planCandidates(tx, actor, comparison, systemIds);
  if (single && failures.length === 1) throw refuse(failures[0].status, failures[0].error);
  if (failures.length > 0) {
    throw new Abort({
      ok: false,
      status: 409,
      error: failures.length === 1 ? "One System can't be added, so none was added" : `${failures.length} Systems can't be added, so none was added`,
      failures: failures.map(({ systemId, error }) => ({ systemId, error })),
    });
  }
  return writeCandidates(tx, actor, comparison, add);
}

/** Adds `systemId` as a Candidate, with one Change Event on the System. See the rules at the top of the file. */
export function addCandidate(actor: Actor, id: string, systemId: string) {
  return run(async (tx) => (await addAll(tx, actor, await loadVisibleLocked(tx, actor, id), [systemId], true))[0]);
}

/**
 * Adds every System of `systemIds` as a Candidate, or none: when any can't be added the answer is 409 with the reason for each
 * (`failures`) and nothing is written. The bulk "Add to Comparison" of the Systems list. Same rules as `addCandidate`.
 */
export function addCandidates(actor: Actor, id: string, systemIds: string[]) {
  return run(async (tx) => addAll(tx, actor, await loadVisibleLocked(tx, actor, id), systemIds));
}

/**
 * Creates a Comparison owned by `actor` with `systemIds` already its Candidates, in one transaction: when any can't be added, no
 * Comparison is created (409 with the reasons). The caller has checked `canCreateSystem`.
 */
export function createComparisonWithCandidates(actor: Actor, input: { name: string; need: string | null }, systemIds: string[]) {
  return run(async (tx) => {
    const comparison = await tx.comparison.create({ data: { name: input.name, need: input.need, ownerId: actor.id } });
    await addAll(tx, actor, { id: comparison.id, name: comparison.name, ownerId: actor.id, outcomeRecordedAt: null, participants: [] }, systemIds);
    return comparison;
  });
}

/**
 * Makes `systemId` a Candidate inside the caller's transaction `tx` (the onboarding interview creates a System and its Candidate
 * together): the same rules and Change Event as `addCandidate`. A refusal is returned, not thrown; the caller rolls back.
 */
export async function addCandidateIn(tx: Tx, actor: Actor, id: string, systemId: string): Promise<ComparisonResult> {
  try {
    await addAll(tx, actor, await loadVisibleLocked(tx, actor, id), [systemId], true);
    return { ok: true };
  } catch (error) {
    if (error instanceof Abort) return error.result;
    throw error;
  }
}

export type AddableSystem = {
  id: string;
  name: string;
  vendor: string | null;
  owner: { id: string; name: string };
  stage: string | null;
  /** Why it can't be added (not staged, closed, already a Candidate); null when it can. */
  reason: string | null;
};

/**
 * The Systems `actor` may pick for the Add Candidate picker of a Comparison, each with the reason it can't be added now (or null):
 * the owner's Systems they can see, a participant's own, an Admin's all. 404 when the Comparison is hidden, 403 when `actor` may not
 * add (neither owner, participant nor Admin). Also whether a new System can be created into it: `stagedEvaluation` (the App
 * Setting) and `canCreateSystem`. One snapshot.
 */
export async function listAddableSystems(
  actor: Actor,
  id: string,
): Promise<ComparisonResult<{ systems: AddableSystem[]; full: boolean; stagedEvaluation: boolean; canCreateSystem: boolean }>> {
  return prisma.$transaction(
    async (tx) => {
      const comparison = await tx.comparison.findFirst({
        where: { AND: [{ id }, comparisonsVisibleWhere(actor)] },
        select: { id: true, ownerId: true, outcomeRecordedAt: true, participants: { select: { userId: true } }, candidates: { select: { systemId: true } } },
      });
      if (!comparison) return { ok: false as const, status: 404 as const, error: NOT_FOUND };
      const manager = canManage(actor, comparison);
      if (!manager && !isParticipant(actor, comparison)) return { ok: false as const, status: 403 as const, error: "Only the Comparison's owner, a participant or an Admin can add a Candidate" };
      if (comparison.outcomeRecordedAt) return { ok: false as const, status: 409 as const, error: CLOSED_COMPARISON_REFUSAL };
      const scope: Prisma.SystemWhereInput = actor.role === "ADMIN" ? {} : manager ? await visibleSystemsWhere(actor, tx) : { ownerId: actor.id };
      const rows = await tx.system.findMany({
        where: scope,
        select: { id: true, name: true, vendor: true, ...VENDOR_NAME_SELECT, evaluationStage: true, evaluationClosedAt: true, status: true, owner: { select: { id: true, name: true } } },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
      const taken = new Set(comparison.candidates.map((candidate) => candidate.systemId));
      const listed = rows.map((row) => ({
        id: row.id,
        name: row.name,
        vendor: effectiveVendorName(row),
        owner: row.owner,
        stage: row.evaluationStage,
        reason: row.evaluationStage === null ? NOT_STAGED_REFUSAL : row.status === "NOT_SELECTED" ? NOT_SELECTED_REFUSAL : row.evaluationClosedAt ? CLOSED_REFUSAL : taken.has(row.id) ? DUPLICATE_REFUSAL : null,
      }));
      // The Systems that can be added come first, the ones that can't (with their reasons) after; each group by name.
      const systems = [...listed.filter((system) => system.reason === null), ...listed.filter((system) => system.reason !== null)];
      return { ok: true as const, systems, full: taken.size >= MAX_CANDIDATES, stagedEvaluation: await readStagedEvaluationEnabled(tx), canCreateSystem: canCreateSystem(actor) };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

/** What the onboarding interview needs to start for a Comparison: its name, the Candidates `actor` can see as Systems (for "Start from"), or the reason a new System can't be created into it. */
export type InterviewContext = { comparison: { id: string; name: string }; candidates: { systemId: string; name: string }[] };

export async function readInterviewContext(actor: Actor, id: string): Promise<ComparisonResult<InterviewContext>> {
  return prisma.$transaction(
    async (tx) => {
      const comparison = await tx.comparison.findFirst({
        where: { AND: [{ id }, comparisonsVisibleWhere(actor)] },
        select: { id: true, name: true, ownerId: true, outcomeRecordedAt: true, participants: { select: { userId: true } }, candidates: { select: { systemId: true } } },
      });
      if (!comparison) return { ok: false as const, status: 404 as const, error: NOT_FOUND };
      if (!canManage(actor, comparison) && !isParticipant(actor, comparison)) {
        return { ok: false as const, status: 403 as const, error: "Only the Comparison's owner, a participant or an Admin can add a Candidate" };
      }
      if (comparison.outcomeRecordedAt) return { ok: false as const, status: 409 as const, error: CLOSED_COMPARISON_REFUSAL };
      if (!(await readStagedEvaluationEnabled(tx))) return { ok: false as const, status: 409 as const, error: STAGING_OFF_REFUSAL };
      if (comparison.candidates.length >= MAX_CANDIDATES) return { ok: false as const, status: 409 as const, error: FULL_REFUSAL };
      // Only the Candidates `actor` can open as Systems are offered: the rest stay hidden, as everywhere.
      const ids = comparison.candidates.map((candidate) => candidate.systemId);
      const visible =
        ids.length === 0 ? [] : await tx.system.findMany({ where: { AND: [{ id: { in: ids } }, await visibleSystemsWhere(actor, tx)] }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] });
      return { ok: true as const, comparison: { id: comparison.id, name: comparison.name }, candidates: visible.map((system) => ({ systemId: system.id, name: system.name })) };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

/** The classification a new System can start from (the Candidate's Deployment Facets, Information Types, levels and Framework Scope, by id; nothing else). */
export type CandidateClassification = {
  deploymentFacetIds: string[];
  informationTypeIds: string[];
  sensitivityLevel: number | null;
  integrityImpactLevel: string | null;
  availabilityImpactLevel: string | null;
  frameworkScopeIds: string[];
};

/**
 * The classification of Candidate `systemId` of Comparison `id`, for "Start from <Candidate>'s classification". Only a Candidate
 * `actor` can open as a System (`visibleSystemsWhere`) is readable, so this can't be used to read another owner's Information
 * Types: anything else is 404, as is a Comparison `actor` can't see, or a System that is not its Candidate.
 */
export async function readCandidateClassification(actor: Actor, id: string, systemId: string): Promise<ComparisonResult<{ classification: CandidateClassification }>> {
  return prisma.$transaction(
    async (tx) => {
      const notFound = { ok: false as const, status: 404 as const, error: "Candidate not found" };
      const candidate = await tx.comparisonCandidate.findFirst({ where: { comparisonId: id, systemId, comparison: comparisonsVisibleWhere(actor) }, select: { systemId: true } });
      if (!candidate) return notFound;
      const system = await tx.system.findFirst({
        where: { AND: [{ id: systemId }, await visibleSystemsWhere(actor, tx)] },
        select: {
          deploymentFacets: { select: { id: true } },
          informationTypes: { select: { id: true } },
          sensitivityLevel: true,
          integrityImpactLevel: true,
          availabilityImpactLevel: true,
          ...EFFECTIVE_SCOPE_SELECT,
        },
      });
      if (!system) return notFound;
      const scopeIds = withEffectiveScope(system).frameworkScopes.map((framework) => framework.id);
      return {
        ok: true as const,
        classification: {
          deploymentFacetIds: system.deploymentFacets.map((facet) => facet.id),
          informationTypeIds: system.informationTypes.map((type) => type.id),
          sensitivityLevel: system.sensitivityLevel,
          integrityImpactLevel: system.integrityImpactLevel,
          availabilityImpactLevel: system.availabilityImpactLevel,
          frameworkScopeIds: scopeIds,
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

/** The Comparisons `actor` sees in which `systemId` is a Candidate, by name, for the System page ("Candidate in Comparison …"). Reads on `tx`. */
export async function listComparisonsOfCandidate(tx: Tx, actor: Actor, systemId: string) {
  return tx.comparison.findMany({
    where: { AND: [{ candidates: { some: { systemId } } }, comparisonsVisibleWhere(actor)] },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

/** Removes a Candidate, with one Change Event on the System. The owner, an Admin, or the System's owner. */
export function removeCandidate(actor: Actor, id: string, systemId: string) {
  return run(async (tx) => {
    const comparison = await loadVisibleLocked(tx, actor, id);
    const candidate = await tx.comparisonCandidate.findUnique({
      where: { comparisonId_systemId: { comparisonId: id, systemId } },
      select: { system: { select: { ownerId: true } } },
    });
    if (!candidate) throw refuse(404, "This System is not a Candidate in this Comparison");
    if (!canManage(actor, comparison) && !isSystemOwnerOrAdmin(actor, candidate.system)) {
      throw refuse(403, "Only the Comparison's owner, an Admin or the System's owner can remove a Candidate");
    }
    requireOpen(comparison);
    await tx.comparisonCandidate.delete({ where: { comparisonId_systemId: { comparisonId: id, systemId } } });
    await touchComparison(tx, id);
    await logChangeEvent(systemId, "COMPARISON_CANDIDATE_REMOVED", `Removed as a Candidate from the Comparison "${comparison.name}"`, actor.id, tx);
    return { systemId };
  });
}

const POSITION_SELECT = { systemId: true, system: { select: { id: true, name: true, status: true, evaluationClosedAt: true, vendor: true, ...VENDOR_NAME_SELECT, vendorId: true } } } as const;

/**
 * Closes the Candidates `systemIds` of a Comparison as Not selected (#376), inside the caller's transaction (every query on `tx`), and writes
 * one SYSTEM_NOT_SELECTED Change Event on each, naming the Comparison. Each must be a Candidate (400), not the chosen one (409), one `actor`
 * may close (403: an Admin any, the Comparison's owner those they own) and still in evaluation (409: staged, a Draft, not closed). The first
 * that fails throws and the caller's transaction rolls back, so none is closed. The status change is conditional on the System still being in
 * evaluation, so a gate decision that landed in between is not overwritten.
 */
async function closeAsNotSelected(tx: Tx, actor: Actor, comparison: { id: string; name: string; ownerId: string }, systemIds: string[], chosenId: string | null) {
  const ids = [...new Set(systemIds)];
  if (ids.length === 0) return;
  const rows = await tx.comparisonCandidate.findMany({
    where: { comparisonId: comparison.id, systemId: { in: ids } },
    select: { systemId: true, system: { select: { name: true, status: true, evaluationStage: true, evaluationClosedAt: true, ownerId: true } } },
  });
  const byId = new Map(rows.map((row) => [row.systemId, row.system]));
  const manager = canManage(actor, comparison);
  for (const id of ids) {
    const system = byId.get(id);
    if (!system) throw refuse(400, "A System to close is not a Candidate in this Comparison");
    if (id === chosenId) throw refuse(409, `"${system.name}" is the chosen Candidate and can't be closed as Not selected`);
    if (actor.role !== "ADMIN" && !(manager && system.ownerId === actor.id)) throw refuse(403, "Only an Admin, or the Comparison's owner for a Candidate they own, can close it as Not selected");
    if (!stillInEvaluation(system)) throw refuse(409, `"${system.name}" is no longer in evaluation (it is closed, has an ATO or is Onboarded), so it can't be closed as Not selected`);
    const closed = await tx.system.updateMany({
      where: { id, status: "DRAFT", evaluationClosedAt: null, evaluationStage: { not: null } },
      data: { status: "NOT_SELECTED", evaluationClosedAt: new Date() },
    });
    if (closed.count !== 1) throw refuse(409, `"${system.name}" is no longer in evaluation, so it can't be closed as Not selected`);
    await logChangeEvent(id, "SYSTEM_NOT_SELECTED", `Closed as Not selected after the Comparison "${comparison.name}"`, actor.id, tx);
  }
}

/**
 * Records the outcome and closes the Comparison (#375): `chosenSystemId` is one Candidate, or null for "None chosen"; `comment` is
 * required. The owner or an Admin. Refused: 403 for anyone else, 409 when it is already closed, has fewer than two Candidates, or
 * the chosen Candidate was rejected at a gate (`evaluationClosedAt`) or closed as Not selected; 400 when the chosen System is not a Candidate.
 * `closeAsNotSelected` lists Candidates not chosen to close as Not selected (#376), by the same rules as `closeCandidatesAsNotSelected`; any that
 * can't be closed refuses the whole request. In one RepeatableRead transaction, every query on `tx`: the figures are read through the Comparison Score loader and frozen into
 * `outcomeSnapshot`, and one Change Event is written on every Candidate saying which was chosen.
 */
export function recordOutcome(actor: Actor, id: string, input: { chosenSystemId: string | null; comment: string; closeAsNotSelected?: string[] }) {
  return afterClosing(
    run(
    async (tx) => {
      const comparison = await loadVisibleLocked(tx, actor, id);
      if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can record the outcome");
      requireOpen(comparison);
      const candidates = await tx.comparisonCandidate.findMany({ where: { comparisonId: id }, select: POSITION_SELECT, orderBy: [{ addedAt: "asc" }, { systemId: "asc" }] });
      if (candidates.length < 2) throw refuse(409, "A Comparison needs at least two Candidates before an outcome can be recorded");
      const chosen = input.chosenSystemId === null ? null : candidates.find((candidate) => candidate.systemId === input.chosenSystemId);
      if (chosen === undefined) throw refuse(400, "The chosen System is not a Candidate in this Comparison");
      if (chosen?.system.status === "NOT_SELECTED") throw refuse(409, "A Candidate that was closed as Not selected can't be chosen. An Admin can reopen it first.");
      if (chosen?.system.evaluationClosedAt) throw refuse(409, "A Candidate that was rejected at a gate can't be chosen");

      const live = await readLiveFigures(tx, candidates.map((candidate) => candidate.systemId));
      const frozen: OutcomeSnapshot["candidates"] = {};
      for (const candidate of candidates) {
        const figures = live.candidates.get(candidate.systemId);
        if (!figures) throw refuse(409, "A Candidate was deleted while the outcome was being recorded. Try again.");
        const { name: _name, ...rest } = figures; // eslint-disable-line @typescript-eslint/no-unused-vars
        frozen[candidate.systemId] = rest;
      }
      const snapshot: OutcomeSnapshot = {
        version: 1,
        chosen: chosen ? { id: chosen.systemId, name: chosen.system.name } : null,
        candidates: frozen,
        controlGroups: live.controlGroups,
        classificationDifferences: live.classificationDifferences,
        vendors: Object.fromEntries(candidates.map((candidate) => [candidate.systemId, { id: candidate.system.vendorId, name: effectiveVendorName(candidate.system) }])),
      };
      await tx.comparison.update({
        where: { id },
        data: { outcomeRecordedAt: new Date(), outcomeRecordedById: actor.id, outcomeComment: input.comment, outcomeSnapshot: snapshot },
      });
      for (const candidate of candidates) {
        const detail = !chosen
          ? `Outcome recorded for the Comparison "${comparison.name}": no Candidate was chosen`
          : chosen.systemId === candidate.systemId
            ? `Outcome recorded for the Comparison "${comparison.name}": this System was chosen`
            : `Outcome recorded for the Comparison "${comparison.name}": "${chosen.system.name}" was chosen`;
        await logChangeEvent(candidate.systemId, "COMPARISON_OUTCOME_RECORDED", detail, actor.id, tx);
      }
      // The offer's choices (#376) close in this transaction too: if any can't be closed, the outcome is not recorded either.
      await closeAsNotSelected(tx, actor, comparison, input.closeAsNotSelected ?? [], chosen?.systemId ?? null);
      return { id };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000 },
  ), input.closeAsNotSelected ?? []);
}

/**
 * Closes Candidates of a closed Comparison as Not selected, afterwards (#376): the same action the Record outcome dialog offers. The owner
 * or an Admin (403 for anyone else, 404 when hidden); 409 when the Comparison is still open (record the outcome first). All or nothing.
 */
export function closeCandidatesAsNotSelected(actor: Actor, id: string, systemIds: string[]) {
  return afterClosing(
    run(
    async (tx) => {
      const comparison = await loadVisibleLocked(tx, actor, id);
      if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can close Candidates as Not selected");
      if (!comparison.outcomeRecordedAt) throw refuse(409, "Record the outcome before closing Candidates as Not selected");
      const stored = await tx.comparison.findUniqueOrThrow({ where: { id }, select: { outcomeSnapshot: true } });
      const chosenId = outcomeSnapshotSchema.parse(stored.outcomeSnapshot).chosen?.id ?? null;
      await closeAsNotSelected(tx, actor, comparison, systemIds, chosenId);
      return { closed: new Set(systemIds).size };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000 },
  ), systemIds);
}

/**
 * Reopens a closed Comparison (#375): the outcome and the frozen figures are cleared, so the page shows live figures again, and every
 * Candidate gets a Change Event. The owner or an Admin; 409 when it is not closed. Systems closed as Not selected (#376) stay closed until an Admin reopens them.
 */
export function reopenComparison(actor: Actor, id: string) {
  return run(
    async (tx) => {
      const comparison = await loadVisibleLocked(tx, actor, id);
      if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can reopen it");
      if (!comparison.outcomeRecordedAt) throw refuse(409, "This Comparison is not closed");
      const candidates = await tx.comparisonCandidate.findMany({ where: { comparisonId: id }, select: { systemId: true }, orderBy: [{ addedAt: "asc" }, { systemId: "asc" }] });
      await tx.comparison.update({ where: { id }, data: { outcomeRecordedAt: null, outcomeRecordedById: null, outcomeComment: null, outcomeSnapshot: Prisma.DbNull } });
      for (const candidate of candidates) {
        await logChangeEvent(candidate.systemId, "COMPARISON_REOPENED", `The Comparison "${comparison.name}" was reopened; its outcome is cleared`, actor.id, tx);
      }
      return { id };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000 },
  );
}

/** Names `userId` a participant. The owner or an Admin; the owner can't also be a participant. */
export function addParticipant(actor: Actor, id: string, userId: string) {
  return run(async (tx) => {
    const comparison = await loadVisibleLocked(tx, actor, id);
    if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can name participants");
    requireOpen(comparison);
    if (userId === comparison.ownerId) throw refuse(400, "The owner is already part of the Comparison");
    const participant = await tx.user.findUnique({ where: { id: userId }, select: { id: true, deactivatedAt: true } });
    if (!participant) throw refuse(400, "That user doesn't exist");
    if (participant.deactivatedAt) throw refuse(400, DEACTIVATED_ASSIGNEE_ERROR);
    if (isParticipant({ id: userId }, comparison)) throw refuse(409, "This user is already a participant");
    return tx.comparisonParticipant.create({ data: { comparisonId: id, userId } });
  });
}

/** Removes a participant. The owner or an Admin. Candidates the participant added stay. */
export function removeParticipant(actor: Actor, id: string, userId: string) {
  return run(async (tx) => {
    const comparison = await loadVisibleLocked(tx, actor, id);
    if (!canManage(actor, comparison)) throw refuse(403, "Only the Comparison's owner or an Admin can remove participants");
    requireOpen(comparison);
    if (!isParticipant({ id: userId }, comparison)) throw refuse(404, "This user is not a participant");
    await tx.comparisonParticipant.delete({ where: { comparisonId_userId: { comparisonId: id, userId } } });
    return { userId };
  });
}

/**
 * The users the owner or an Admin can pick as a participant or, for an Admin, a new owner: everyone with a System-creating role
 * (a participant adds Systems they own, a new owner must be able to own a System). 404 when the Comparison is hidden from `actor`,
 * 403 when they can't manage it.
 */
export async function listComparisonPeople(actor: Actor, id: string): Promise<ComparisonResult<{ users: Awaited<ReturnType<typeof listOwnerCandidates>> }>> {
  const comparison = await prisma.comparison.findFirst({ where: { AND: [{ id }, comparisonsVisibleWhere(actor)] }, select: { ownerId: true } });
  if (!comparison) return { ok: false, status: 404, error: NOT_FOUND };
  if (!canManage(actor, comparison)) return { ok: false, status: 403, error: "Only the Comparison's owner or an Admin can pick people" };
  return { ok: true, users: await listOwnerCandidates() };
}
