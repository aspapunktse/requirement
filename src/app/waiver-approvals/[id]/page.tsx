import { redirect } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getWaiverApproval } from "@/lib/waiver-approvals";

/**
 * One Waiver Approval, by its own address (#603; links from My tasks, the Control drawer and older bookmarks). Since #606 the record is
 * the panel of the Waiver Approval queue, so a reader who may see it is sent there with it selected. Anyone else, and a request on a
 * System the user can't see, gets the same "not available" notice, so existence isn't leaked.
 */
export default async function WaiverApprovalPage({ params }: PageProps<"/waiver-approvals/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const approval = await getWaiverApproval(user, id);
  if (!approval) return <p className="p-6 text-rg-muted">This Waiver Approval is not available to you.</p>;
  redirect(`/waiver-approvals?selected=${encodeURIComponent(approval.id)}`);
}
