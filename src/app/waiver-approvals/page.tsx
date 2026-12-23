import { getActingUser } from "@/lib/acting-user";
import { loadWaiverQueue } from "@/lib/waiver-approval-queue";
import { WAIVER_DECIDER_ROLES } from "@/lib/waiver-approval-rules";
import { WaiverQueue } from "./WaiverQueue";
import { accessState } from "@/components/access/access-state";

/**
 * The Waiver Approval queue (#606, slice 4 of #550; design proposal A "Approver's queue"). Open to anyone signed in, narrowed by System
 * visibility in `loadWaiverQueue`: a Risk Owner or an Admin sees every System's approvals, an owner only those of their own Systems, and
 * a user who can open none gets an empty state. The selected record is the `?selected=` search param, so a link reopens it; it only
 * counts if it is in the user's own queue, so the page never says whether another record exists.
 */
export default async function WaiverApprovalQueuePage({ searchParams }: PageProps<"/waiver-approvals">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "waiver-approvals", state: "no-user" });

  const queue = await loadWaiverQueue(user);
  const requested = (await searchParams).selected;
  const known = typeof requested === "string" && (queue.approvals.some((approval) => approval.id === requested) || queue.noApproval.some((item) => `none:${item.assessmentId}` === requested));
  // Keyed on the acting user, so switching user starts from a clean state: no filter carried over.
  return <WaiverQueue key={user.id} queue={queue} selectedId={known ? (requested as string) : null} canApprove={WAIVER_DECIDER_ROLES.includes(user.role)} />;
}
