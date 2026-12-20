"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  IMPACT_LABELS,
  IMPACT_LEVELS,
  RECOVERY_ROLES,
  ROLE_LABELS,
  TIER_LABELS,
  TIERS,
  VENDOR_ROLES,
  type ImpactLevelValue,
  type RecoveryRoleValue,
  type TierValue,
} from "@/lib/business-service-rules";

type Option = { id: string; name: string };
export type BusinessServiceChoices = { systems: Option[]; vendors: Option[]; users: Option[] };
type SystemRow = { systemId: string; role: RecoveryRoleValue; recoveryTimeHours: string; recoveryPointMinutes: string };
type VendorRow = { vendorId: string; role: RecoveryRoleValue; recoveryTimeHours: string; recoveryPointMinutes: string };
export type BusinessServiceFormValues = {
  id: string;
  name: string;
  summary: string;
  ownerId: string;
  recoveryTimeHours: number;
  recoveryPointMinutes: number;
  tier: TierValue;
  maxOutageHours: number;
  impact: { financial: ImpactLevelValue; legal: ImpactLevelValue; safety: ImpactLevelValue; reputation: ImpactLevelValue; note: string };
  systems: { systemId: string; role: RecoveryRoleValue; recoveryTimeHours: number; recoveryPointMinutes: number }[];
  vendors: { vendorId: string; role: RecoveryRoleValue; recoveryTimeHours: number; recoveryPointMinutes: number }[];
};

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";
const NUMBER = `${FIELD} w-28`;
const DIMENSIONS = ["financial", "legal", "safety", "reputation"] as const;

/** An empty box is not zero: it is sent as a missing number and refused. */
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

/**
 * Creates or edits a Business Service (#650): minimal. `service` set means an edit (PATCH), otherwise a create (POST). The primary
 * System is the one System with the Primary role; every other dependency picks another role. Dependencies on Systems the editor can't
 * see are not listed and are kept by the server.
 */
