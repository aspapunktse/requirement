"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LegacyGroup, LegacyReport } from "@/lib/legacy-vendors";

type VendorOption = { id: string; name: string };
type Match = { id: string; name: string; retired: boolean; match: "same" | "close" | "contains" };

const MATCH_WORDS = { same: "same name", close: "close spelling", contains: "similar name" } as const;

/**
 * The legacy vendor groups (#562). Each group lists its Systems with a checkbox (all ticked), so a group can be split by unticking
 * some; the ticked ones are linked to one existing active Vendor or to a new Vendor made from the legacy values, after a
 * confirmation. A linked System leaves the list (the page refreshes).
 */
export function LegacyVendors({ report, vendors }: { report: LegacyReport; vendors: VendorOption[] }) {
  return (
    <>
      <section className="hc-hero" aria-labelledby="lv-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Admin</span>
          </div>
          <h1 id="lv-title">Legacy vendors</h1>
          <p className="hc-lede">
            These Systems still carry a free-text vendor name from before the Vendor register. Link each to a shared Vendor: pick an existing one or create it from the legacy
            details. The legacy text stays on the System. Untick a System to leave it out, so separately contracted suppliers that share a name stay distinct.
          </p>
        </div>
      </section>
      {report.groups.length === 0 ? (
        <section className="hc-card">
          <div className="vd-body">
            <p className="muted">No legacy vendor rows are left to link.</p>
          </div>
        </section>
      ) : (
        <>
          <p className="vd-body muted">
            {report.systemCount} System{report.systemCount === 1 ? "" : "s"}{report.linkableCount < report.systemCount ? ` (${report.linkableCount} can be linked)` : ""} in {report.groups.length} group{report.groups.length === 1 ? "" : "s"}.
          </p>
          {report.groups.map((group) => (
            <GroupCard key={`${group.key}:${group.systems.map((system) => system.id).join(",")}`} group={group} vendors={vendors} />
          ))}
        </>
      )}
    </>
  );
}

