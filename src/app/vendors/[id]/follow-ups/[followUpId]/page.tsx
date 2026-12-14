import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getFollowUpPageView } from "@/lib/vendor-review-decisions";
import "@/app/home/home.css";
import "../../../vendors.css";
import { FollowUpAction } from "./FollowUpAction";

/**
 * One follow-up action of a Vendor review (#570), as its owner's My tasks item opens it: the action, the Vendor and the due date.
 * It shows nothing of the review to someone who can't see it, and the Risk link only to someone who can read that Risk.
 */
export default async function FollowUpPage({ params }: PageProps<"/vendors/[id]/follow-ups/[followUpId]">) {
  const { id, followUpId } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const result = await getFollowUpPageView(user, id, followUpId);
  if (result.status === 404) notFound();
  if (result.status !== 200) return <p className="p-6 text-rg-muted">You can&apos;t see this follow-up.</p>;
  return (
    <div className="hc vd">
      {result.view.reviewHref && (
        <p className="vd-body">
          <Link href={result.view.reviewHref}>← {result.view.vendorName}: the review</Link>
        </p>
      )}
      <FollowUpAction key={`${user.id}:${followUpId}`} view={result.view} />
    </div>
  );
}
