import { Prisma, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { TaskRow } from "@/lib/task-row";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import { describeHeld } from "@/lib/user-admin-shared";
import { loadUserHeld, RISK_ON_OPEN_SYSTEM_OR_ORGANIZATION } from "@/lib/user-deactivation";

/** Who sees the "needs a new owner" rows (#365): the roles that can hand things over (Admin, and Compliance Manager for Controls). */
export const NEEDS_NEW_OWNER_ROLES: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER"];

/**
 * One "Needs a new owner" row per deactivated User who still holds something (#365): Systems, Controls, Boundaries, Comparisons,
 * open Regulatory Changes, Open Risks, a Business System Owner or Risk Analysis lead seat, or a Business Risk Owner scope. One row per User, not per item,
 * so a leaver with fifty Systems is one row; the row says what and links to where it is handed over (Admin -> Users for an Admin,
 * which lists the lot with links to each owner-change tool; the first group's page for a Compliance Manager). A row goes when the
 * User holds nothing, so it is never closed by hand. Empty for every other role.
 */
export async function getNeedsNewOwnerTasks(user: { role: UserRole }): Promise<TaskRow[]> {
  if (!NEEDS_NEW_OWNER_ROLES.includes(user.role)) return [];
  // One RepeatableRead snapshot, every query on `tx` (as `loadStatementOfApplicability`): a holding handed over meanwhile can't half-show.
  return prisma.$transaction(
    async (tx) => {
      const leavers = await tx.user.findMany({
        where: {
          deactivatedAt: { not: null },
          OR: [
            { ownedSystems: { some: { evaluationClosedAt: null } } },
            { businessOwnedSystems: { some: { evaluationClosedAt: null } } },
            { riskAnalysisLeadSystems: { some: { evaluationClosedAt: null } } },
            { ownedControls: { some: {} } },
            { ownedFrameworks: { some: {} } },
            { ownedBoundaries: { some: { retiredAt: null } } },
            { ownedComparisons: { some: { outcomeRecordedAt: null } } },
            { regulatoryChangesOwned: { some: { closedAt: null } } },
            { riskActions: { some: { status: "OPEN", ...RISK_ON_OPEN_SYSTEM_OR_ORGANIZATION } } },
            { businessUnitScopes: { some: {} } },
            { businessAreaScopes: { some: {} } },
            { frameworkScopes: { some: {} } },
          ],
        },
        select: { id: true, name: true, deactivatedAt: true },
        orderBy: { deactivatedAt: "desc" },
      });

      const rows: TaskRow[] = [];
      for (const leaver of leavers) {
        const held = await loadUserHeld(tx, leaver.id);
        if (held.length === 0) continue;
        rows.push({
          id: `${leaver.id}:needs-new-owner`,
          kind: "User",
          title: `${leaver.name} ${DEACTIVATED_MARK}`,
          subtitle: `Still holds ${describeHeld(held)}`,
          tone: "warn",
          status: "Needs a new owner",
          ...(leaver.deactivatedAt && { updatedAt: leaver.deactivatedAt }),
          href: user.role === "ADMIN" ? "/admin/users" : held[0].href,
        });
      }

      return rows;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}
