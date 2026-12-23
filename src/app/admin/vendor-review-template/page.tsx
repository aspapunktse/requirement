import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { getTemplateView } from "@/lib/vendor-review-submission";
import "@/app/home/home.css";
import "@/app/vendors/vendors.css";
import { ReviewTemplateEditor } from "./ReviewTemplateEditor";
import { accessState } from "@/components/access/access-state";

/**
 * The Vendor review questionnaire (#569): a Compliance Manager edits a draft and publishes it as the next version; an Admin reads
 * it. Other roles get a plain refusal.
 */
export default async function VendorReviewTemplatePage() {
  const user = await getActingUser();
  if (!user) return accessState({ page: "vendor-review-template", state: "no-user" });
  const result = await getTemplateView(user);
  if (result.status !== 200) return accessState({ page: "vendor-review-template", state: "role", user, path: "/admin/vendor-review-template" });
  return (
    <div className="hc vd">
      <p className="vd-body">
        <Link href="/vendors">← Vendors</Link>
      </p>
      <ReviewTemplateEditor key={`${user.id}:${result.view.draft?.version ?? 0}:${result.view.published?.version ?? 0}`} view={result.view} />
    </div>
  );
}
