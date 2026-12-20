import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { TaskRow } from "@/lib/task-row";
import { OPEN_RISK_STATUS } from "@/lib/risk-analysis";
import { breachOf, breachText, CURRENT_RATING_SELECT, readRiskAppetiteThreshold } from "@/lib/risk-appetite";
import { canReadOrganizationRisks, ORGANIZATION_RISK_LABEL, ORGANIZATION_RISKS_HREF, systemRiskHref } from "@/lib/risk-roles";
import { riskSeverityTone } from "@/lib/status-tones";
import { STRICTLY_READ_ONLY_ROLES } from "@/lib/system-permissions";
import { visibleSystemsWhere } from "@/lib/system-visibility";

/**
 * The "My tasks" rows a user has as the Risk owner of Risks (#360, product-owner decision of 2026-11-11): one per Open Risk on a
 * System they own the Risk of, linking to the opened Risk (`#risk-<id>`). Keyed on `ownerId` alone, whatever the user's role. The row
 * goes when the Risk is no longer Open (Accepted counts as no longer open, as in the Open Risks figure) or someone else becomes its owner.
 * Only Risks on Systems the user can see (`visibleSystemsWhere`) produce a row, and an Organization Risk, which has no System, never
 * does. A strictly read-only role (the Internal Auditor, #147) gets none, as for Control Owner tasks.
 *
 * A Risk in appetite breach (#635: Open, its current residual score above the Organization's Risk appetite, whatever its treatment
 * decision) has the same row, flagged "Above appetite" in the danger tone. An Organization Risk gets a row only then, for its owner when
 * the owner's role may read Organization Risks (the link goes to `/risks/organization`); there is no breach row for a Risk that is
 * within appetite or not rated. The Business Risk Owner's breach rows are in `roleView`, for the Systems in the portfolio only.
 *
 * The row id is the Risk's id, the same as the Risk Owner's and Business Risk Owner's own "open Risk" rows, so merging keeps this one
 * (it says why the user is on the hook) and drops the duplicate.
 */
export async function getRiskOwnerTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  if (STRICTLY_READ_ONLY_ROLES.includes(user.role)) return [];
  const visible = await visibleSystemsWhere(user);
  const [risks, orgRisks, threshold] = await Promise.all([
    prisma.risk.findMany({
      where: { ownerId: user.id, status: OPEN_RISK_STATUS, system: { is: visible } },
      select: {
        id: true,
        title: true,
        severity: true,
        status: true,
        updatedAt: true,
        system: { select: { id: true, name: true } },
        // A Risk still needs a rating (#634) until it has a complete one: none, or only half-done ones, is not rated.
        // The same row is its current rating, whose residual score decides breach (#635).
        ratings: CURRENT_RATING_SELECT,
      },
      orderBy: { createdAt: "desc" },
    }),
    canReadOrganizationRisks(user)
      ? prisma.risk.findMany({
          where: { ownerId: user.id, status: OPEN_RISK_STATUS, systemId: null },
          select: { id: true, title: true, severity: true, status: true, updatedAt: true, ratings: CURRENT_RATING_SELECT },
          orderBy: { createdAt: "desc" },
        })
      : [],
    readRiskAppetiteThreshold(),
  ]);
  const systemRows = risks.flatMap((risk): TaskRow[] => {
    if (!risk.system) return [];
    const breach = breachOf(risk, threshold);
    return [
      {
        id: risk.id,
        kind: "Risk",
        title: risk.title,
        subtitle: `${risk.system.name} · you are the owner${risk.ratings.length > 0 ? "" : " · not yet rated"}${breach ? ` · ${breachText(breach)}` : ""}`,
        tone: breach ? "danger" : riskSeverityTone(risk.severity),
        status: breach ? "Above appetite" : risk.severity.charAt(0) + risk.severity.slice(1).toLowerCase(),
        updatedAt: risk.updatedAt,
        href: systemRiskHref(risk.system.id, risk.id),
      },
    ];
  });
  const orgRows = orgRisks.flatMap((risk): TaskRow[] => {
    const breach = breachOf(risk, threshold);
    return breach
      ? [
          {
            id: risk.id,
            kind: "Risk",
            title: risk.title,
            subtitle: `${ORGANIZATION_RISK_LABEL} · you are the owner · ${breachText(breach)}`,
            tone: "danger",
            status: "Above appetite",
            updatedAt: risk.updatedAt,
            href: ORGANIZATION_RISKS_HREF,
          },
        ]
      : [];
  });
  return [...systemRows, ...orgRows];
}
