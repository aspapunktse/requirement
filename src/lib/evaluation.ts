import { userLabel } from "@/lib/active-user";
import type { EvaluationStage, EvaluationTrack, Prisma, RecommendationKind, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logChangeEvent } from "@/lib/change-events";
import { canSeeDecider, memberGroupIds } from "@/lib/approvals";
import { firstRoundControlIdsForSystem } from "@/lib/first-round";
import { getApplicableControls, getUnaddressedMandatoryControls } from "@/lib/control-assessments";
import { canRecordRiskAnalysis, hasCompletedRiskAnalysisSince } from "@/lib/risk-analysis";
import { canSubmit } from "@/lib/system-permissions";
import { lockSystem } from "@/lib/system-lock";
import { isBelowInformationTypes } from "@/lib/information-type-floor";
import { readSystemInformationTypes } from "@/lib/system-information-types";
import { belowInformationTypesMessage } from "@/lib/submit-classification";
import { BASE_REVIEW_STEP_NAME } from "@/lib/review-participation";
import { documentationStatusFor } from "@/lib/system-documentation";
import { readOg1, trackFromVerdicts, userCanGiveVerdict } from "@/lib/evaluation-og1";
import { canDecideAtGate, readGateDecisions, sendBackTargets, type GateDecisionView } from "@/lib/gate-decisions";
import { hasAdviseAgainst, OAG_STAGES, readLiveRecommendations, readOagReview, userCanRecommend } from "@/lib/evaluation-oag";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScopeOrNull } from "@/lib/effective-framework-scope";

/**
 * Staged evaluation, up to OG1 (#328, PRD 0002, ADR 0014): the first-round readiness checklist, the submit that moves a System from
 * its first round to OG1, and the view the Evaluation tab reads. The OG1 verdicts themselves are in `evaluation-og1.ts`.
 */

type Tx = Prisma.TransactionClient;

/** The text of the 409 the first-round submit gives when a System isn't in its first round. */
export const NOT_IN_FIRST_ROUND = "This System isn't in its first round";

export type FirstRoundReadiness = {
  hasBusinessSystemOwner: boolean;
  /** The System has a Sensitivity Level (ADR 0011), which decides which Controls apply. */
  hasSensitivityLevel: boolean;
  /** Set when the level is below the System's Information Types (ADR 0012): the text naming the types and the level to raise to. */
  belowInformationTypes: string | null;
  riskAnalysisCompleted: boolean;
  mandatoryTotal: number;
  /** The mandatory first-round Controls that have no Assessment yet. */
  mandatoryMissing: { code: string; title: string }[];
  ready: boolean;
};

/**
 * What a System still lacks before its first round can be submitted (F-ST.2): a Business System Owner, a Risk Analysis completed
 * since it entered the first round, and an Assessment on every mandatory first-round Control (the classic submit's rule, over the
 * first-round Controls only). Read on `tx`.
 */
export async function readFirstRoundReadiness(tx: Tx, systemId: string): Promise<FirstRoundReadiness | null> {
  const system = withEffectiveScopeOrNull(
    await tx.system.findUnique({
      where: { id: systemId },
      include: { deploymentFacets: { select: { id: true } }, ...EFFECTIVE_SCOPE_SELECT },
    }),
  );
  if (!system || !system.evaluationStage) return null;
  const firstRound = await firstRoundControlIdsForSystem(systemId, { db: tx });
  const applicable = await getApplicableControls(system, { controlIds: [...firstRound] }, tx);
  const mandatoryTotal = applicable.filter((control) => control.mandatory).length;
  const unaddressed = await getUnaddressedMandatoryControls(system, tx);
  const mandatoryMissing = unaddressed.filter((control) => firstRound.has(control.id)).map((control) => ({ code: control.code, title: control.title }));
  const riskAnalysisCompleted = system.evaluationStageEnteredAt
    ? await hasCompletedRiskAnalysisSince(tx, systemId, system.evaluationStageEnteredAt)
    : false;
  const hasBusinessSystemOwner = system.businessSystemOwnerId !== null;
  const hasSensitivityLevel = system.sensitivityLevel !== null;
  const types = await readSystemInformationTypes(tx, systemId);
  const belowInformationTypes = hasSensitivityLevel && isBelowInformationTypes(system.sensitivityLevel, types) ? await belowInformationTypesMessage(tx, types) : null;
  return {
    hasBusinessSystemOwner,
    hasSensitivityLevel,
    belowInformationTypes,
    riskAnalysisCompleted,
    mandatoryTotal,
    mandatoryMissing,
    ready: hasBusinessSystemOwner && hasSensitivityLevel && belowInformationTypes === null && riskAnalysisCompleted && mandatoryMissing.length === 0,
  };
}

