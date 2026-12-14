import { userLabel } from "@/lib/active-user";
import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { getAssignedScope, scopedSystemsWhere } from "@/lib/business-risk-owner";
import { getActionableQueryCountsBySystem } from "@/lib/assessment-queries";
import { getComplianceForLoadedSystems } from "@/lib/compliance";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScope } from "@/lib/effective-framework-scope";
import { frameworkLabel } from "@/lib/framework-label";
import { canCreateSystem } from "@/lib/system-permissions";
import { roleLabel } from "@/app/home/role-label";
import { isBelowInformationTypes } from "@/lib/information-type-floor";
import { listInformationTypes } from "@/lib/information-type-data";
import { hasSuggestedFrameworksToReview } from "@/lib/framework-suggestions";
import { SUGGESTING_TYPE_SELECT } from "@/lib/framework-suggestions-data";
import { listSensitivityLevels } from "@/lib/sensitivity-level-data";
import { readSystemsThresholds, type SystemsThresholds } from "@/lib/app-settings";
import { fulfilment, roleViewNeedsFulfilment, roleViewOf } from "./systems-logic";
import { loadSystemsTrends } from "./systems-trends";
import type { SystemRow, SystemsView } from "./systems-types";
import { VENDOR_NAME_SELECT, effectiveVendorName } from "@/lib/vendor-rules";

/**
 * Everything the Systems list shows for the acting user (design proposal A, issue #232). Visibility is
 * the existing rule (`visibleSystemsWhere`); nothing here widens it. The list and every figure beside it
 * are read in one RepeatableRead transaction, every query on `tx`, so the counts, the rows and the trend
 * lines agree even while Systems change.
 */

const DAY_MS = 86_400_000;

type User = { id: string; role: UserRole };

/**
 * The rows the acting user sees, with their flags for the saved views. Runs on the caller's transaction.
 * `fulfilment: false` skips the base-Framework derivation, the heaviest read, for a caller that only
 * counts the saved views and whose role view does not need it (the daily snapshot job).
 */
export async function readSystemRows(
  tx: Prisma.TransactionClient,
  user: User,
  now: Date,
  options: { fulfilment?: boolean } = {},
): Promise<{ rows: SystemRow[]; where: Prisma.SystemWhereInput; baseFramework: string | null; thresholds: SystemsThresholds; createdAts: Date[] | null }> {
  // The Admin-set thresholds, read in the same snapshot as the Systems they are applied to.
  const thresholds = await readSystemsThresholds(tx);
  const where = await visibleSystemsWhere(user, tx);
  const systems = (await tx.system.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      vendor: true,
      ...VENDOR_NAME_SELECT,
      isProvider: true,
      status: true,
      ownerId: true,
      owner: { select: { name: true, deactivatedAt: true } },
      deploymentFacets: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      businessUnits: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      sensitivityLevel: true,
      sensitivity: { select: { label: true } },
      // The types also carry the Frameworks they suggest, with the System's scope and declines: the flag for Suggested Frameworks to review (ADR 0013).
      informationTypes: { select: { ...SUGGESTING_TYPE_SELECT, sensitivityLevel: true } },
      ...EFFECTIVE_SCOPE_SELECT,
      frameworkSuggestionDeclines: { select: { informationTypeId: true, frameworkId: true } },
      integrityImpactLevel: true,
      availabilityImpactLevel: true,
      updatedAt: true,
      createdAt: true,
      _count: { select: { risks: { where: { status: "OPEN" } } } },
    },
  })).map(withEffectiveScope);
  const ids = systems.map((system) => system.id);

  const queryCounts = await getActionableQueryCountsBySystem(user, ids, tx);
  const withFulfilment = options.fulfilment ?? true;
  const compliance = withFulfilment ? await getComplianceForLoadedSystems(systems, {}, tx) : null;
  const fulfilmentBySystem = new Map((compliance?.bySystem ?? []).map((row) => [row.systemId, row]));
  // A Business Risk Owner's own view is their assigned Business Units and Frameworks.
  const inScope =
    user.role === "BUSINESS_RISK_OWNER"
      ? new Set(
          (
            await tx.system.findMany({
              where: { AND: [where, scopedSystemsWhere(await getAssignedScope(user.id, tx))] },
              select: { id: true },
            })
          ).map((system) => system.id),
        )
      : new Set<string>();

  const rows = systems.map((system): SystemRow => {
    const measured = fulfilmentBySystem.get(system.id);
    const row: SystemRow = {
      id: system.id,
      name: system.name,
      vendor: effectiveVendorName(system),
      isProvider: system.isProvider,
      status: system.status,
      ownerId: system.ownerId,
      ownerName: userLabel(system.owner),
      facets: system.deploymentFacets,
      businessUnits: system.businessUnits,
      sensitivityLevel: system.sensitivityLevel,
      sensitivityLabel: system.sensitivity?.label ?? null,
      informationTypes: system.informationTypes
        .map(({ id, name, sensitivityLevel }) => ({ id, name, sensitivityLevel }))
        .sort((a, b) => b.sensitivityLevel - a.sensitivityLevel || a.name.localeCompare(b.name)),
      belowInformationTypes: isBelowInformationTypes(system.sensitivityLevel, system.informationTypes),
      hasSuggestedFrameworks: hasSuggestedFrameworksToReview(system.informationTypes, system.frameworkScopes.map((scope) => scope.id), system.frameworkSuggestionDeclines),
      integrity: system.integrityImpactLevel,
      availability: system.availabilityImpactLevel,
      openQuestions: queryCounts.get(system.id) ?? 0,
      met: measured && measured.applicable > 0 ? measured.met : null,
      applicable: measured && measured.applicable > 0 ? measured.applicable : null,
      updatedAt: system.updatedAt.toISOString(),
      inRoleView: false,
      needsAttention: false,
    };
    row.needsAttention = needsAttention(row, now, thresholds.staleDraftDays);
    row.inRoleView = inRoleView(row, user, { openRisks: system._count.risks, inScope: inScope.has(system.id) }, thresholds.underFulfilledPercent);
    return row;
  });
  // A role that sees every System has them all here, so the Systems trend needs no read of its own.
  const createdAts = Object.keys(where).length === 0 ? systems.map((system) => system.createdAt) : null;
  return { rows, where, baseFramework: compliance?.framework ? frameworkLabel(compliance.framework) : null, thresholds, createdAts };
}

