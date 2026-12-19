import { getActingUser } from "@/lib/acting-user";
import { getWaiverApproval } from "@/lib/waiver-approvals";
import { WaiverApprovalView } from "./WaiverApprovalView";

/**
 * One Waiver Approval (#603, slice 1 of #550), read-only for anyone who can see its System, with the decision form for a Risk Owner or
 * Admin who may decide it (neither the requester nor the System's current owner). Anyone else, and a request on a System the user can't
 * see, gets the same "not available" notice, so existence isn't leaked. The full display, with the Control drawer and reporting,
 * follows the design proposal the product owner picked (#606).
 */
export default async function WaiverApprovalPage({ params }: PageProps<"/waiver-approvals/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const approval = await getWaiverApproval(user, id);
  if (!approval) return <p className="p-6 text-rg-muted">This Waiver Approval is not available to you.</p>;
  return <WaiverApprovalView approval={approval} />;
}
