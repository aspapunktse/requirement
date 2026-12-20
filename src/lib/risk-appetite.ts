/**
 * Risk appetite and appetite breach (#635, #554 slice 2). The Risk appetite is ONE Organization-wide threshold on the residual score
 * (1-25), an App Setting an Admin changes (`risk.appetiteThreshold`; its history is the setting's own APP_SETTING_CHANGED Change Events).
 * A Risk is in breach when it is Open and the residual score of its CURRENT rating (the latest complete one, `ratingStatus`) is strictly
 * above the threshold. Breach is computed on every read and never stored, so a re-rating, a new threshold or a closed Risk clears it
 * by itself. An Accept treatment decision does NOT clear it (product owner, 2026-12-20). A Risk with no complete rating, a legacy
 * assessment included, is never in breach, and a newer half-done rating changes nothing.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { definitionOf, readAppSettings } from "@/lib/app-settings";
import { OPEN_RISK_STATUS } from "@/lib/risk-analysis";
import { COMPLETE_RATING_WHERE, ratingScore } from "@/lib/risk-rating-rules";

export const RISK_APPETITE_KEY = "risk.appetiteThreshold" as const;

/** The threshold in force: the saved value, or the default when none is saved. Reads on the caller's client (`tx` inside a transaction). */
export async function readRiskAppetiteThreshold(client: Pick<Prisma.TransactionClient, "appSetting"> = prisma): Promise<number> {
  const setting = (await readAppSettings(client)).find((entry) => entry.key === RISK_APPETITE_KEY);
  return typeof setting?.value === "number" ? setting.value : (definitionOf(RISK_APPETITE_KEY).default as number);
}

type ResidualPair = { residualLikelihood: number | null; residualImpact: number | null };

/** The current residual score of a complete rating, or null when it has no residual pair. */
export const residualScoreOf = (rating: ResidualPair | null | undefined): number | null =>
  rating && rating.residualLikelihood !== null && rating.residualImpact !== null ? ratingScore(rating.residualLikelihood, rating.residualImpact) : null;

/** The one rule: strictly above the threshold. A score equal to it is within appetite. */
export const isAboveAppetite = (score: number | null, threshold: number): boolean => score !== null && score > threshold;

export type AppetiteBreach = { score: number; threshold: number };

/** Prisma `select` for a Risk's current rating: its latest complete one (a newer half-done rating doesn't replace it). */
export const CURRENT_RATING_SELECT = {
  where: COMPLETE_RATING_WHERE,
  orderBy: [{ ratedAt: "desc" }, { id: "desc" }],
  take: 1,
  select: { residualLikelihood: true, residualImpact: true },
} as const satisfies Prisma.Risk$ratingsArgs;

/** The breach a Risk has, from its status and its current rating (as `CURRENT_RATING_SELECT` reads it); null when it has none. */
export function breachOf(risk: { status: string; ratings: ResidualPair[] }, threshold: number): AppetiteBreach | null {
  if (risk.status !== OPEN_RISK_STATUS) return null;
  const score = residualScoreOf(risk.ratings[0]);
  return isAboveAppetite(score, threshold) ? { score: score!, threshold } : null;
}

/** The text a breach reads as wherever a Risk is listed. */
export const breachText = (breach: AppetiteBreach) => `above risk appetite (residual ${breach.score}, appetite ${breach.threshold})`;