/**
 * Needs attention (product-owner decision 4a on #232): it has open Assessment Queries the user can act on,
 * or it is Rejected, or it is a Draft that has not changed for more than `staleDraftDays` days (an Admin setting). A Not selected
 * System (#376) never needs attention: it is closed and read-only, and not a Draft, so it is never stale either.
 */
export function needsAttention(row: Pick<SystemRow, "openQuestions" | "status" | "updatedAt">, now: Date, staleDraftDays: number): boolean {
  if (row.status === "NOT_SELECTED") return false;
  if (row.openQuestions > 0 || row.status === "REJECTED") return true;
  return row.status === "DRAFT" && now.getTime() - Date.parse(row.updatedAt) > staleDraftDays * DAY_MS;
}

/**
 * Is the System in the acting role's own view (decision 3a on #232)? System Owner: owned by the user.
 * Reviewer: In Review. Risk Owner: has an open Risk. Business Risk Owner: in their assigned scope. Every
 * other role: not a Draft and with base-Framework fulfilment under `underFulfilledPercent`% (an Admin setting); a System
 * with nothing applicable to measure is not counted.
 */
export function inRoleView(
  row: Pick<SystemRow, "ownerId" | "status" | "met" | "applicable">,
  user: User,
  facts: { openRisks: number; inScope: boolean },
  underFulfilledPercent: number,
): boolean {
  switch (user.role) {
    case "SYSTEM_OWNER":
      return row.ownerId === user.id;
    case "REVIEWER":
      return row.status === "IN_REVIEW";
    case "RISK_OWNER":
      return facts.openRisks > 0;
    case "BUSINESS_RISK_OWNER":
      return facts.inScope;
    default: {
      const share = fulfilment(row);
      return row.status !== "DRAFT" && row.status !== "NOT_SELECTED" && share !== null && share < underFulfilledPercent / 100;
    }
  }
}

/** The rows for a caller that only needs to count the saved views (the daily snapshot job). */
export async function loadSystemRowsForCounts(user: User, now: Date): Promise<SystemRow[]> {
  return prisma.$transaction(async (tx) => (await readSystemRows(tx, user, now, { fulfilment: roleViewNeedsFulfilment(user.role) })).rows, {
    ...READ_SNAPSHOT,
  });
}

/** What the Systems list page renders for `user`, all read in one snapshot. */
export async function loadSystemsView(user: User & { name: string }, now = new Date()): Promise<SystemsView> {
  const { rows, baseFramework, trends, thresholds, sensitivityLevels, informationTypes } = await prisma.$transaction(
    async (tx) => {
      const read = await readSystemRows(tx, user, now);
      return { rows: read.rows, baseFramework: read.baseFramework, thresholds: read.thresholds, trends: await loadSystemsTrends(tx, user, read.rows, read.where, now, read.createdAts), sensitivityLevels: await listSensitivityLevels(tx),
        informationTypes: (await listInformationTypes(tx)).map(({ id, name, sensitivityLevel }) => ({ id, name, sensitivityLevel })),
      };
    },
    READ_SNAPSHOT,
  );
  return {
    userId: user.id,
    userName: user.name,
    role: user.role,
    roleLabel: roleLabel(user.role),
    canCreate: canCreateSystem(user),
    now: now.toISOString(),
    rows,
    roleView: roleViewOf(user.role, thresholds.underFulfilledPercent),
    trends,
    baseFramework,
    sensitivityLevels,
    informationTypes,
  };
}