/** The 409 text naming everything that is missing. */
export function firstRoundRefusal(readiness: FirstRoundReadiness): string {
  const missing: string[] = [];
  if (!readiness.hasBusinessSystemOwner) missing.push("a Business System Owner");
  if (!readiness.hasSensitivityLevel) missing.push("a Sensitivity Level (it decides which Controls apply)");
  if (readiness.belowInformationTypes) missing.push(`a Sensitivity Level that meets its Information Types (${readiness.belowInformationTypes.replace(/^Cannot submit: /, "")})`);
  if (!readiness.riskAnalysisCompleted) missing.push("a completed Risk Analysis");
  if (readiness.mandatoryMissing.length > 0) {
    missing.push(`an Assessment on the mandatory first-round Controls ${readiness.mandatoryMissing.map((c) => `${c.code} (${c.title})`).join(", ")}`);
  }
  return `Cannot submit the first round: it needs ${missing.join("; ")}`;
}

export type SubmitFirstRoundResult = { ok: true; stage: "OG1" } | { ok: false; status: 409; error: string };

/**
 * Moves a System from its first round to OG1, for its owner or an Admin (the route checks that). Takes the System lock first, so two
 * submits can't both pass; refuses with 409 (nothing written) when the System isn't in its first round or the readiness isn't met;
 * otherwise sets the stage and the time it was entered, and writes the Change Event, in the one transaction.
 */
export async function submitFirstRound(systemId: string, actorId: string): Promise<SubmitFirstRoundResult> {
  return prisma.$transaction(
    async (tx): Promise<SubmitFirstRoundResult> => {
      await lockSystem(tx, systemId);
      const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationStage: true } });
      if (system?.evaluationStage !== "FIRST_ROUND") return { ok: false, status: 409, error: NOT_IN_FIRST_ROUND };
      const readiness = await readFirstRoundReadiness(tx, systemId);
      if (!readiness || !readiness.ready) {
        return { ok: false, status: 409, error: readiness ? firstRoundRefusal(readiness) : NOT_IN_FIRST_ROUND };
      }
      await tx.system.update({ where: { id: systemId }, data: { evaluationStage: "OG1", evaluationStageEnteredAt: new Date() } });
      await logChangeEvent(systemId, "EVALUATION_STAGE_CHANGED", "First round submitted: moved to OG1", actorId, tx);
      return { ok: true, stage: "OG1" };
    },
    { timeout: 15_000 },
  );
}

/** The text of the 409 the first-documentation submit gives when a System isn't at that stage. */
export const NOT_IN_FIRST_DOCUMENTATION = "This System isn't at First documentation";

export type FirstDocumentationReadiness = {
  /** The first-documentation Document Requirements (on the System's Track) not marked provided. */
  documentsMissing: { id: string; name: string }[];
  ready: boolean;
};

/** What a System still lacks before its first documentation can be submitted (F-ST.4): every Full-track first-documentation Document Requirement provided. Read on `tx`. */
export async function readFirstDocumentationReadiness(tx: Tx, systemId: string): Promise<FirstDocumentationReadiness | null> {
  const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationStage: true, evaluationTrack: true } });
  if (!system || !system.evaluationStage) return null;
  const documents = await documentationStatusFor(tx, systemId, "FIRST_DOCUMENTATION", system.evaluationTrack);
  return { documentsMissing: documents.missing, ready: documents.allProvided };
}

