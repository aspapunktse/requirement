import { getActingUser } from "@/lib/acting-user";
import { BusinessAreaManager } from "@/components/BusinessAreaManager";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { accessState } from "@/components/access/access-state";

export default async function BusinessAreasPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "business-areas", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "business-areas", state: "role", user, path: "/admin/business-areas" });
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-1 text-2xl">Business Areas</h1>
      <p className="mb-4 text-sm text-rg-muted">
        A Business Area groups Business Units for reporting. A Business Unit is in at most one; putting it in another area moves it.
        A Business Area never changes which Controls apply.
      </p>
      <BusinessAreaManager />
    </div>
  );
}