export function BusinessServiceForm({ service, choices, currentUserId }: { service?: BusinessServiceFormValues; choices: BusinessServiceChoices; currentUserId: string }) {
  const router = useRouter();
  const [name, setName] = useState(service?.name ?? "");
  const [summary, setSummary] = useState(service?.summary ?? "");
  const [ownerId, setOwnerId] = useState(service?.ownerId ?? currentUserId);
  const [rto, setRto] = useState(String(service?.recoveryTimeHours ?? 8));
  const [rpo, setRpo] = useState(String(service?.recoveryPointMinutes ?? 60));
  const [tier, setTier] = useState<TierValue>(service?.tier ?? "IMPORTANT");
  const [maxOutage, setMaxOutage] = useState(String(service?.maxOutageHours ?? 24));
  const [impact, setImpact] = useState(service?.impact ?? { financial: "LOW" as ImpactLevelValue, legal: "LOW" as ImpactLevelValue, safety: "LOW" as ImpactLevelValue, reputation: "LOW" as ImpactLevelValue, note: "" });
  const [systems, setSystems] = useState<SystemRow[]>((service?.systems ?? []).map((entry) => ({ ...entry, recoveryTimeHours: String(entry.recoveryTimeHours), recoveryPointMinutes: String(entry.recoveryPointMinutes) })));
  const [vendors, setVendors] = useState<VendorRow[]>((service?.vendors ?? []).map((entry) => ({ ...entry, recoveryTimeHours: String(entry.recoveryTimeHours), recoveryPointMinutes: String(entry.recoveryPointMinutes) })));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setSystem = (index: number, patch: Partial<SystemRow>) => setSystems(systems.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  const setVendor = (index: number, patch: Partial<VendorRow>) => setVendors(vendors.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  const makePrimary = (index: number) =>
    setSystems(systems.map((row, at) => (at === index ? { ...row, role: "PRIMARY" } : row.role === "PRIMARY" ? { ...row, role: "SUPPORTING" } : row)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(service ? `/api/business-services/${service.id}` : "/api/business-services", {
        method: service ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          summary,
          ownerId,
          recoveryTimeHours: toNumber(rto),
          recoveryPointMinutes: toNumber(rpo),
          tier,
          maxOutageHours: toNumber(maxOutage),
          impact,
          systems: systems.map((row) => ({ ...row, recoveryTimeHours: toNumber(row.recoveryTimeHours), recoveryPointMinutes: toNumber(row.recoveryPointMinutes) })),
          vendors: vendors.map((row) => ({ ...row, recoveryTimeHours: toNumber(row.recoveryTimeHours), recoveryPointMinutes: toNumber(row.recoveryPointMinutes) })),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The Business Service could not be saved");
        return;
      }
      // After handing the service over, the caller may no longer read it: go to the list instead of a 404.
      router.push(body.canRead === false ? "/systems/business-services?saved=handed" : `/systems/business-services/${body.service.id}`);
      router.refresh();
    } catch {
      setError("The Business Service could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={service ? "Edit Business Service" : "New Business Service"} className="flex max-w-3xl flex-col gap-4 rounded-2xl border border-rg-line bg-rg-surface p-5">
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Name
        <input className={FIELD} value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Summary
        <textarea className={FIELD} value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={2000} rows={2} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Owner
        <select className={FIELD} value={ownerId} onChange={(event) => setOwnerId(event.target.value)} required>
          {choices.users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-1 font-semibold text-rg-ink">Targets of the service</legend>
        <label className="flex flex-col gap-1 text-sm text-rg-ink">
          Recovery time (hours)
          <input className={NUMBER} type="number" min={0} step={1} value={rto} onChange={(event) => setRto(event.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-sm text-rg-ink">
          Recovery point (minutes)
          <input className={NUMBER} type="number" min={0} step={1} value={rpo} onChange={(event) => setRpo(event.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-sm text-rg-ink">
          Longest tolerable outage (hours)
          <input className={NUMBER} type="number" min={0} step={1} value={maxOutage} onChange={(event) => setMaxOutage(event.target.value)} required />
        </label>
      </fieldset>
      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-1 font-semibold text-rg-ink">Impact assessment</legend>
        <label className="flex flex-col gap-1 text-sm text-rg-ink">
          Tier
          <select className={FIELD} value={tier} onChange={(event) => setTier(event.target.value as TierValue)}>
            {TIERS.map((value) => (
              <option key={value} value={value}>
                {TIER_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        {DIMENSIONS.map((dimension) => (
          <label key={dimension} className="flex flex-col gap-1 text-sm capitalize text-rg-ink">
            {dimension}
            <select className={FIELD} value={impact[dimension]} onChange={(event) => setImpact({ ...impact, [dimension]: event.target.value as ImpactLevelValue })}>
              {IMPACT_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {IMPACT_LABELS[level]}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="flex w-full flex-col gap-1 text-sm text-rg-ink">
          Impact note
          <textarea className={FIELD} value={impact.note} onChange={(event) => setImpact({ ...impact, note: event.target.value })} maxLength={2000} rows={2} required />
        </label>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold text-rg-ink">Depends on: Systems</legend>
        <p className="text-sm text-rg-muted">Recovery dependencies are not Control Inheritance. With any dependency, one System is the primary.</p>
        {systems.length === 0 && <span className="text-sm text-rg-muted">No System dependencies.</span>}
        {systems.map((row, index) => (
          <div key={index} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              System
              <select className={FIELD} value={row.systemId} onChange={(event) => setSystem(index, { systemId: event.target.value })} required>
                <option value="">Choose a System</option>
                {choices.systems.map((system) => (
                  <option key={system.id} value={system.id}>
                    {system.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Recovery role
              <select
                className={FIELD}
                value={row.role}
                onChange={(event) => (event.target.value === "PRIMARY" ? makePrimary(index) : setSystem(index, { role: event.target.value as RecoveryRoleValue }))}
              >
                {RECOVERY_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Recovery time (hours)
              <input className={NUMBER} type="number" min={0} step={1} value={row.recoveryTimeHours} onChange={(event) => setSystem(index, { recoveryTimeHours: event.target.value })} required />
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Recovery point (minutes)
              <input className={NUMBER} type="number" min={0} step={1} value={row.recoveryPointMinutes} onChange={(event) => setSystem(index, { recoveryPointMinutes: event.target.value })} required />
            </label>
            <Button type="button" variant="secondary" onClick={() => setSystems(systems.filter((_, at) => at !== index))}>
              Remove System
            </Button>
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setSystems([...systems, { systemId: "", role: systems.some((row) => row.role === "PRIMARY") ? "SUPPORTING" : "PRIMARY", recoveryTimeHours: "8", recoveryPointMinutes: "60" }])}
          >
            Add a System
          </Button>
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold text-rg-ink">Depends on: Vendors</legend>
        {vendors.length === 0 && <span className="text-sm text-rg-muted">No Vendor dependencies.</span>}
        {vendors.map((row, index) => (
          <div key={index} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Vendor
              <select className={FIELD} value={row.vendorId} onChange={(event) => setVendor(index, { vendorId: event.target.value })} required>
                <option value="">Choose a Vendor</option>
                {choices.vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Recovery role
              <select className={FIELD} value={row.role} onChange={(event) => setVendor(index, { role: event.target.value as RecoveryRoleValue })}>
                {VENDOR_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Recovery time (hours)
              <input className={NUMBER} type="number" min={0} step={1} value={row.recoveryTimeHours} onChange={(event) => setVendor(index, { recoveryTimeHours: event.target.value })} required />
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Recovery point (minutes)
              <input className={NUMBER} type="number" min={0} step={1} value={row.recoveryPointMinutes} onChange={(event) => setVendor(index, { recoveryPointMinutes: event.target.value })} required />
            </label>
            <Button type="button" variant="secondary" onClick={() => setVendors(vendors.filter((_, at) => at !== index))}>
              Remove Vendor
            </Button>
          </div>
        ))}
        <div>
          <Button type="button" variant="secondary" onClick={() => setVendors([...vendors, { vendorId: "", role: "EXTERNAL_PROVIDER", recoveryTimeHours: "8", recoveryPointMinutes: "60" }])}>
            Add a Vendor
          </Button>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : service ? "Save changes" : "Create"}
        </Button>
      </div>
    </form>
  );
}