/** The 409 text naming what is missing. */
export function firstDocumentationRefusal(readiness: FirstDocumentationReadiness): string {
  return `Cannot submit the first documentation: it needs the Document Requirements ${readiness.documentsMissing.map((d) => d.name).join(", ")} provided`;
}

export type SubmitFirstDocumentationResult = { ok: true; stage: "OAG_REVIEW_1" } | { ok: false; status: 409; error: string };

/**
 * Submits a System's first documentation, moving it to the OAG review, for its owner or an Admin (the route checks that). Same shape as
 * `submitSecondRound`: System lock first, 409 with nothing written when the System isn't at First documentation or a Document
 * Requirement isn't provided, stage and Change Event in the one transaction. The time the stage is entered is what the Recommendations count from.
 */
export async function submitFirstDocumentation(systemId: string, actorId: string): Promise<SubmitFirstDocumentationResult> {
  return prisma.$transaction(
    async (tx): Promise<SubmitFirstDocumentationResult> => {
      await lockSystem(tx, systemId);
      const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationStage: true } });
      if (system?.evaluationStage !== "FIRST_DOCUMENTATION") return { ok: false, status: 409, error: NOT_IN_FIRST_DOCUMENTATION };
      const readiness = await readFirstDocumentationReadiness(tx, systemId);
      if (!readiness || !readiness.ready) {
        return { ok: false, status: 409, error: readiness ? firstDocumentationRefusal(readiness) : NOT_IN_FIRST_DOCUMENTATION };
      }
      await tx.system.update({ where: { id: systemId }, data: { evaluationStage: "OAG_REVIEW_1", evaluationStageEnteredAt: new Date() } });
      await logChangeEvent(systemId, "EVALUATION_STAGE_CHANGED", "First documentation submitted: moved to the OAG review", actorId, tx);
      return { ok: true, stage: "OAG_REVIEW_1" };
    },
    { timeout: 15_000 },
  );
}

/** The text of the 409 the second-round submit gives when a System isn't in its second round. */
export const NOT_IN_SECOND_ROUND = "This System isn't in its second round";

export type SecondRoundReadiness = {
  /** Every applicable mandatory Control, first round ones included. */
  mandatoryTotal: number;
  /** The mandatory Controls that have no Assessment yet. */
  mandatoryMissing: { code: string; title: string }[];
  /** The second-round Document Requirements (on the System's Track) not marked provided. */
  documentsMissing: { id: string; name: string }[];
  ready: boolean;
};

/**
 * What a System still lacks before its second round can be submitted (F-ST.2): an Assessment on every applicable mandatory Control
 * (the classic submit's rule, over all of them) and every second-round Document Requirement on its Track provided. Read on `tx`.
 */
export async function readSecondRoundReadiness(tx: Tx, systemId: string): Promise<SecondRoundReadiness | null> {
  const system = withEffectiveScopeOrNull(
    await tx.system.findUnique({
      where: { id: systemId },
      include: { deploymentFacets: { select: { id: true } }, ...EFFECTIVE_SCOPE_SELECT },
    }),
  );
  if (!system || !system.evaluationStage) return null;
  const applicable = await getApplicableControls(system, {}, tx);
  const mandatoryTotal = applicable.filter((control) => control.mandatory).length;
  const unaddressed = await getUnaddressedMandatoryControls(system, tx);
  const mandatoryMissing = unaddressed.map((control) => ({ code: control.code, title: control.title }));
  const documents = await documentationStatusFor(tx, systemId, "SECOND_ROUND", system.evaluationTrack);
  return { mandatoryTotal, mandatoryMissing, documentsMissing: documents.missing, ready: mandatoryMissing.length === 0 && documents.allProvided };
}

