import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { getTemplateView } from "@/lib/vendor-review-submission";
import "@/app/home/home.css";
import "@/app/vendors/vendors.css";
import { ReviewTemplateEditor } from "./ReviewTemplateEditor";

/**
 * The Vendor review questionnaire (#569): a Compliance Manager edits a draft and publishes it as the next version; an Admin reads
 * it. Other roles get a plain refusal.
 */
export default async function VendorReviewTemplatePage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const result = await getTemplateView(user);
  if (result.status !== 200) return <p className="p-6 text-rg-muted">Only a Compliance Manager or an Admin can open the Vendor review questionnaire.</p>;
  return (
    <div className="hc vd">
      <p className="vd-body">
        <Link href="/vendors">← Vendors</Link>
      </p>
      <ReviewTemplateEditor key={`${user.id}:${result.view.draft?.version ?? 0}:${result.view.published?.version ?? 0}`} view={result.view} />
    </div>
  );
}
