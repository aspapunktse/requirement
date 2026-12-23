import { getActingUser } from "@/lib/acting-user";
import { listUsersWithHoldings } from "@/lib/user-admin";
import { UsersManager } from "./UsersManager";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { accessState } from "@/components/access/access-state";

/**
 * Admin -> Users (#364): create Users, rename them and assign roles. Admin only. A Business Risk Owner's row links to
 * Admin -> Business Risk Owners, where their Business Unit and Framework scope is assigned (product-owner decision 4a).
 */
export default async function UsersPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "users", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "users", state: "role", user, path: "/admin/users" });
  }

  // Keyed on the acting user, so a switch of user starts from a clean state.
  return <UsersManager key={user.id} initialUsers={await listUsersWithHoldings()} actingUserId={user.id} />;
}
