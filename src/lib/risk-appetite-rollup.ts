/**
 * The Risk appetite roll-up of a Business Risk Owner's portfolio (#636, #554 slice 3), as the picked design (#633) shows it: for each
 * Business Unit the number of Risks that are rated, not rated and in breach (Appetite breach, #635), summed over its Systems; and, for
 * a Business Area, a card per Business Unit plus a total pooled over the area's Systems, each System once (`systemsOfBusinessArea`,
 * #665), so the total can be less than the sum of the unit cards.
 *
 * What is counted (defaults pending the product owner, flagged in the PR): the OPEN Risks of a System (Organization Risks belong to no
 * System and are in no Business Unit; a Risk that isn't Open can't be in breach and isn't work to do). "Rated" is a Risk with a
 * complete current rating (the latest complete one, `CURRENT_RATING_SELECT`); "not rated" is every other open Risk, a legacy
 * assessment and a half-done rating alike. So rated + not rated is the open Risks.
 *
 * Who reads what: an Admin sees every Business Unit and Business Area; a Business Risk Owner sees the Business Units of their
 * portfolio (assigned directly or through an assigned Business Area, `getAssignedScope`) and the Business Areas assigned to them,
 * never a System outside it. Every read here is on ONE RepeatableRead snapshot, with the transaction client throughout.
 */
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { OPEN_RISK_STATUS } from "@/lib/risk-analysis";
import { CURRENT_RATING_SELECT, breachOf, readRiskAppetiteThreshold } from "@/lib/risk-appetite";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { systemsOfBusinessArea } from "@/lib/business-area";

export type RiskCounts = { rated: number; notRated: number; inBreach: number };
export type SystemRiskCounts = RiskCounts & { id: string; name: string };
export type BusinessUnitRollup = RiskCounts & { id: string; name: string; systems: SystemRiskCounts[] };
export type BusinessAreaRollup = {
  id: string;
  name: string;
  /** One card per Business Unit in the area. */
  units: BusinessUnitRollup[];
  /** Pooled over the area's Systems, each once: can be less than the sum of the unit cards when a System is in several of the units. */
  total: RiskCounts & { systemCount: number };
};
export type RiskAppetiteRollup = {
  threshold: number;
  /** The Business Units of the reader's portfolio. */
  businessUnits: BusinessUnitRollup[];
  /** The Business Areas the reader may switch to. Empty means there is no Business Area view. */
  businessAreas: { id: string; name: string }[];
  /** The Business Area asked for, or null when none was. */
  area: BusinessAreaRollup | null;
};

export type RollupResult = { kind: "ok"; rollup: RiskAppetiteRollup } | { kind: "area-forbidden" } | { kind: "area-not-found" };

const none = (): RiskCounts => ({ rated: 0, notRated: 0, inBreach: 0 });

/**
 * The roll-up for `user` (an Admin or a Business Risk Owner; the route checks the role), with the Business Area `businessAreaId` when
 * asked for. A Business Risk Owner asking for an area that isn't assigned to them gets `area-forbidden`, an unknown id `area-not-found`.
 */
export async function loadRiskAppetiteRollup(user: { id: string; role: string }, businessAreaId?: string): Promise<RollupResult> {
  return prisma.$transaction(async (tx): Promise<RollupResult> => {
    const isAdmin = user.role === "ADMIN";
    const scope = isAdmin ? null : await getAssignedScope(user.id, tx);

    const units = await tx.businessUnit.findMany({
      where: scope ? { id: { in: scope.businessUnitIds } } : {},
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    const areas = await tx.businessArea.findMany({
      where: scope ? { id: { in: scope.businessAreaIds } } : {},
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });

    let areaInfo: { id: string; name: string } | null = null;
    if (businessAreaId) {
      areaInfo = areas.find((area) => area.id === businessAreaId) ?? null;
      if (!areaInfo) {
        const exists = await tx.businessArea.findUnique({ where: { id: businessAreaId }, select: { id: true } });
        return { kind: exists ? "area-forbidden" : "area-not-found" };
      }
    }
    const areaUnits = areaInfo
      ? await tx.businessUnit.findMany({ where: { businessAreaId: areaInfo.id }, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : [];
    const areaSystems = areaInfo ? await systemsOfBusinessArea(areaInfo.id, tx) : [];

    // Every System of the units shown, with the units it declares: a System in two units is counted in each card.
    const unitIds = [...new Set([...units, ...areaUnits].map((unit) => unit.id))];
    const systems = await tx.system.findMany({
      where: { businessUnits: { some: { id: { in: unitIds } } } },
      select: { id: true, name: true, businessUnits: { select: { id: true } } },
      orderBy: { name: "asc" },
    });
    const systemIds = [...new Set([...systems.map((system) => system.id), ...areaSystems.map((system) => system.id)])];

    const threshold = await readRiskAppetiteThreshold(tx);
    const risks = await tx.risk.findMany({
      where: { systemId: { in: systemIds }, status: OPEN_RISK_STATUS },
      select: { systemId: true, status: true, ratings: CURRENT_RATING_SELECT },
    });
    const bySystem = new Map<string, RiskCounts>();
    for (const risk of risks) {
      const counts = bySystem.get(risk.systemId!) ?? none();
      if (risk.ratings.length > 0) counts.rated += 1;
      else counts.notRated += 1;
      if (breachOf(risk, threshold)) counts.inBreach += 1;
      bySystem.set(risk.systemId!, counts);
    }

    const sum = (parts: RiskCounts[]): RiskCounts =>
      parts.reduce((total, part) => ({ rated: total.rated + part.rated, notRated: total.notRated + part.notRated, inBreach: total.inBreach + part.inBreach }), none());
    const unitRollup = (unit: { id: string; name: string }): BusinessUnitRollup => {
      const unitSystems: SystemRiskCounts[] = systems
        .filter((system) => system.businessUnits.some((declared) => declared.id === unit.id))
        .map((system) => ({ id: system.id, name: system.name, ...(bySystem.get(system.id) ?? none()) }));
      return { id: unit.id, name: unit.name, ...sum(unitSystems), systems: unitSystems };
    };

    return {
      kind: "ok",
      rollup: {
        threshold,
        businessUnits: units.map(unitRollup),
        businessAreas: areas,
        area: areaInfo
          ? {
              ...areaInfo,
              units: areaUnits.map(unitRollup),
              total: { ...sum(areaSystems.map((system) => bySystem.get(system.id) ?? none())), systemCount: areaSystems.length },
            }
          : null,
      },
    };
  }, READ_SNAPSHOT);
}
