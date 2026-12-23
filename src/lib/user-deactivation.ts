import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logChangeEvent } from "@/lib/change-events";
import { describeHeld, roleName, type HeldGroup, type UserHeld } from "@/lib/user-admin-shared";
import { ORGANIZATION_RISKS_HREF, riskHref } from "@/lib/risks";

/**
 * Deactivating and reactivating Users (#365). One function each, callable with no HTTP request: Admin -> Users calls them now, and
 * Entra provisioning (SCIM `active=false`, a sync) will call the same ones (#494). Deleting Users stays out of scope.
 *
 * - Deactivation is never refused because of what the User holds (Entra can't be told "not yet"); what is left is listed by
 *   `loadUserHeld` and becomes a "needs a new owner" Home task. Only the last active Admin can't be deactivated (409).
 * - It removes the User's Review Group seats, one Change Event per group, and writes USER_DEACTIVATED. Recommendations already given stay.
 * - Reactivation restores the User with their old role (the role is never touched); what they handed over stays handed over.
 * - Everything commits in one transaction, and every query inside uses `tx`.
 */

type Tx = Prisma.TransactionClient;

export type DeactivationSource = "admin" | "entra";
export type DeactivationResult = { ok: true; changed: boolean; removedReviewGroups: string[] } | { ok: false; status: number; error: string };

export const LAST_ACTIVE_ADMIN_REFUSAL = "This is the last active Admin. Make another User an Admin first.";