/** The 409 text naming everything that is missing. */
export function secondRoundRefusal(readiness: SecondRoundReadiness): string {
  const missing: string[] = [];
  if (readiness.mandatoryMissing.length > 0) {
    missing.push(`an Assessment on the mandatory Controls ${readiness.mandatoryMissing.map((c) => `${c.code} (${c.title})`).join(", ")}`);
  }
  if (readiness.documentsMissing.length > 0) {
    missing.push(`the Document Requirements ${readiness.documentsMissing.map((d) => d.name).join(", ")} provided`);
  }
  return `Cannot submit the second round: it needs ${missing.join("; ")}`;
}

export type SubmitSecondRoundResult = { ok: true; stage: "RISK_ANALYSIS_2" } | { ok: false; status: 409; error: string };

/**
 * Submits a System's second round, moving it to the Risk Analysis stage, for its owner or an Admin (the route checks that). Same shape
 * as `submitFirstRound`: System lock first, 409 with nothing written when it isn't in its second round or the readiness isn't met,
 * stage and Change Event in the one transaction. The time the stage is entered is what the Risk Analysis has to be completed after.
 */
export async function submitSecondRound(systemId: string, actorId: string): Promise<SubmitSecondRoundResult> {
  return prisma.$transaction(
    async (tx): Promise<SubmitSecondRoundResult> => {
      await lockSystem(tx, systemId);
      const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationStage: true } });
      if (system?.evaluationStage !== "SECOND_ROUND") return { ok: false, status: 409, error: NOT_IN_SECOND_ROUND };
      const readiness = await readSecondRoundReadiness(tx, systemId);
      if (!readiness || !readiness.ready) {
        return { ok: false, status: 409, error: readiness ? secondRoundRefusal(readiness) : NOT_IN_SECOND_ROUND };
      }
      await tx.system.update({ where: { id: systemId }, data: { evaluationStage: "RISK_ANALYSIS_2", evaluationStageEnteredAt: new Date() } });
      await logChangeEvent(systemId, "EVALUATION_STAGE_CHANGED", "Second round submitted: moved to Risk Analysis", actorId, tx);
      return { ok: true, stage: "RISK_ANALYSIS_2" };
    },
    { timeout: 15_000 },
  );
}

/**
 * Called in the transaction that completes a Risk Analysis: a System waiting at the Risk Analysis stage moves on when the analysis was
 * completed after the stage began: a Self-track System to OG3, a Full-track one to the second OAG review (#332). Locks the System
 * itself. Returns whether it moved.
 */
export async function advanceAfterRiskAnalysis(tx: Tx, systemId: string, actorId: string): Promise<boolean> {
  await lockSystem(tx, systemId);
  const system = await tx.system.findUnique({ where: { id: systemId }, select: { evaluationStage: true, evaluationTrack: true, evaluationStageEnteredAt: true } });
  if (system?.evaluationStage !== "RISK_ANALYSIS_2" || !system.evaluationTrack || !system.evaluationStageEnteredAt) return false;
  if (!(await hasCompletedRiskAnalysisSince(tx, systemId, system.evaluationStageEnteredAt))) return false;
  const next = system.evaluationTrack === "FULL" ? "OAG_REVIEW_2" : "OG3";
  await tx.system.update({ where: { id: systemId }, data: { evaluationStage: next, evaluationStageEnteredAt: new Date() } });
  await logChangeEvent(systemId, "EVALUATION_STAGE_CHANGED", `Risk Analysis completed: moved to ${next === "OG3" ? "OG3" : "the OAG review"}`, actorId, tx);
  return true;
}

export type EvaluationVerdictView = {
  verdict: EvaluationTrack;
  comment: string;
  givenAt: string;
  /** The person's name, only for a viewer who may see who decided; otherwise null (shown as the group's). */
  by: string | null;
};

export type EvaluationParticipantView = {
  reviewGroupId: string | null;
  name: string;
  verdict: EvaluationVerdictView | null;
  reopened: { at: string; reason: string } | null;
  /** Whether the viewer may give this participant's verdict now. */
  canGive: boolean;
};

