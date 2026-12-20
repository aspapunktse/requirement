import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canReadOrganizationRisks } from "@/lib/risk-roles";
import { SYSTEM_RISK_WHERE } from "@/lib/risks";
import type { RiskSourceValue } from "@/lib/risk-source";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { canLogRisk } from "@/lib/risks";
import { breachOf, readRiskAppetiteThreshold, type AppetiteBreach } from "@/lib/risk-appetite";
import { ratingStatus } from "@/lib/risk-rating-rules";
import { getCurrentRubric } from "@/lib/risk-ratings";
import { ROLES_ALLOWED_TO_MANAGE_RISK_STATUS } from "@/lib/risk-roles";

/** One row of the cross-System Risk register (#322). Plain values, so the page can hand it to a client component. */
export type RiskRegisterRow = {
  id: string;
  title: string;
  /** The System, or null for an Organization Risk. */
  system: { id: string; name: string } | null;
  source: RiskSourceValue;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  likelihood: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: "OPEN" | "MITIGATED" | "ACCEPTED" | "TRANSFERRED" | "CLOSED";
  owner: { id: string; name: string } | null;
  /** ISO timestamp. */
  createdAt: string;
  /**
   * What its ratings say (#634, #636): `legacy` (never rated, only the severity above), `not-rated` (a rating started but no complete
   * one) or `rated`. `inherent` and `residual` are the CURRENT rating's pairs (the latest complete one); null unless rated.
   */
  rating: {
    state: "legacy" | "not-rated" | "rated";
    inherent: { likelihood: number; impact: number } | null;
    residual: { likelihood: number; impact: number } | null;
    /** A newer half-done rating exists beside the current one. */
    inProgress: boolean;
  };
  /** The Appetite breach (#635), computed on this read from the current rating and the threshold; null when there is none. */
  breach: AppetiteBreach | null;
  /** May the reader record a rating of this Risk (System Risk: who may log one; Organization Risk: Admin and Risk Owner). */
  canRate: boolean;
};

export type RiskRegisterData = {
  rows: RiskRegisterRow[];
  /** The Risk appetite in force (#635), read on the same snapshot as the rows. */
  threshold: number;
  /** The current rubric: its version and the label of every level, for the heat map's axes; null when none is set up. */
  rubric: { version: number; likelihood: string[]; impact: string[] } | null;
};

/**
 * Every Risk the user may see, newest first: those on Systems they may see (`visibleSystemsWhere`, the
 * rule `GET /api/systems/[id]/risks` uses) and, for the roles that may read them, the Organization Risks.
 * Read-only; managing a Risk stays on its System page or `/risks/organization`. The reads share one
 * RepeatableRead snapshot, every query on the transaction client.
 */
export async function loadRiskRegister(user: { id: string; role: UserRole }): Promise<RiskRegisterData> {
  const loaded = await prisma.$transaction(
    async (tx) => {
      const systemWhere = await visibleSystemsWhere(user, tx);
      const risks = await tx.risk.findMany({
        where: {
          OR: [
            { ...SYSTEM_RISK_WHERE, system: systemWhere },
            ...(canReadOrganizationRisks(user) ? [{ systemId: null }] : []),
          ],
        },
        select: {
          id: true,
          title: true,
          source: true,
          severity: true,
          likelihood: true,
          status: true,
          createdAt: true,
          system: { select: { id: true, name: true, ownerId: true } },
          owner: { select: { id: true, name: true } },
          ratings: {
            orderBy: [{ ratedAt: "desc" }, { id: "desc" }],
            select: { inherentLikelihood: true, inherentImpact: true, residualLikelihood: true, residualImpact: true, treatment: true },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      const threshold = await readRiskAppetiteThreshold(tx);
      const rubric = await getCurrentRubric(tx);
      return { risks, threshold, rubric };
    },
    READ_SNAPSHOT,
  );
  const rows = loaded.risks.map(({ ratings, system, ...risk }): RiskRegisterRow => {
    const status = ratingStatus(ratings);
    const current = status.current;
    return {
      ...risk,
      system: system ? { id: system.id, name: system.name } : null,
      createdAt: risk.createdAt.toISOString(),
      rating: {
        state: status.state,
        inherent: current ? { likelihood: current.inherentLikelihood, impact: current.inherentImpact } : null,
        residual: current ? { likelihood: current.residualLikelihood!, impact: current.residualImpact! } : null,
        inProgress: status.inProgress,
      },
      breach: breachOf({ status: risk.status, ratings: current ? [current] : [] }, loaded.threshold),
      canRate: system ? canLogRisk(user, system) : ROLES_ALLOWED_TO_MANAGE_RISK_STATUS.includes(user.role),
    };
  });
  const labels = (axis: "LIKELIHOOD" | "IMPACT") =>
    (loaded.rubric?.levels ?? []).filter((level) => level.axis === axis).sort((a, b) => a.level - b.level).map((level) => level.label);
  return {
    rows,
    threshold: loaded.threshold,
    rubric: loaded.rubric ? { version: loaded.rubric.version, likelihood: labels("LIKELIHOOD"), impact: labels("IMPACT") } : null,
  };
}
