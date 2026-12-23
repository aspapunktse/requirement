import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { canCurateVendors } from "@/lib/vendor-rules";
import { getVendorReviewView } from "@/lib/vendor-reviews";
import { getVendorProfile } from "@/lib/vendors";
import "@/app/home/home.css";
import "../vendors.css";
import { VendorProfileView } from "./VendorProfileView";
import { VendorReviewProgramme } from "./VendorReviewProgramme";
import { accessState } from "@/components/access/access-state";

/** One Vendor (#561): its details, the Systems linked to it that the viewer can see, and its history. */
export default async function VendorPage({ params }: PageProps<"/vendors/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "vendors", state: "no-user" });

  const profile = await getVendorProfile(user, id);
  if (!profile) {
    notFound();
  }
  // The review programme (#568) shows only to Admins, Compliance Managers and the named owner and reviewer: anyone else gets nothing.
  const reviews = await getVendorReviewView(user, id);
  return (
    <div className="hc vd">
      <p className="vd-body">
        <Link href="/vendors">← Vendors</Link>
      </p>
      <VendorProfileView key={`${user.id}:${profile.vendor.id}`} profile={profile} canCurate={canCurateVendors(user)} />
      {reviews.status === 200 && <VendorReviewProgramme key={`review:${user.id}:${id}`} vendorId={id} view={reviews.view} />}
    </div>
  );
}
