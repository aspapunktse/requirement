import { getActingUser } from "@/lib/acting-user";
import { loadBusinessUnitRegister } from "./business-unit-data";
import { BusinessUnitRegister } from "./BusinessUnitRegister";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { accessState } from "@/components/access/access-state";

export default async function BusinessUnitsPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "business-units", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "business-units", state: "role", user, path: "/admin/business-units" });
  }

  return <BusinessUnitRegister key={user.id} units={await loadBusinessUnitRegister()} />;
}
