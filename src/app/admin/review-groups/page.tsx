import { getActingUser } from "@/lib/acting-user";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { loadReviewGroupRegister } from "./review-group-data";
import { ReviewGroupRegister } from "./ReviewGroupRegister";
import { accessState } from "@/components/access/access-state";

export default async function ReviewGroupsPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "review-groups", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "review-groups", state: "role", user, path: "/admin/review-groups" });
  }

  // Keyed on the acting user, so a switch of user starts from a clean state.
  return <ReviewGroupRegister key={user.id} data={await loadReviewGroupRegister()} />;
}