/** Serialises everything that can remove an active Admin (demotion and deactivation). Held until the transaction ends. */
export async function lockAdminChanges(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('user-admin-role-change'))`;
}

export async function deactivateUser(
  tx: Tx,
  userId: string,
  actorId: string,
  options: { source?: DeactivationSource; countOtherActiveAdmins?: (tx: Tx, userId: string) => Promise<number> } = {},
): Promise<DeactivationResult> {
  const source = options.source ?? "admin";
  const countOthers = options.countOtherActiveAdmins ?? ((client: Tx, id: string) => client.user.count({ where: { role: "ADMIN", deactivatedAt: null, id: { not: id } } }));
  await lockAdminChanges(tx);
  const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, deactivatedAt: true } });
  if (!user) return { ok: false, status: 404, error: "User not found" };
  if (user.deactivatedAt) return { ok: true, changed: false, removedReviewGroups: [] };
  if (user.role === "ADMIN" && (await countOthers(tx, userId)) === 0) {
    return { ok: false, status: 409, error: LAST_ACTIVE_ADMIN_REFUSAL };
  }

  const held = await loadUserHeld(tx, userId);
  const groups = await tx.reviewGroup.findMany({ where: { members: { some: { id: userId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  // `deactivatedById` is the actor when it is a User; a system actor (provisioning) leaves it empty.
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { id: true } });
  await tx.user.update({ where: { id: userId }, data: { deactivatedAt: new Date(), deactivatedById: actor?.id ?? null } });
  for (const group of groups) {
    await tx.reviewGroup.update({ where: { id: group.id }, data: { members: { disconnect: { id: userId } } } });
    await logChangeEvent(null, "REVIEW_GROUP_MEMBER_REMOVED", `Removed ${user.name} from Review Group ${group.name} (deactivated)`, actorId, tx);
  }
  const holds = held.length === 0 ? "holds nothing" : `still holds ${describeHeld(held)}`;
  await logChangeEvent(
    null,
    "USER_DEACTIVATED",
    `Deactivated User ${user.name} (${roleName(user.role)})${source === "entra" ? " via Entra provisioning" : ""}; ${holds}`,
    actorId,
    tx,
  );
  return { ok: true, changed: true, removedReviewGroups: groups.map((group) => group.name) };
}

export async function reactivateUser(tx: Tx, userId: string, actorId: string): Promise<DeactivationResult> {
  await lockAdminChanges(tx);
  const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, deactivatedAt: true } });
  if (!user) return { ok: false, status: 404, error: "User not found" };
  if (!user.deactivatedAt) return { ok: true, changed: false, removedReviewGroups: [] };
  await tx.user.update({ where: { id: userId }, data: { deactivatedAt: null, deactivatedById: null } });
  await logChangeEvent(null, "USER_REACTIVATED", `Reactivated User ${user.name} with role ${roleName(user.role)}`, actorId, tx);
  return { ok: true, changed: true, removedReviewGroups: [] };
}

/** Runs `deactivateUser` in its own transaction, for callers without one (the route, a provisioning handler). */
export const deactivateUserInTransaction = (userId: string, actorId: string, options: { source?: DeactivationSource } = {}) =>
  prisma.$transaction((tx) => deactivateUser(tx, userId, actorId, options));
export const reactivateUserInTransaction = (userId: string, actorId: string) => prisma.$transaction((tx) => reactivateUser(tx, userId, actorId));

/** A Risk can be handed over unless its System is closed at OG3 (every write on a closed System is refused); Organization Risks have no System. */
export const RISK_ON_OPEN_SYSTEM_OR_ORGANIZATION = { OR: [{ systemId: null }, { system: { evaluationClosedAt: null } }] } satisfies Prisma.RiskWhereInput;

type HeldClient = Pick<Tx, "system" | "control" | "complianceBoundary" | "comparison" | "risk" | "businessUnit" | "businessArea" | "framework" | "regulatoryChange">;

/**
 * What a User holds that needs a new owner if they leave: Open Systems (not closed at OG3) they own or are Business System Owner or Risk Analysis lead
 * of (a closed System refuses every owner change, so it can't need a handover), Controls, Frameworks they are Framework Owner of, Compliance Boundaries (not retired), Comparisons (not closed), Regulatory Changes (not closed) and Open Risks they own (not on a closed System), and their Business Risk
 * Owner scopes. Only the groups that are not empty are returned. Every query uses `db`, so it can run inside a transaction.
 */
export async function loadUserHeld(db: HeldClient, userId: string): Promise<UserHeld> {
  const [systems, businessSystems, leadSystems, controls, ownedFrameworks, boundaries, comparisons, risks, units, areas, frameworks, regulatoryChanges] = await Promise.all([
    db.system.findMany({ where: { ownerId: userId, evaluationClosedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.system.findMany({ where: { businessSystemOwnerId: userId, evaluationClosedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.system.findMany({ where: { riskAnalysisLeadId: userId, evaluationClosedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.control.findMany({ where: { ownerId: userId }, select: { id: true, code: true, title: true }, orderBy: { code: "asc" } }),
    db.framework.findMany({ where: { ownerId: userId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.complianceBoundary.findMany({ where: { boundaryOwnerId: userId, retiredAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.comparison.findMany({ where: { ownerId: userId, outcomeRecordedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.risk.findMany({ where: { ownerId: userId, status: "OPEN", ...RISK_ON_OPEN_SYSTEM_OR_ORGANIZATION }, select: { id: true, title: true, system: { select: { id: true } } }, orderBy: { createdAt: "asc" } }),
    db.businessUnit.findMany({ where: { riskOwners: { some: { id: userId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.businessArea.findMany({ where: { riskOwners: { some: { id: userId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.framework.findMany({ where: { riskOwners: { some: { id: userId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.regulatoryChange.findMany({ where: { ownerId: userId, closedAt: null }, select: { id: true, title: true }, orderBy: [{ title: "asc" }, { id: "asc" }] }),
  ]);
  const sys = (s: { id: string; name: string }) => ({ id: s.id, label: s.name, href: `/systems/${s.id}` });
  const groups: HeldGroup[] = [
    { key: "systems", one: "owned system", many: "owned systems", label: "Owned Systems", href: `/systems?owners=${userId}`, items: systems.map(sys) },
    { key: "business-systems", one: "System as Business System Owner", many: "Systems as Business System Owner", label: "Systems as Business System Owner", href: `/systems`, items: businessSystems.map(sys) },
    { key: "analysis-lead", one: "System as Risk Analysis lead", many: "Systems as Risk Analysis lead", label: "Systems as Risk Analysis lead", href: `/systems`, items: leadSystems.map(sys) },
    { key: "controls", one: "owned Control", many: "owned Controls", label: "Owned Controls", href: "/organization/controls", items: controls.map((c) => ({ id: c.id, label: `${c.code} ${c.title}`, href: `/controls/${encodeURIComponent(c.code)}` })) },
    { key: "owned-frameworks", one: "owned Framework", many: "owned Frameworks", label: "Owned Frameworks", href: "/frameworks", items: ownedFrameworks.map((f) => ({ id: f.id, label: f.name, href: `/frameworks/${f.id}/coverage` })) },
    { key: "boundaries", one: "owned Boundary", many: "owned Boundaries", label: "Owned Boundaries", href: "/compliance-boundaries", items: boundaries.map((b) => ({ id: b.id, label: b.name, href: `/compliance-boundaries/${b.id}` })) },
    { key: "comparisons", one: "owned Comparison", many: "owned Comparisons", label: "Owned Comparisons", href: "/comparisons", items: comparisons.map((c) => ({ id: c.id, label: c.name, href: `/comparisons/${c.id}` })) },
    { key: "regulatory-changes", one: "open Regulatory Change", many: "open Regulatory Changes", label: "Open Regulatory Changes", href: "/frameworks/regulatory-changes", items: regulatoryChanges.map((c) => ({ id: c.id, label: c.title, href: `/frameworks/regulatory-changes/${c.id}` })) },
    { key: "risks", one: "open Risk", many: "open Risks", label: "Open Risks", href: ORGANIZATION_RISKS_HREF, items: risks.map((r) => ({ id: r.id, label: r.title, href: riskHref(r) })) },
    {
      key: "scopes", one: "Business Risk Owner scope", many: "Business Risk Owner scopes",
      label: "Business Risk Owner scopes",
      href: "/admin/business-risk-owners",
      items: [
        ...units.map((u) => ({ id: `bu:${u.id}`, label: `Business Unit ${u.name}`, href: "/admin/business-risk-owners" })),
        ...areas.map((a) => ({ id: `ba:${a.id}`, label: `Business Area ${a.name}`, href: "/admin/business-risk-owners" })),
        ...frameworks.map((f) => ({ id: `fw:${f.id}`, label: `Framework ${f.name}`, href: "/admin/business-risk-owners" })),
      ],
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}
