import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadLegacyReport } from "@/lib/legacy-vendors";
import { canCurateVendors } from "@/lib/vendor-rules";
import { listVendors } from "@/lib/vendors";
import "@/app/home/home.css";
import "@/app/vendors/vendors.css";
import { LegacyVendors } from "./LegacyVendors";

/**
 * Linking the legacy vendor details (#562): Systems that still carry only a free-text vendor name, grouped for review, linked to a
 * shared Vendor by an Admin or Compliance Manager. Other roles get a plain refusal.
 */
export default async function LegacyVendorsPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  if (!canCurateVendors(user)) return <p className="p-6 text-rg-muted">Only Admins and Compliance Managers can link legacy vendor details.</p>;

  const [report, vendors] = await Promise.all([loadLegacyReport(), listVendors(user, { status: "active" })]);
  return (
    <div className="hc vd">
      <p className="vd-body">
        <Link href="/vendors">← Vendors</Link>
      </p>
      <LegacyVendors key={user.id} report={report} vendors={vendors.map((vendor) => ({ id: vendor.id, name: vendor.name }))} />
    </div>
  );
}
