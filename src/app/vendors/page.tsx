import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { canReadReviewTemplate } from "@/lib/vendor-review-rules";
import { canCreateVendor, canCurateVendors } from "@/lib/vendor-rules";
import { listVendors } from "@/lib/vendors";
import "@/app/home/home.css";
import "./vendors.css";
import { VendorRegister } from "./VendorRegister";

/**
 * The Vendor register (#561): the shared Vendor records Systems link to, with how many of the Systems the viewer can see are
 * linked to each. Every signed-in role reads it; a System Owner, Risk Owner, Compliance Manager or Admin can add a Vendor.
 */
export default async function VendorsPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const vendors = await listVendors(user, { status: "all" });
  // Curators see every System, so the count is the whole estate's.
  const legacyCount = canCurateVendors(user) ? await prisma.system.count({ where: { vendorId: null, vendor: { not: null } } }) : null;
  return <VendorRegister key={user.id} vendors={vendors} canCreate={canCreateVendor(user)} legacyCount={legacyCount} templateLink={canReadReviewTemplate(user)} />;
}
