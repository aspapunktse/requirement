import { redirect } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getWaiverApproval } from "@/lib/waiver-approvals";
import { accessState } from "@/components/access/access-state";

/**
 * One Waiver Approval, by its own address (#603; links from My tasks, the Control drawer and older bookmarks). Since #606 the record is
 * the panel of the Waiver Approval queue, so a reader who may see it is sent there with it selected. Anyone else, and a request on a
 * System the user can't see, gets the same "not available" notice, so existence isn't leaked.
 */
export default async function WaiverApprovalPage({ params }: PageProps<"/waiver-approvals/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "waiver-approvals", state: "no-user" });
  const approval = await getWaiverApproval(user, id);
  if (!approval) return accessState({ page: "waiver-approvals", state: "unavailable", user, thing: "Waiver Approval", back: { href: "/waiver-approvals", label: "Waiver Approvals" } });
  redirect(`/waiver-approvals?selected=${encodeURIComponent(approval.id)}`);
}
