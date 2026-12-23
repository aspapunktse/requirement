import { readAppSettings } from "@/lib/app-settings";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { CURRENT_RATING_SELECT, residualScoreOf } from "@/lib/risk-appetite";
import { OPEN_RISK_STATUS } from "@/lib/risk-analysis";
import { listSensitivityLevels } from "@/lib/sensitivity-level-data";
import { readSystemRows } from "@/app/systems/systems-data";
import type { SettingFacts } from "./settings-effects";

/**
 * Everything the Settings page shows, read in one RepeatableRead snapshot: the settings, the Review Groups, the Sensitivity
 * Levels, and the figures each "If you save this" line is computed from. The page is Admin only, so the figures cover every
 * System: `actor` must be an Admin.
 */
export async function loadSettingsPage(actor: { id: string; role: "ADMIN" }, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const values = await readAppSettings(tx);
    const groups = await tx.reviewGroup.findMany({ select: { id: true, name: true, _count: { select: { members: true } } }, orderBy: { name: "asc" } });
    const levels = await listSensitivityLevels(tx);
    const { rows } = await readSystemRows(tx, actor, now);
    const risks = await tx.risk.findMany({ where: { status: OPEN_RISK_STATUS }, select: { ratings: CURRENT_RATING_SELECT } });
    const controls = await tx.control.groupBy({ by: ["minSensitivityLevel"], _count: { _all: true } });
    const informationTypes = await tx.informationType.groupBy({ by: ["sensitivityLevel"], _count: { _all: true } });

    const levelUsage = Object.fromEntries(
      levels.map(({ level }) => [
        level,
        {
          systems: rows.filter((row) => row.sensitivityLevel === level).length,
          controls: controls.find((group) => group.minSensitivityLevel === level)?._count._all ?? 0,
          informationTypes: informationTypes.find((group) => group.sensitivityLevel === level)?._count._all ?? 0,
        },
      ]),
    );
    const facts: SettingFacts = {
      now: now.toISOString(),
      systems: rows.map(({ name, status, updatedAt, met, applicable }) => ({ name, status, updatedAt, met, applicable })),
      openRisks: risks.length,
      residualScores: risks.map((risk) => residualScoreOf(risk.ratings[0])).filter((score): score is number => score !== null),
      reviewGroups: groups.map((group) => ({ id: group.id, name: group.name, members: group._count.members })),
      processingActivities: await tx.processingActivity.count(),
      aiUseCases: await tx.aiUseCase.count(),
    };
    return { values, levels, levelUsage, facts };
  }, READ_SNAPSHOT);
}
