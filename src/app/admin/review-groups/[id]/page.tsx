import { getActingUser } from "@/lib/acting-user";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { loadReviewGroupRegister } from "../review-group-data";
import { ReviewGroupRegister } from "../ReviewGroupRegister";

/** A deep link to one Review Group: the register with that group's editor open. */
export default async function ReviewGroupPage({ params }: PageProps<"/admin/review-groups/[id]">) {
  const { id } = await params;
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return <p className="p-6 text-rg-muted">Only Admins can manage Review Groups.</p>;
  }

  const data = await loadReviewGroupRegister();

  if (!data.groups.some((group) => group.id === id)) {
    return <p className="p-6 text-rg-muted">Review Group not found.</p>;
  }

  return <ReviewGroupRegister key={`${user.id}-${id}`} data={data} initialOpenId={id} />;
}
