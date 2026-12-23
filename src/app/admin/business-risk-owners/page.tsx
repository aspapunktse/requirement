import { getActingUser } from "@/lib/acting-user";
import { loadRiskOwnerMatrix } from "./risk-owner-data";
import { RiskOwnerMatrix } from "./RiskOwnerMatrix";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { accessState } from "@/components/access/access-state";

export default async function BusinessRiskOwnersPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "business-risk-owner-assignments", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "business-risk-owner-assignments", state: "role", user, path: "/admin/business-risk-owners" });
  }

  return <RiskOwnerMatrix key={user.id} data={await loadRiskOwnerMatrix()} />;
}
