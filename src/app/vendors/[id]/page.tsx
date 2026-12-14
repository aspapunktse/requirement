import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { canCurateVendors } from "@/lib/vendor-rules";
import { getVendorProfile } from "@/lib/vendors";
import "@/app/home/home.css";
import "../vendors.css";
import { VendorProfileView } from "./VendorProfileView";

/** One Vendor (#561): its details, the Systems linked to it that the viewer can see, and its history. */
export default async function VendorPage({ params }: PageProps<"/vendors/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const profile = await getVendorProfile(user, id);
  if (!profile) {
    notFound();
  }
  return (
    <div className="hc vd">
      <p className="vd-body">
        <Link href="/vendors">← Vendors</Link>
      </p>
      <VendorProfileView key={`${user.id}:${profile.vendor.id}`} profile={profile} canCurate={canCurateVendors(user)} />
    </div>
  );
}
