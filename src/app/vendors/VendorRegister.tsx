"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { VendorCreateForm } from "@/components/VendorPicker";
import { normalizeVendorName } from "@/lib/vendor-rules";
import type { VendorListItem } from "@/lib/vendors";

type StatusFilter = "active" | "retired" | "all";

/**
 * The register table: name, website, status and the number of linked Systems the viewer can see. Search matches the Vendor's
 * name (never a System's), the status filter defaults to active Vendors. A creator gets the minimal "Add a Vendor" form, with
 * the likely-match prompt.
 */
export function VendorRegister({ vendors, canCreate, legacyCount = null, templateLink = false }: { vendors: VendorListItem[]; canCreate: boolean; legacyCount?: number | null; templateLink?: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<StatusFilter>("active");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  const shown = useMemo(() => {
    const needle = normalizeVendorName(query);
    return vendors.filter((vendor) => (status === "all" || (status === "retired") === vendor.retired) && (needle === "" || normalizeVendorName(vendor.name).includes(needle)));
  }, [vendors, status, query]);
  const retiredCount = vendors.filter((vendor) => vendor.retired).length;

  return (
    <div className="hc vd">
      <section className="hc-hero" aria-labelledby="vd-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Systems</span>
          </div>
          <h1 id="vd-title">Vendors</h1>
          <p className="hc-lede">A Vendor is a supplier Systems are bought from. One record is shared by every System that uses it, so a name or a link is kept in one place.</p>
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vd-register-h">
        <div className="hc-card-h">
          <h2 id="vd-register-h">Register</h2>
          {canCreate && !adding && (
            <button type="button" className="hc-btn primary" onClick={() => setAdding(true)}>
              Add a Vendor
            </button>
          )}
        </div>
        <div className="vd-body">
          {legacyCount !== null && legacyCount > 0 && (
            <p>
              {legacyCount} System{legacyCount === 1 ? " has" : "s have"} a legacy vendor name that is not linked to a Vendor yet. <Link href="/admin/legacy-vendors">Link legacy vendors</Link>
            </p>
          )}
          {templateLink && (
            <p>
              <Link href="/admin/vendor-review-template">Vendor review questions</Link>: the questionnaire the relationship owner answers in each Vendor review.
            </p>
          )}
          {adding && (
            <VendorCreateForm
              onCreated={() => {
                setAdding(false);
                router.refresh();
              }}
              onCancel={() => setAdding(false)}
            />
          )}
          <div className="vd-bar">
            <input type="search" aria-label="Search Vendors" placeholder="Search by name" value={query} onChange={(event) => setQuery(event.target.value)} />
            <div className="vd-btns" role="group" aria-label="Status">
              {(["active", "retired", "all"] as const).map((value) => (
                <button key={value} type="button" className="hc-btn" aria-pressed={status === value} onClick={() => setStatus(value)}>
                  {value === "active" ? "Active" : value === "retired" ? `Retired (${retiredCount})` : "All"}
                </button>
              ))}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="muted">{vendors.length === 0 ? "No Vendors yet." : "No Vendor matches."}</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Website</th>
                  <th>Status</th>
                  <th className="vd-num">Systems</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((vendor) => (
                  <tr key={vendor.id}>
                    <td>
                      <Link href={`/vendors/${vendor.id}`}>{vendor.name}</Link>
                    </td>
                    <td>{vendor.websiteUrl ?? <span className="muted">Not set</span>}</td>
                    <td>{vendor.retired ? <span className="vd-tag">Retired</span> : "Active"}</td>
                    <td className="vd-num">{vendor.systemCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