export type EvaluationRecommendationView = {
  kind: RecommendationKind;
  comment: string;
  givenAt: string;
  /** The person's name, only for a viewer who may see who decided; otherwise null (shown as the group's). */
  by: string | null;
};

export type EvaluationOagParticipantView = {
  reviewGroupId: string | null;
  name: string;
  recommendation: EvaluationRecommendationView | null;
  reopened: { at: string; reason: string } | null;
  /** Whether the viewer may give this participant's Recommendation now. */
  canGive: boolean;
};

export type OagReviewView = { open: boolean; participants: EvaluationOagParticipantView[] };

/** A gate the Business System Owner decides: whether the viewer decides, and the stages the System can be sent back to. */
export type GateView = { canDecide: boolean; sendBackTargets: EvaluationStage[] };

export type EvaluationView = {
  stage: EvaluationStage;
  track: EvaluationTrack | null;
  stageEnteredAt: string;
  /** The viewer may submit the first round (owner or Admin). */
  canSubmit: boolean;
  /** Present while the System is in its first round. */
  firstRound: FirstRoundReadiness | null;
  /** Present while the System is in its second round. */
  secondRound: SecondRoundReadiness | null;
  /** The viewer may record and complete the Risk Analysis the System waits for (see `canRecordRiskAnalysis`). */
  canRecordRiskAnalysis: boolean;
  /** The OG1 participants: live while at OG1, the closed verdicts after. */
  og1: { open: boolean; participants: EvaluationParticipantView[]; track: EvaluationTrack | null } | null;
  /** Present while the System is at First documentation (#331). */
  firstDocumentation: FirstDocumentationReadiness | null;
  /** The first OAG review's groups (before OG2): live while at it, the Recommendations that decided it after (Full track, from OG2 on). */
  oag: OagReviewView | null;
  /** The second OAG review's groups (before OG3, #332): live while at it, the Recommendations that decided it from OG3 on (Full track); else null. */
  oag2: OagReviewView | null;
  /** The written justification for proceeding at OG2 against an Advise-against, once the System has proceeded. */
  og2Justification: string | null;
  /** The decisions made at gates so far (#330), oldest first. */
  decisions: GateDecisionView[];
  /** Rejected at a gate: the System is closed and read-only for every role. False for a Not selected System (`notSelected`), which is closed too. */
  closed: boolean;
  /** Closed as Not selected after a Comparison (#376): read-only for every role until an Admin reopens it. It keeps its stage and Track. */
  notSelected: boolean;
  /** The gate it was rejected at, when closed. */
  closedAt: EvaluationStage | null;
  /** Authorized to operate at OG3 (ATO): the System is Approved and waits to be marked Onboarded (or already is). */
  authorized: boolean;
  /** Present while the System waits at OG3 for a decision: whether the viewer decides, the stages it can be sent back to, and whether either OAG review advises against (a justification is then needed to authorize). */
  og3: (GateView & { adviseAgainst: boolean }) | null;
  /** Present while the System waits at Qualification (#331). */
  qualification: GateView | null;
  /** Present while the System waits at OG2 (#331); `adviseAgainst` tells the form to ask for a justification when it proceeds. */
  og2: (GateView & { adviseAgainst: boolean }) | null;
};

/**
 * What the Evaluation tab shows, in one RepeatableRead snapshot. Null unless the System is staged. A verdict is shown as its
 * participant's (the group's); the person's name only to a viewer `canSeeDecider` allows.
 */
