import { getActingUser } from "@/lib/acting-user";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG } from "@/lib/catalog";
import { loadReviewGroupRegister } from "../review-group-data";
import { ReviewGroupRegister } from "../ReviewGroupRegister";
import { accessState } from "@/components/access/access-state";

/** A deep link to one Review Group: the register with that group's editor open. */
export default async function ReviewGroupPage({ params }: PageProps<"/admin/review-groups/[id]">) {
  const { id } = await params;
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "review-groups", state: "no-user" });
  }

  if (!ROLES_ALLOWED_TO_MANAGE_CATALOG.includes(user.role)) {
    return accessState({ page: "review-groups", state: "role", user, path: `/admin/review-groups/${id}` });
  }

  const data = await loadReviewGroupRegister();

  if (!data.groups.some((group) => group.id === id)) {
    return accessState({ page: "review-groups", state: "missing", user, path: `/admin/review-groups/${id}`, thing: "Review Group", back: { href: "/admin/review-groups", label: "Review Groups" } });
  }

  return <ReviewGroupRegister key={`${user.id}-${id}`} data={data} initialOpenId={id} />;
}
