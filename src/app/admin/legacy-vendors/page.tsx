import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadLegacyReport } from "@/lib/legacy-vendors";
import { canCurateVendors } from "@/lib/vendor-rules";
import { listVendors } from "@/lib/vendors";
import "@/app/home/home.css";
import "@/app/vendors/vendors.css";
import { LegacyVendors } from "./LegacyVendors";
import { accessState } from "@/components/access/access-state";

/**
 * Linking the legacy vendor details (#562): Systems that still carry only a free-text vendor name, grouped for review, linked to a
 * shared Vendor by an Admin or Compliance Manager. Other roles get a plain refusal.
 */
export default async function LegacyVendorsPage() {
  const user = await getActingUser();
  if (!user) return accessState({ page: "legacy-vendors", state: "no-user" });
  if (!canCurateVendors(user)) return accessState({ page: "legacy-vendors", state: "role", user, path: "/admin/legacy-vendors" });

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
