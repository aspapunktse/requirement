import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getFollowUpPageView } from "@/lib/vendor-review-decisions";
import "@/app/home/home.css";
import "../../../vendors.css";
import { FollowUpAction } from "./FollowUpAction";
import { accessState } from "@/components/access/access-state";

/**
 * One follow-up action of a Vendor review (#570), as its owner's My tasks item opens it: the action, the Vendor and the due date.
 * It shows nothing of the review to someone who can't see it, and the Risk link only to someone who can read that Risk.
 */
export default async function FollowUpPage({ params }: PageProps<"/vendors/[id]/follow-ups/[followUpId]">) {
  const { id, followUpId } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "vendor-review", state: "no-user" });

  const result = await getFollowUpPageView(user, id, followUpId);
  if (result.status === 404) notFound();
  if (result.status !== 200) return accessState({ page: "vendor-review", state: "role", user, path: `/vendors/${id}/follow-ups/${followUpId}`, text: "Only Admins, Compliance Managers and the Vendor review’s owner and reviewer can see it.", back: { href: `/vendors/${id}`, label: "The Vendor" } });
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
