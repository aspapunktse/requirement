"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ONBOARDING_STATUS_LABEL } from "@/lib/internal-audit-system-filter";
import type { VendorProfile } from "@/lib/vendors";

const KIND_LABEL = { CREATED: "Created", EDITED: "Edited", RETIRED: "Retired", REACTIVATED: "Reactivated" } as const;

async function errorOf(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({}));
  return typeof body.error === "string" ? body.error : fallback;
}

/**
 * The Vendor profile: details, linked Systems (only those the viewer can see, with their count and Onboarding Status) and the
 * history. An Admin or Compliance Manager edits the shared details and retires or reactivates the Vendor, with a reason.
 */
export function VendorProfileView({ profile, canCurate }: { profile: VendorProfile; canCurate: boolean }) {
  const router = useRouter();
  const { vendor } = profile;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(vendor.name);
  const [websiteUrl, setWebsiteUrl] = useState(vendor.websiteUrl ?? "");
  const [trustUrl, setTrustUrl] = useState(vendor.trustUrl ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(url: string, method: string, body: unknown, fallback: string, done: () => void) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        setError(await errorOf(response, fallback));
        return;
      }
      done();
      router.refresh();
    } catch {
      setError(fallback);
    } finally {
      setBusy(false);
    }
  }

  const retire = vendor.retired ? "ACTIVE" : "RETIRED";
  const statusSummary = Object.entries(profile.statusCounts)
    .map(([status, count]) => `${count} ${ONBOARDING_STATUS_LABEL[status as keyof typeof ONBOARDING_STATUS_LABEL] ?? status}`)
    .join(", ");

  return (
    <>
      <section className="hc-hero" aria-labelledby="vd-name">
        <div>
          <h1 id="vd-name">{vendor.name}</h1>
          <p className="hc-lede">
            {vendor.retired ? "Retired. It can't be linked to more Systems; existing links stay." : "Active."} Linked to {profile.systemCount} {profile.systemCount === 1 ? "System" : "Systems"} you can see
            {statusSummary ? ` (${statusSummary})` : ""}.
          </p>
        </div>
      </section>

      {error && (
        <p role="alert" className="vd-err vd-body">
          {error}
        </p>
      )}

      <section className="hc-card" aria-labelledby="vd-details-h">
        <div className="hc-card-h">
          <h2 id="vd-details-h">Details</h2>
          {canCurate && !editing && (
            <button type="button" className="hc-btn" onClick={() => {
                setName(vendor.name);
                setWebsiteUrl(vendor.websiteUrl ?? "");
                setTrustUrl(vendor.trustUrl ?? "");
                setEditing(true);
              }}
            >
              Edit
            </button>
          )}
        </div>
        <div className="vd-body">
          {editing ? (
            <form
              className="vd-form"
              onSubmit={(event) => {
                event.preventDefault();
                send(`/api/vendors/${vendor.id}`, "PATCH", { name: name.trim(), websiteUrl: websiteUrl.trim() || null, trustUrl: trustUrl.trim() || null }, "Failed to save the Vendor", () => setEditing(false));
              }}
            >
              <label>
                Vendor name
                <input value={name} onChange={(event) => setName(event.target.value)} disabled={busy} />
              </label>
              <label>
                Vendor website
                <input type="url" value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} placeholder="https://" disabled={busy} />
              </label>
              <label>
                Vendor trust or security page
                <input type="url" value={trustUrl} onChange={(event) => setTrustUrl(event.target.value)} placeholder="https://" disabled={busy} />
              </label>
              <div className="vd-btns">
                <button type="submit" className="hc-btn primary" disabled={busy || name.trim() === ""}>
                  Save
                </button>
                <button type="button" className="hc-btn" onClick={() => {
                    setName(vendor.name);
                    setWebsiteUrl(vendor.websiteUrl ?? "");
                    setTrustUrl(vendor.trustUrl ?? "");
                    setEditing(false);
                  }}
                  disabled={busy}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <dl className="sc-about">
              <div>
                <dt>Vendor website</dt>
                <dd>{vendor.websiteUrl ?? <span className="muted">Not set</span>}</dd>
              </div>
              <div>
                <dt>Vendor trust or security page</dt>
                <dd>{vendor.trustUrl ?? <span className="muted">Not set</span>}</dd>
              </div>
              {vendor.retired && (
                <div>
                  <dt>Retired</dt>
                  <dd>
                    {vendor.retiredReason}
                    {vendor.retiredByName ? ` (${vendor.retiredByName})` : ""}
                  </dd>
                </div>
              )}
            </dl>
          )}
          {canCurate && (
            <div className="vd-form">
              <label>
                {vendor.retired ? "Reason for reactivating" : "Reason for retiring"}
                <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
              </label>
              <div className="vd-btns">
                <button type="button" className="hc-btn" disabled={busy || reason.trim() === ""} onClick={() => send(`/api/vendors/${vendor.id}/status`, "POST", { status: retire, reason: reason.trim() }, "Failed to change the Vendor's status", () => setReason(""))}>
                  {vendor.retired ? "Reactivate" : "Retire"}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vd-systems-h">
        <div className="hc-card-h">
          <h2 id="vd-systems-h">Systems ({profile.systemCount})</h2>
        </div>
        <div className="vd-body">
          {profile.systems.length === 0 ? (
            <p className="muted">No Systems you can see are linked to this Vendor.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>System</th>
                  <th>Onboarding Status</th>
                  <th>Sensitivity Level</th>
                </tr>
              </thead>
              <tbody>
                {profile.systems.map((system) => (
                  <tr key={system.id}>
                    <td>
                      <Link href={`/systems/${system.id}`}>{system.name}</Link>
                    </td>
                    <td>{ONBOARDING_STATUS_LABEL[system.status]}</td>
                    <td>{system.sensitivityLabel ?? <span className="muted">Not set</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vd-history-h">
        <div className="hc-card-h">
          <h2 id="vd-history-h">History</h2>
        </div>
        <div className="vd-body">
          <ul className="vd-list">
            {profile.history.map((item) => (
              <li key={item.id}>
                <strong>{KIND_LABEL[item.kind]}</strong> by {item.who}, {new Date(item.at).toISOString().slice(0, 10)}: {item.detail}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
