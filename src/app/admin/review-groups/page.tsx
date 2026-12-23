import { getActingUser } from "@/lib/acting-user";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { loadReviewGroupRegister } from "./review-group-data";
import { ReviewGroupRegister } from "./ReviewGroupRegister";

export default async function ReviewGroupsPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return <p className="p-6 text-rg-muted">Only Admins can manage Review Groups.</p>;
  }

  // Keyed on the acting user, so a switch of user starts from a clean state.
  return <ReviewGroupRegister key={user.id} data={await loadReviewGroupRegister()} />;
}