function GroupCard({ group, vendors }: { group: LegacyGroup; vendors: VendorOption[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(group.systems.filter((system) => !system.closed).map((system) => system.id)));
  const [mode, setMode] = useState<"existing" | "new">(() => (group.likelyVendors.some((vendor) => !vendor.retired) ? "existing" : "new"));
  const [vendorId, setVendorId] = useState(() => group.likelyVendors.find((vendor) => !vendor.retired)?.id ?? "");
  const [name, setName] = useState(group.name);
  const [websiteUrl, setWebsiteUrl] = useState(group.websiteUrls[0] ?? "");
  const [trustUrl, setTrustUrl] = useState(group.trustUrls[0] ?? "");
  const [confirming, setConfirming] = useState(false);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ids = group.systems.filter((system) => picked.has(system.id)).map((system) => system.id);
  const targetName = mode === "existing" ? (vendors.find((vendor) => vendor.id === vendorId)?.name ?? "") : name.trim();
  const ready = ids.length > 0 && (mode === "existing" ? vendorId !== "" : name.trim() !== "");

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setConfirming(false);
  }

  async function link(createAnyway: boolean) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/legacy-vendors/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "existing"
            ? { systemIds: ids, vendorId }
            : { systemIds: ids, create: { name: name.trim(), websiteUrl: websiteUrl.trim() || undefined, trustUrl: trustUrl.trim() || undefined, createAnyway } },
        ),
      });
      const body = await response.json().catch(() => null);
      if (response.status === 409 && Array.isArray(body?.matches)) {
        setMatches(body.matches);
        setConfirming(false);
        return;
      }
      if (!response.ok) {
        setError(body?.error ?? "Failed to link the Systems");
        setConfirming(false);
        return;
      }
      setConfirming(false);
      router.refresh();
    } catch {
      setError("Failed to link the Systems");
    } finally {
      setSaving(false);
    }
  }

  const headingId = `lv-${group.key}`;
  return (
    <section className="hc-card" aria-labelledby={headingId}>
      <div className="hc-card-h">
        <h2 id={headingId}>{group.name}</h2>
        <p>
          {group.systems.length} System{group.systems.length === 1 ? "" : "s"}
        </p>
      </div>
      <div className="vd-body">
        {group.spellings.length > 1 && <p className="muted">Spelled: {group.spellings.map((spelling) => `${spelling.name} (${spelling.count})`).join(", ")}</p>}
        {group.websiteConflict && <p role="status">Conflicting websites: {group.websiteUrls.join(", ")}</p>}
        {group.trustConflict && <p role="status">Conflicting trust or security pages: {group.trustUrls.join(", ")}</p>}
        {group.similarGroups.length > 0 && (
          <p role="status">
            Might be the same supplier as: {group.similarGroups.map((similar) => `${similar.name} (${MATCH_WORDS[similar.match]})`).join(", ")}
          </p>
        )}
        {group.likelyVendors.length > 0 && (
          <p role="status">
            Existing Vendors that look like it: {group.likelyVendors.map((vendor) => `${vendor.name} (${MATCH_WORDS[vendor.match]}${vendor.retired ? ", retired" : ""})`).join(", ")}
          </p>
        )}
        <table>
          <thead>
            <tr>
              <th>Link</th>
              <th>System</th>
              <th>Legacy vendor</th>
              <th>Website</th>
              <th>Trust or security page</th>
            </tr>
          </thead>
          <tbody>
            {group.systems.map((system) => (
              <tr key={system.id}>
                <td>
                  <input type="checkbox" aria-label={`Link ${system.name}`} checked={picked.has(system.id)} disabled={system.closed} onChange={() => toggle(system.id)} />
                </td>
                <td>
                  <Link href={`/systems/${system.id}`}>{system.name}</Link>
                  {system.closed && <span className="vd-tag"> Evaluation closed: read-only</span>}
                </td>
                <td>{system.vendor}</td>
                <td>{system.vendorWebsiteUrl ?? <span className="muted">Not set</span>}</td>
                <td>{system.vendorTrustUrl ?? <span className="muted">Not set</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <fieldset className="vd-form" disabled={saving}>
          <legend>Link {ids.length} selected System{ids.length === 1 ? "" : "s"} to</legend>
          <div className="vd-btns" role="group" aria-label={`Target for ${group.name}`}>
            <button type="button" className="hc-btn" aria-pressed={mode === "existing"} onClick={() => { setMode("existing"); setConfirming(false); setMatches(null); }}>
              An existing Vendor
            </button>
            <button type="button" className="hc-btn" aria-pressed={mode === "new"} onClick={() => { setMode("new"); setConfirming(false); }}>
              A new Vendor
            </button>
          </div>
          {mode === "existing" ? (
            <label>
              Vendor
              <select value={vendorId} onChange={(event) => { setVendorId(event.target.value); setConfirming(false); }}>
                <option value="">Choose a Vendor</option>
                {vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                Vendor name
                <input value={name} onChange={(event) => { setName(event.target.value); setMatches(null); setConfirming(false); }} />
              </label>
              <UrlField label="Vendor website" value={websiteUrl} options={group.websiteUrls} onChange={setWebsiteUrl} />
              <UrlField label="Vendor trust or security page" value={trustUrl} options={group.trustUrls} onChange={setTrustUrl} />
            </>
          )}
          {matches && (
            <div role="group" aria-label="Likely matches" className="vd-form">
              <p>These Vendors look like the one you are creating. Pick one under &quot;An existing Vendor&quot; if it is the same supplier.</p>
              <ul className="vd-list">
                {matches.map((match) => (
                  <li key={match.id}>
                    {match.name} ({MATCH_WORDS[match.match]}
                    {match.retired ? ", retired" : ""})
                  </li>
                ))}
              </ul>
              <div>
                <button type="button" className="hc-btn" onClick={() => link(true)}>
                  It is a different supplier: create it anyway
                </button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="vd-err">
              {error}
            </p>
          )}
          {confirming ? (
            <div className="vd-btns">
              <span>
                Link {ids.length} System{ids.length === 1 ? "" : "s"} to {mode === "new" ? "a new Vendor " : ""}&quot;{targetName}&quot;?
              </span>
              <button type="button" className="hc-btn primary" onClick={() => link(false)}>
                Confirm
              </button>
              <button type="button" className="hc-btn" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <div>
              <button type="button" className="hc-btn primary" disabled={!ready} onClick={() => setConfirming(true)}>
                Link selected Systems
              </button>
            </div>
          )}
        </fieldset>
      </div>
    </section>
  );
}

/** A URL field; when the group's Systems give several, they are offered as choices, and the field stays editable. */
function UrlField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <label>
      {label}
      {options.length > 1 && (
        <select aria-label={`${label}: choose from the legacy values`} value={options.includes(value) ? value : ""} onChange={(event) => onChange(event.target.value)}>
          <option value="">None (leave empty)</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      )}
      <input type="url" placeholder="https://" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
