"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { normalizeVendorName } from "@/lib/vendor-rules";

/** The Vendor a picker has chosen: `retired` only for the Vendor a System is already linked to, which stays valid. */
export type PickedVendor = { id: string; name: string; retired?: boolean };

type VendorOption = { id: string; name: string; websiteUrl: string | null; retired: boolean };
type Match = { id: string; name: string; websiteUrl: string | null; retired: boolean; match: "same" | "close" | "contains" };

const FIELD = "w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-rg-ink";
const BUTTON = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-3 py-1.5 text-sm text-rg-ink hover:border-rg-accent disabled:opacity-50";

const MATCH_WORDS: Record<Match["match"], string> = { same: "same name", close: "close spelling", contains: "similar name" };

/**
 * The minimal "Add a Vendor" form (#561): a name and optionally a website and a trust or security page. A name that resembles an
 * existing Vendor is answered by the server with the likely matches, shown here so the User can use one (`onUseExisting`) or
 * create a distinct Vendor anyway. `onCreated` gets the new Vendor.
 */
export function VendorCreateForm({
  onCreated,
  onUseExisting,
  onCancel,
}: {
  onCreated: (vendor: VendorOption) => void;
  onUseExisting?: (vendor: PickedVendor) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [trustUrl, setTrustUrl] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(createAnyway: boolean) {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/vendors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), websiteUrl: websiteUrl.trim() || undefined, trustUrl: trustUrl.trim() || undefined, createAnyway }),
      });
      const body = await response.json().catch(() => null);
      if (response.status === 409 && Array.isArray(body?.matches)) {
        setMatches(body.matches);
        return;
      }
      if (!response.ok) {
        setError(body?.error ?? "Failed to create the Vendor");
        return;
      }
      setName("");
      setWebsiteUrl("");
      setTrustUrl("");
      setMatches(null);
      onCreated(body.vendor as VendorOption);
    } catch {
      setError("Failed to create the Vendor");
    } finally {
      setSaving(false);
    }
  }

  return (
    <fieldset className="flex flex-col gap-2 rounded-[var(--rg-radius-md)] border border-rg-line p-3" disabled={saving}>
      <legend className="px-1 text-sm font-medium">Add a Vendor</legend>
      <label className="flex flex-col gap-1">
        Vendor name
        <input
          className={FIELD}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setMatches(null);
          }}
        />
      </label>
      <label className="flex flex-col gap-1">
        Vendor website (optional)
        <input className={FIELD} type="url" placeholder="https://" value={websiteUrl} onChange={(event) => setWebsiteUrl(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        Vendor trust or security page (optional)
        <input className={FIELD} type="url" placeholder="https://" value={trustUrl} onChange={(event) => setTrustUrl(event.target.value)} />
      </label>

      {matches && (
        <div role="group" aria-label="Likely matches" className="flex flex-col gap-2 rounded-[var(--rg-radius-md)] bg-rg-paper p-2">
          <p className="text-sm">These Vendors look like the one you are adding. {onUseExisting ? "Pick one if it is the same supplier." : "Check it isn't one of them."}</p>
          <ul className="flex flex-col gap-1">
            {matches.map((match) => (
              <li key={match.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {match.name}{" "}
                  <span className="text-rg-muted">
                    ({MATCH_WORDS[match.match]}
                    {match.retired ? ", retired" : ""})
                  </span>
                </span>
                {onUseExisting &&
                  (match.retired ? (
                    <span className="text-rg-muted">Can&apos;t be used</span>
                  ) : (
                    <button type="button" className={BUTTON} onClick={() => onUseExisting({ id: match.id, name: match.name })} aria-label={`Use ${match.name}`}>
                      Use this one
                    </button>
                  ))}
              </li>
            ))}
          </ul>
          <div>
            <button type="button" className={BUTTON} onClick={() => create(true)}>
              It is a different supplier: create it anyway
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm text-rg-danger" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {!matches && (
          <button type="button" className={BUTTON} disabled={name.trim() === ""} onClick={() => create(false)}>
            {saving ? "Adding…" : "Add Vendor"}
          </button>
        )}
        {onCancel && (
          <button type="button" className={BUTTON} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </fieldset>
  );
}

/**
 * The Vendor picker (#561), shared by the onboarding interview and the System page. It lists the **active** Vendors from
 * `/api/vendors?status=active` (searchable by name) and lets the User choose one, or none. The Vendor a System already links to
 * stays the choice even if it was retired since, marked as retired. When none fits and `canCreate` is set, "Add a Vendor" opens
 * the minimal form (`VendorCreateForm`), whose likely-match prompt lets the User pick an existing Vendor or create a distinct one.
 */
export function VendorPicker({
  value,
  onChange,
  label = "Vendor",
  canCreate = false,
  disabled = false,
}: {
  /** The chosen Vendor, or null for none. */
  value: PickedVendor | null;
  onChange: (vendor: PickedVendor | null) => void;
  label?: string;
  canCreate?: boolean;
  disabled?: boolean;
}) {
  const searchId = useId();
  const [options, setOptions] = useState<VendorOption[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/vendors?status=active")
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (!response.ok) setLoadError(body.error ?? "Failed to load the Vendors");
        else setOptions(body.vendors ?? []);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Failed to load the Vendors");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = useMemo(() => {
    const needle = normalizeVendorName(query);
    const list = (options ?? []).filter((option) => needle === "" || normalizeVendorName(option.name).includes(needle));
    // The current choice always stays in the list, whatever the search says, so the select never shows a stranger.
    if (value && !list.some((option) => option.id === value.id)) list.unshift({ id: value.id, name: value.name, websiteUrl: null, retired: value.retired ?? false });
    return list;
  }, [options, query, value]);

  function pick(vendor: PickedVendor | null) {
    onChange(vendor);
    setAdding(false);
  }

  return (
    <div className="flex flex-col gap-2" data-testid="vendor-picker">
      <label className="flex flex-col gap-1">
        {label}
        <select
          className={FIELD}
          value={value?.id ?? ""}
          disabled={disabled || (options === null && loadError === null)}
          onChange={(event) => {
            const option = (options ?? []).find((candidate) => candidate.id === event.target.value);
            pick(option ? { id: option.id, name: option.name } : null);
          }}
        >
          <option value="">No Vendor</option>
          {shown.map((option) => (
            <option key={option.id} value={option.id} disabled={option.retired && option.id !== value?.id}>
              {option.name}
              {option.retired ? " (retired)" : ""}
            </option>
          ))}
        </select>
      </label>
      {loadError && (
        <p className="text-sm text-rg-danger" role="alert">
          {loadError}
        </p>
      )}
      {options !== null && options.length > 8 && (
        <input className={FIELD} type="search" id={searchId} aria-label="Search Vendors" placeholder="Search Vendors by name" value={query} onChange={(event) => setQuery(event.target.value)} disabled={disabled} />
      )}
      {value?.retired && <p className="text-sm text-rg-muted">This Vendor is retired. The link stays valid, but it can&apos;t be chosen again once you pick another.</p>}

      {canCreate && !adding && (
        <div>
          <button type="button" className={BUTTON} disabled={disabled} onClick={() => setAdding(true)}>
            Not in the list? Add a Vendor
          </button>
        </div>
      )}

      {adding && (
        <VendorCreateForm
          onCreated={(created) => {
            setOptions((previous) => [...(previous ?? []), created].sort((a, b) => a.name.localeCompare(b.name)));
            pick({ id: created.id, name: created.name });
          }}
          onUseExisting={pick}
          onCancel={() => setAdding(false)}
        />
      )}
    </div>
  );
}
