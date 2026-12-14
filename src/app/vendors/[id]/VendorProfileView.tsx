"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DUPLICATE_STAY_NOTE } from "@/lib/vendor-rules";
import { ONBOARDING_STATUS_LABEL } from "@/lib/internal-audit-system-filter";
import type { VendorProfile } from "@/lib/vendors";
import { VendorContracts } from "./VendorContracts";

const KIND_LABEL = { CREATED: "Created", EDITED: "Edited", RETIRED: "Retired", REACTIVATED: "Reactivated", CRITICAL_SET: "Marked Critical", CRITICAL_CLEARED: "Critical cleared" } as const;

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
  const [merging, setMerging] = useState(false);
  const [choices, setChoices] = useState<{ id: string; name: string }[] | null>(null);
  const [targetId, setTargetId] = useState("");
  const [mergeReason, setMergeReason] = useState("");
  const [mergeResult, setMergeResult] = useState<{ target: { name: string }; movedCount: number; stayedCount: number } | null>(null);

  async function startMerge() {
    setError(null);
    setMerging(true);
    try {
      const response = await fetch("/api/vendors?status=active");
      if (!response.ok) {
        setError(await errorOf(response, "Failed to load the Vendors"));
        setMerging(false);
        return;
      }
      const body = (await response.json()) as { vendors: { id: string; name: string }[] };
      setChoices(body.vendors.filter((choice) => choice.id !== vendor.id));
    } catch {
      setError("Failed to load the Vendors");
      setMerging(false);
    }
  }

  async function confirmMerge() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/vendors/${vendor.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetVendorId: targetId, reason: mergeReason.trim() }),
      });
      if (!response.ok) {
        setError(await errorOf(response, "Failed to mark the Vendor as a duplicate"));
        return;
      }
      setMergeResult(await response.json());
      setMerging(false);
      router.refresh();
    } catch {
      setError("Failed to mark the Vendor as a duplicate");
    } finally {
      setBusy(false);
    }
  }

  const moving = profile.systems.filter((system) => system.movesWithDuplicate);
  const staying = profile.systems.filter((system) => !system.movesWithDuplicate);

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
              <label htmlFor="vd-status-reason">{vendor.retired ? "Reason for reactivating" : "Reason for retiring"}</label>
              <div>
                <textarea id="vd-status-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
              </div>
              <div className="vd-btns">
                <button type="button" className="hc-btn" disabled={busy || reason.trim() === ""} onClick={() => send(`/api/vendors/${vendor.id}/status`, "POST", { status: retire, reason: reason.trim() }, "Failed to change the Vendor's status", () => setReason(""))}>
                  {vendor.retired ? "Reactivate" : "Retire"}
                </button>
              </div>
            </div>
          )}
          {mergeResult && (
            <p role="status">
              Marked as a duplicate of &quot;{mergeResult.target.name}&quot;: {mergeResult.movedCount} {mergeResult.movedCount === 1 ? "System" : "Systems"} moved, {mergeResult.stayedCount} stayed.
            </p>
          )}
          {canCurate && !vendor.retired && !merging && (
            <div className="vd-btns">
              <button type="button" className="hc-btn" onClick={startMerge}>
                Mark as duplicate of…
              </button>
            </div>
          )}
          {canCurate && merging && (
            <div className="vd-form" aria-label="Mark as duplicate">
              <div>
                <label htmlFor="vd-dup-target">Vendor to keep</label>
                <select id="vd-dup-target" value={targetId} onChange={(event) => setTargetId(event.target.value)} disabled={busy || choices === null}>
                  <option value="">{choices === null ? "Loading…" : "Pick an active Vendor"}</option>
                  {(choices ?? []).map((choice) => (
                    <option key={choice.id} value={choice.id}>
                      {choice.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="vd-dup-reason">Reason for retiring this duplicate</label>
                <textarea id="vd-dup-reason" rows={2} value={mergeReason} onChange={(event) => setMergeReason(event.target.value)} disabled={busy} />
              </div>
              <ul>
                <li>
                  Moves to the kept Vendor ({moving.length} you can see): {moving.length === 0 ? "none" : moving.map((system) => system.name).join(", ")}. Systems you can&apos;t see are moved too when their evaluation is open.
                </li>
                <li>
                  Stays on this Vendor ({staying.length} you can see): {staying.length === 0 ? "none" : staying.map((system) => `${system.name} (${DUPLICATE_STAY_NOTE})`).join(", ")}. This Vendor is then retired.
                </li>
              </ul>
              <div className="vd-btns">
                <button type="button" className="hc-btn primary" disabled={busy || targetId === "" || mergeReason.trim() === ""} onClick={confirmMerge}>
                  Move Systems and retire
                </button>
                <button type="button" className="hc-btn" disabled={busy} onClick={() => setMerging(false)}>
                  Cancel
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

      <VendorContracts rows={profile.contracts} />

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
