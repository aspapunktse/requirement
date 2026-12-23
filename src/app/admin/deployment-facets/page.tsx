import { getActingUser } from "@/lib/acting-user";
import { DeploymentFacetManager } from "@/components/DeploymentFacetManager";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { accessState } from "@/components/access/access-state";

export default async function DeploymentFacetsPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "deployment-facets", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "deployment-facets", state: "role", user, path: "/admin/deployment-facets" });
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-4 text-2xl">Deployment Facets</h1>
      <DeploymentFacetManager />
    </div>
  );
}
