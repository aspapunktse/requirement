/**
 * The pure rules of a Risk rating (#634), free of Prisma and server code so the form and the route share them.
 * A rating is an inherent likelihood and impact (1-5 each) and, once made, a residual pair; the score is likelihood x impact
 * (1-25). The residual can't exceed the inherent on either axis, and a residual below the inherent needs a mitigating Control
 * to account for it. A rating with no residual pair or no treatment decision is half-done and counts as not rated.
 */
import { z } from "zod";
import { calendarDate } from "@/lib/risk-remediation";

export const RISK_TREATMENTS = ["MITIGATE", "ACCEPT", "TRANSFER", "AVOID"] as const;
export type RiskTreatmentValue = (typeof RISK_TREATMENTS)[number];

export const RISK_TREATMENT_LABEL: Record<RiskTreatmentValue, string> = {
  MITIGATE: "Mitigate",
  ACCEPT: "Accept",
  TRANSFER: "Transfer",
  AVOID: "Avoid",
};

/** The most mitigating Controls one rating may name. */
export const MAX_RATING_CONTROLS = 50;

const axis = z.number().int().min(1).max(5);

/** The body of `POST …/ratings`. Cross-field rules are checked by `ratingRuleError`, so each refusal says what is wrong. */
export const ratingBodySchema = z
  .object({
    inherentLikelihood: axis,
    inherentImpact: axis,
    residualLikelihood: axis.optional(),
    residualImpact: axis.optional(),
    treatment: z.enum(RISK_TREATMENTS).optional(),
    /** The date of the treatment decision, `YYYY-MM-DD`. */
    treatmentDecidedOn: calendarDate.optional(),
    /** The mitigating Controls, by id. */
    controlIds: z.array(z.string().min(1)).max(MAX_RATING_CONTROLS).default([]),
  })
  .strict();

export type RatingBody = z.infer<typeof ratingBodySchema>;

export const ratingScore = (likelihood: number, impact: number) => likelihood * impact;

/** True when the rating has a residual pair and a treatment decision: only then does the Risk count as rated. */
export function isCompleteRating(rating: {
  residualLikelihood: number | null;
  residualImpact: number | null;
  treatment: string | null;
}): boolean {
  return rating.residualLikelihood !== null && rating.residualImpact !== null && rating.treatment !== null;
}

/** Prisma `where` for a complete rating (a residual pair and a treatment); the same test as `isCompleteRating`. */
export const COMPLETE_RATING_WHERE = { residualLikelihood: { not: null }, residualImpact: { not: null }, treatment: { not: null } } as const;

/**
 * What a Risk's ratings (newest first) say about it: the ONE place the rule lives. Default pending the product owner's answer
 * (#634): the current rating is the latest COMPLETE one; a later half-done row is "in progress" and doesn't hide it. No complete
 * rating means not rated, and no rows at all means a legacy assessment.
 */
export function ratingStatus<T extends { residualLikelihood: number | null; residualImpact: number | null; treatment: string | null }>(
  ratings: T[],
): { state: "legacy" | "not-rated" | "rated"; current: T | null; inProgress: boolean } {
  const current = ratings.find(isCompleteRating) ?? null;
  const inProgress = ratings.length > 0 && !isCompleteRating(ratings[0]);
  return { state: ratings.length === 0 ? "legacy" : current ? "rated" : "not-rated", current, inProgress };
}

/** The first rule a rating breaks (given unique control ids), as a message for a 400, or null when it holds. */
export function ratingRuleError(body: RatingBody): string | null {
  const hasResidualL = body.residualLikelihood !== undefined;
  const hasResidualI = body.residualImpact !== undefined;
  if (hasResidualL !== hasResidualI) return "Give both the residual likelihood and the residual impact, or neither";
  if ((body.treatment === undefined) !== (body.treatmentDecidedOn === undefined)) {
    return "Give both the treatment decision and its date, or neither";
  }
  if (hasResidualL && hasResidualI) {
    if (body.residualLikelihood! > body.inherentLikelihood || body.residualImpact! > body.inherentImpact) {
      return "The residual rating can't be above the inherent rating on either axis";
    }
    const reduced = body.residualLikelihood! < body.inherentLikelihood || body.residualImpact! < body.inherentImpact;
    if (reduced && new Set(body.controlIds).size === 0) {
      return "A residual rating below the inherent rating needs at least one mitigating Control";
    }
  }
  return null;
}
