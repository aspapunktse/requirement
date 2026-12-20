import type { UserRole } from "@prisma/client";
import { READ_ONLY_SYSTEM_ROLES, ROLES_ALLOWED_TO_CREATE_SYSTEM } from "@/lib/system-permissions";

/** Admin -> Users (#364): the parts the page and the server share. No server imports, so a client component can use them. */

export const ALL_ROLES: UserRole[] = [
  "ADMIN",
  "RISK_OWNER",
  "SYSTEM_OWNER",
  "REVIEWER",
  "VIEWER",
  "BUSINESS_RISK_OWNER",
  "COMPLIANCE_MANAGER",
  "INTERNAL_AUDITOR",
  "RISK_FACILITATOR",
];

/** Dispatched on `window` after Admin -> Users saves a User, so the header's acting-user switcher refetches. */
export const USERS_CHANGED_EVENT = "users-changed";

/** `deactivatedAt` is an ISO timestamp, or null while the User is active (#365). */
export type AdminUser = { id: string; name: string; email: string; role: UserRole; createdAt: string; deactivatedAt?: string | null };

/** One kind of thing a User holds that needs a new owner if they leave (#365), with where to hand it over. */
export type HeldGroup = { key: string; label: string; /** The count's noun in lower case, singular and plural: "owned system", "owned systems". */ one: string; many: string; href: string; items: { id: string; label: string; href: string }[] };
/** Everything a User holds, only the groups that are not empty. */
export type UserHeld = HeldGroup[];

export const roleName = (role: UserRole) =>
  role
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");

export type UserHoldings = {
  ownedSystems: number;
  businessOwnedSystems: number;
  businessUnitScopes: number;
  businessAreaScopes?: number;
  frameworkScopes: number;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The warning shown before saving a role change: what the User keeps that the new role doesn't use. Nothing is
 * cleared or moved (decision 1a). Empty when there is nothing to say.
 */
export function describeHoldings(holdings: UserHoldings, newRole: UserRole): string[] {
  const lines: string[] = [];
  // Ownership is `ownerId` alone, whatever the role (isSystemOwnerOrAdmin), except the read-only System roles, which can't act as owner.
  // The System-creating roles only matter when someone is newly assigned as owner (canBeSystemOwner).
  if (holdings.ownedSystems > 0 && newRole !== "ADMIN") {
    const systems = plural(holdings.ownedSystems, "System");
    const noNewOwnership = ROLES_ALLOWED_TO_CREATE_SYSTEM.includes(newRole) ? "" : " Can't be chosen as the new owner of other Systems.";
    lines.push(
      READ_ONLY_SYSTEM_ROLES.includes(newRole)
        ? `Stays the recorded owner of ${systems} but can no longer act on them as owner; an Admin can hand them over.${noNewOwnership}`
        : `Keeps owner rights on ${systems} (can still edit and submit them).${noNewOwnership}`,
    );
  }
  if (holdings.businessOwnedSystems > 0 && newRole !== "ADMIN") {
    lines.push(`Still the Business System Owner of ${plural(holdings.businessOwnedSystems, "System")}; that assignment stays.`);
  }
  if (newRole !== "BUSINESS_RISK_OWNER" && (holdings.businessUnitScopes > 0 || (holdings.businessAreaScopes ?? 0) > 0 || holdings.frameworkScopes > 0)) {
    const scopes = [
      ...(holdings.businessUnitScopes > 0 ? [plural(holdings.businessUnitScopes, "Business Unit")] : []),
      ...((holdings.businessAreaScopes ?? 0) > 0 ? [plural(holdings.businessAreaScopes ?? 0, "Business Area")] : []),
      ...(holdings.frameworkScopes > 0 ? [plural(holdings.frameworkScopes, "Framework")] : []),
    ].join(" and ");
    lines.push(`Still assigned ${scopes} as a Business Risk Owner; the scope stays but stops applying.`);
  }
  return lines;
}

/** "1 owned system, 2 owned Controls": the holdings summary, each count with its noun in the right number. */
export function describeHeld(held: UserHeld): string {
  return held.map((group) => `${group.items.length} ${group.items.length === 1 ? group.one : group.many}`).join(", ");
}
