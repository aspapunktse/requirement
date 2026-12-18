import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAssignedScope, scopedSystemsWhere } from "@/lib/business-risk-owner";
import { isReadOnlySystemRole } from "@/lib/system-permissions";
import { reviewGroupScopeWhere } from "@/lib/review-group-visibility";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScope, withEffectiveScopeOrNull } from "@/lib/effective-framework-scope";

export const FULL_VISIBILITY_ROLES: UserRole[] = ["ADMIN", "RISK_OWNER", "REVIEWER", "COMPLIANCE_MANAGER", "INTERNAL_AUDITOR", "RISK_FACILITATOR"];

/**
 * False for a role that may only read Systems (`READ_ONLY_SYSTEM_ROLES` in
 * `src/lib/system-permissions.ts`: COMPLIANCE_MANAGER #71, INTERNAL_AUDITOR
 * #147). This is the coarse "may this role write Systems at all" check, used
 * as a belt-and-braces guard on replying to a Query; the per-action rules for
 * editing Assessments and submitting live in `system-permissions.ts` (#78).
 */
export function canWriteSystems(user: { role: UserRole }) {
  return !isReadOnlySystemRole(user);
}

/**
 * The Prisma `where` clause for Systems a given user is allowed to see:
 * ADMIN/RISK_OWNER/REVIEWER/COMPLIANCE_MANAGER/INTERNAL_AUDITOR/RISK_FACILITATOR see every
 * System in every status (the compliance manager and auditor read-only, see `canWriteSystems`; the Risk Facilitator, #362,
 * writes only inside a Risk Analysis and to a Risk's owner); a
 * BUSINESS_RISK_OWNER additionally sees every System within their assigned
 * Business Unit(s)/Framework(s), any status — they already see these
 * Systems' Risks/compliance data via the Business Risk Owner dashboard, so
 * drilling into a System's own page from there (e.g. the System Portfolio,
 * see #62) shouldn't 404; everyone else sees Systems they own (any status)
 * plus every ONBOARDED System. The System's Business System Owner (#321, PRD 0002 F-BSO.3) sees
 * it too, in any status, whatever their role: visibility only, it gives no write rights. A member of a Review Group additionally sees every
 * System, in any status, that has one of their groups' Frameworks in its effective (declared or Boundary-derived, #419)
 * Framework Scope (`reviewGroupScopeWhere`, #201).
 */
export async function visibleSystemsWhere(
  user: { id: string; role: UserRole },
  // Pass a transaction client to read in the caller's snapshot.
  db: Pick<Prisma.TransactionClient, "reviewGroup" | "user"> = prisma,
): Promise<Prisma.SystemWhereInput> {
  if (FULL_VISIBILITY_ROLES.includes(user.role)) {
    return {};
  }
  const ownedOrOnboarded: Prisma.SystemWhereInput[] = [
    { ownerId: user.id },
    { businessSystemOwnerId: user.id },
    { status: "ONBOARDED" },
  ];
  const throughReviewGroup = await reviewGroupScopeWhere(user.id, db);
  if (throughReviewGroup) ownedOrOnboarded.push(throughReviewGroup);
  if (user.role === "BUSINESS_RISK_OWNER") {
    const scope = await getAssignedScope(user.id, db);
    ownedOrOnboarded.push(scopedSystemsWhere(scope));
  }
  return { OR: ownedOrOnboarded };
}

const SYSTEM_SUMMARY_INCLUDE = {
  deploymentFacets: true,
  // Effective Framework Scope (declared plus Boundary-derived, #419), ids only: applicability needs them (ADR 0007), and a
  // Draft Framework's name mustn't leak to users who can't see Drafts. `withEffectiveScope` folds them into `frameworkScopes`.
  ...EFFECTIVE_SCOPE_SELECT,
  owner: true,
} satisfies Prisma.SystemInclude;

/** Every System the given user is allowed to see, newest first. */
export async function getVisibleSystems(user: { id: string; role: UserRole }) {
  const where = await visibleSystemsWhere(user);
  return (await prisma.system.findMany({
    where,
    include: SYSTEM_SUMMARY_INCLUDE,
    orderBy: { createdAt: "desc" },
  })).map(withEffectiveScope);
}

/**
 * One System by id, or null if it doesn't exist or the user can't see it. Pass a transaction client to read it in the caller's
 * snapshot (visibility, the System and its effective Framework Scope then agree with the caller's other reads).
 */
export async function getVisibleSystem(
  user: { id: string; role: UserRole },
  id: string,
  db: Pick<Prisma.TransactionClient, "reviewGroup" | "user" | "system"> = prisma,
) {
  const where = await visibleSystemsWhere(user, db);
  return withEffectiveScopeOrNull(await db.system.findFirst({
    where: { id, ...where },
    include: SYSTEM_SUMMARY_INCLUDE,
  }));
}

/** One System by id with its classification as `getVisibleSystem` reads it, without a visibility check: for a write that re-reads it under the System's lock. */
export async function getSystemClassification(db: Pick<Prisma.TransactionClient, "system">, id: string) {
  return withEffectiveScopeOrNull(await db.system.findUnique({ where: { id }, include: SYSTEM_SUMMARY_INCLUDE }));
}