export async function loadEvaluationView(viewer: { id: string; role: UserRole }, systemId: string): Promise<EvaluationView | null> {
  const groupIds = await memberGroupIds(viewer.id);
  return prisma.$transaction(
    async (tx) => {
      const system = await tx.system.findUnique({ where: { id: systemId }, select: { id: true, ownerId: true, businessSystemOwnerId: true, status: true, evaluationStage: true, evaluationTrack: true, evaluationStageEnteredAt: true, evaluationClosedAt: true } });
      if (!system || !system.evaluationStage || !system.evaluationStageEnteredAt) return null;
      const stage = system.evaluationStage;
      const groups = new Set(groupIds);
      const nameOfPerson = async (ids: string[]) => new Map((await tx.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, deactivatedAt: true } })).map((u) => [u.id, userLabel(u)]));

      let og1: EvaluationView["og1"] = null;
      if (stage === "OG1") {
        const state = await readOg1(tx, systemId);
        const people = await nameOfPerson(state?.participants.flatMap((p) => (p.verdict ? [p.verdict.verdictById] : [])) ?? []);
        og1 = {
          open: true,
          track: null,
          participants: (state?.participants ?? []).map((p) => ({
            reviewGroupId: p.reviewGroupId,
            name: p.name,
            verdict: p.verdict
              ? {
                  verdict: p.verdict.verdict,
                  comment: p.verdict.comment,
                  givenAt: p.verdict.givenAt.toISOString(),
                  by: canSeeDecider(viewer, system.ownerId, groups, p) ? (people.get(p.verdict.verdictById) ?? null) : null,
                }
              : null,
            reopened: p.reopened ? { at: p.reopened.at.toISOString(), reason: p.reopened.reason } : null,
            canGive: p.verdict === null && userCanGiveVerdict(viewer, system.ownerId, groups, p.reviewGroupId),
          })),
        };
      } else if (stage !== "FIRST_ROUND") {
        // OG1 has closed: show the verdicts that decided it (the live ones), as the groups'.
        const rows = await tx.trackVerdict.findMany({
          where: { systemId, voidedAt: null },
          include: { reviewGroup: { select: { name: true } } },
          orderBy: [{ givenAt: "asc" }, { id: "asc" }],
        });
        const people = await nameOfPerson(rows.map((row) => row.verdictById));
        og1 = {
          open: false,
          track: rows.length > 0 ? trackFromVerdicts(rows) : system.evaluationTrack,
          participants: rows
            .sort((a, b) => (a.reviewGroupId === null ? -1 : b.reviewGroupId === null ? 1 : (a.reviewGroup?.name ?? "").localeCompare(b.reviewGroup?.name ?? "")))
            .map((row) => ({
              reviewGroupId: row.reviewGroupId,
              name: row.reviewGroup?.name ?? BASE_REVIEW_STEP_NAME,
              verdict: {
                verdict: row.verdict,
                comment: row.comment,
                givenAt: row.givenAt.toISOString(),
                by: canSeeDecider(viewer, system.ownerId, groups, row) ? (people.get(row.verdictById) ?? null) : null,
              },
              reopened: null,
              canGive: false,
            })),
        };
      }

      // The OAG reviews: live while at one; after it (Full track) the Recommendations that decided it, as the groups'.
      let oag: EvaluationView["oag"] = null;
      let og2Justification: string | null = null;
      const toView = (recommendation: { kind: RecommendationKind; comment: string; givenAt: Date }, by: string | null): EvaluationRecommendationView => ({
        kind: recommendation.kind,
        comment: recommendation.comment,
        givenAt: recommendation.givenAt.toISOString(),
        by,
      });
      const reviewOf = (review: NonNullable<Awaited<ReturnType<typeof readOagReview>>>, canSeeBy: Map<string, string>): OagReviewView => ({
        open: true,
        participants: review.participants.map((p) => ({
          reviewGroupId: p.reviewGroupId,
          name: p.name,
          recommendation: p.recommendation ? toView(p.recommendation, canSeeDecider(viewer, system.ownerId, groups, p) ? (canSeeBy.get(p.recommendation.givenById) ?? null) : null) : null,
          reopened: p.reopened ? { at: p.reopened.at.toISOString(), reason: p.reopened.reason } : null,
          canGive: p.recommendation === null && userCanRecommend(viewer, system.ownerId, groups, p.reviewGroupId),
        })),
      });
      const liveReview = async (): Promise<OagReviewView> => {
        const review = await readOagReview(tx, systemId);
        if (!review) return { open: true, participants: [] };
        return reviewOf(review, await nameOfPerson(review.participants.flatMap((p) => (p.recommendation ? [p.recommendation.givenById] : []))));
      };
      const closedReview = async (reviewStage: "OAG_REVIEW_1" | "OAG_REVIEW_2"): Promise<OagReviewView> => {
        const rows = await readLiveRecommendations(tx, systemId, reviewStage);
        const people = await nameOfPerson(rows.map((row) => row.givenById));
        return {
          open: false,
          participants: rows.map((row) => ({
            reviewGroupId: row.reviewGroupId,
            name: row.reviewGroup?.name ?? BASE_REVIEW_STEP_NAME,
            recommendation: toView(row, canSeeDecider(viewer, system.ownerId, groups, row) ? (people.get(row.givenById) ?? null) : null),
            reopened: null,
            canGive: false,
          })),
        };
      };
      const full = system.evaluationTrack === "FULL";
      let oag2: EvaluationView["oag2"] = null;
      if (stage === "OAG_REVIEW_1") oag = await liveReview();
      else if (full && ["OG2", "SECOND_ROUND", "RISK_ANALYSIS_2", "OAG_REVIEW_2", "OG3"].includes(stage)) oag = await closedReview("OAG_REVIEW_1");
      if (stage === "OAG_REVIEW_2") oag2 = await liveReview();
      else if (full && stage === "OG3") oag2 = await closedReview("OAG_REVIEW_2");
      if (full && !["FIRST_ROUND", "OG1", "QUALIFICATION", "FIRST_DOCUMENTATION", "OAG_REVIEW_1", "OG2"].includes(stage)) {
        const proceeded = await tx.gateDecision.findFirst({ where: { systemId, gate: "OG2", outcome: "AUTHORIZE" }, orderBy: [{ decidedAt: "desc" }, { id: "desc" }], select: { justification: true } });
        og2Justification = proceeded?.justification ?? null;
      }
      const gateView = (gate: "QUALIFICATION" | "OG2" | "OG3"): GateView | null =>
        stage === gate && system.evaluationClosedAt === null && system.status === "DRAFT"
          ? { canDecide: canDecideAtGate(viewer, system), sendBackTargets: sendBackTargets(system.evaluationTrack, gate) }
          : null;
      const og2Gate = gateView("OG2");
      const og3Gate = gateView("OG3");
      const decisions = await readGateDecisions(tx, systemId);

      return {
        stage,
        track: system.evaluationTrack,
        stageEnteredAt: system.evaluationStageEnteredAt.toISOString(),
        canSubmit: canSubmit(viewer, system),
        firstRound: stage === "FIRST_ROUND" ? await readFirstRoundReadiness(tx, systemId) : null,
        secondRound: stage === "SECOND_ROUND" ? await readSecondRoundReadiness(tx, systemId) : null,
        canRecordRiskAnalysis: canRecordRiskAnalysis(viewer, system),
        og1,
        firstDocumentation: stage === "FIRST_DOCUMENTATION" ? await readFirstDocumentationReadiness(tx, systemId) : null,
        oag,
        oag2,
        og2Justification,
        decisions,
        closed: system.evaluationClosedAt !== null && system.status !== "NOT_SELECTED",
        notSelected: system.status === "NOT_SELECTED",
        closedAt: system.evaluationClosedAt !== null && system.status !== "NOT_SELECTED" ? ([...decisions].reverse().find((decision) => decision.outcome === "REJECT")?.gate ?? stage) : null,
        authorized: stage === "OG3" && system.evaluationClosedAt === null && system.status !== "DRAFT",
        og3: og3Gate ? { ...og3Gate, adviseAgainst: await hasAdviseAgainst(tx, systemId, OAG_STAGES) } : null,
        qualification: gateView("QUALIFICATION"),
        og2: og2Gate ? { ...og2Gate, adviseAgainst: await hasAdviseAgainst(tx, systemId) } : null,
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
