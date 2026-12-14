import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getReviewPageView } from "@/lib/vendor-review-submission";
import "@/app/home/home.css";
import "../../../vendors.css";
import { VendorReviewPage } from "./VendorReviewPage";

/**
 * One Vendor review (#569): the questionnaire and its answers, the evidence references, the scope, the coverage gaps, the revisions
 * and the history. Only Admins, Compliance Managers and the review's owner and reviewer see it; anyone else gets a plain refusal.
 */
export default async function ReviewPage({ params }: PageProps<"/vendors/[id]/reviews/[reviewId]">) {
  const { id, reviewId } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const result = await getReviewPageView(user, id, reviewId);
  if (result.status === 404) notFound();
  if (result.status !== 200) return <p className="p-6 text-rg-muted">You can&apos;t see this Vendor&apos;s reviews.</p>;
  return (
    <div className="hc vd">
      <p className="vd-body">
        <Link href={`/vendors/${id}`}>← {result.view.review.vendorName}</Link>
      </p>
      <VendorReviewPage key={`${user.id}:${reviewId}`} view={result.view} />
    </div>
  );
}
