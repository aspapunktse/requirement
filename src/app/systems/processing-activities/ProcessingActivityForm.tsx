"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { SAFEGUARD_LABELS, TRANSFER_SAFEGUARDS, type TransferSafeguardValue } from "@/lib/processing-activity-rules";

type Option = { id: string; name: string };
export type ProcessingActivityChoices = { systems: Option[]; informationTypes: Option[]; vendors: Option[]; users: Option[] };
export type ProcessingActivityFormValues = {
  id: string;
  name: string;
  purpose: string;
  ownerId: string;
  categoriesOfPeople: string;
  retention: string;
  recipients: string;
  systemIds: string[];
  informationTypeIds: string[];
  vendorIds: string[];
  transfers: { country: string; safeguard: TransferSafeguardValue; vendorId: string | null; note: string | null }[];
};

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";

function Checks({ legend, options, selected, onChange }: { legend: string; options: Option[]; selected: string[]; onChange: (ids: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-semibold text-rg-ink">{legend}</legend>
      {options.length === 0 && <span className="text-sm text-rg-muted">None to choose from.</span>}
      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
        {options.map((option) => (
          <label key={option.id} className="flex items-center gap-2 text-sm text-rg-ink">
            <input
              type="checkbox"
              checked={selected.includes(option.id)}
              onChange={() => onChange(selected.includes(option.id) ? selected.filter((id) => id !== option.id) : [...selected, option.id])}
            />
            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Creates or edits a Processing Activity (#646): minimal. `activity` set means an edit (PATCH), otherwise a create (POST). Saves to
 * /api/processing-activities and opens the detail page. A deactivated current owner and a retired linked Vendor stay selectable so
 * saving other fields doesn't drop them.
 */
export function ProcessingActivityForm({ activity, choices, currentUserId, defaultSystemIds = [] }: { activity?: ProcessingActivityFormValues; choices: ProcessingActivityChoices; currentUserId: string; /** For a new activity: the Systems linked to start with (the System view declares from a System). */ defaultSystemIds?: string[] }) {
  const router = useRouter();
  const [name, setName] = useState(activity?.name ?? "");
  const [purpose, setPurpose] = useState(activity?.purpose ?? "");
  const [ownerId, setOwnerId] = useState(activity?.ownerId ?? currentUserId);
  const [categoriesOfPeople, setCategories] = useState(activity?.categoriesOfPeople ?? "");
  const [retention, setRetention] = useState(activity?.retention ?? "");
  const [recipients, setRecipients] = useState(activity?.recipients ?? "");
  const [systemIds, setSystemIds] = useState(activity?.systemIds ?? defaultSystemIds.filter((id) => choices.systems.some((system) => system.id === id)));
  const [informationTypeIds, setInformationTypeIds] = useState(activity?.informationTypeIds ?? []);
  const [vendorIds, setVendorIds] = useState(activity?.vendorIds ?? []);
  const [transfers, setTransfers] = useState(activity?.transfers ?? []);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setTransfer = (index: number, patch: Partial<ProcessingActivityFormValues["transfers"][number]>) =>
    setTransfers(transfers.map((transfer, at) => (at === index ? { ...transfer, ...patch } : transfer)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(activity ? `/api/processing-activities/${activity.id}` : "/api/processing-activities", {
        method: activity ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, purpose, ownerId, categoriesOfPeople, retention, recipients, systemIds, informationTypeIds, vendorIds, transfers }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The Processing Activity could not be saved");
        return;
      }
      // After handing the activity over, the caller may no longer read it: go to the list instead of a 404.
      router.push(body.canRead === false ? "/systems/processing-activities?saved=handed" : `/systems/processing-activities/${body.activity.id}`);
      router.refresh();
    } catch {
      setError("The Processing Activity could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={activity ? "Edit Processing Activity" : "New Processing Activity"} className="flex max-w-2xl flex-col gap-4 rounded-2xl border border-rg-line bg-rg-surface p-5">
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Name
        <input className={FIELD} value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Purpose
        <textarea className={FIELD} value={purpose} onChange={(event) => setPurpose(event.target.value)} maxLength={2000} rows={3} required />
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
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Categories of people
        <input className={FIELD} value={categoriesOfPeople} onChange={(event) => setCategories(event.target.value)} maxLength={1000} required placeholder="e.g. Employees, job applicants" />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Retention
        <input className={FIELD} value={retention} onChange={(event) => setRetention(event.target.value)} maxLength={1000} required placeholder="e.g. 2 years after the case is closed" />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Recipients
        <input className={FIELD} value={recipients} onChange={(event) => setRecipients(event.target.value)} maxLength={1000} placeholder="Who receives the data" />
      </label>
      <Checks legend="Systems" options={choices.systems} selected={systemIds} onChange={setSystemIds} />
      <Checks legend="Information Types" options={choices.informationTypes} selected={informationTypeIds} onChange={setInformationTypeIds} />
      <Checks legend="Vendors" options={choices.vendors} selected={vendorIds} onChange={setVendorIds} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold text-rg-ink">Transfers outside the EU/EEA</legend>
        {transfers.length === 0 && <span className="text-sm text-rg-muted">No transfers.</span>}
        {transfers.map((transfer, index) => (
          <div key={index} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Country
              <input className={FIELD} value={transfer.country} onChange={(event) => setTransfer(index, { country: event.target.value })} maxLength={100} required />
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Safeguard
              <select className={FIELD} value={transfer.safeguard} onChange={(event) => setTransfer(index, { safeguard: event.target.value as TransferSafeguardValue })}>
                {TRANSFER_SAFEGUARDS.map((safeguard) => (
                  <option key={safeguard} value={safeguard}>
                    {SAFEGUARD_LABELS[safeguard]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-rg-ink">
              Vendor
              <select className={FIELD} value={transfer.vendorId ?? ""} onChange={(event) => setTransfer(index, { vendorId: event.target.value || null })}>
                <option value="">No Vendor</option>
                {choices.vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="button" variant="secondary" onClick={() => setTransfers(transfers.filter((_, at) => at !== index))}>
              Remove transfer
            </Button>
          </div>
        ))}
        <div>
          <Button type="button" variant="secondary" onClick={() => setTransfers([...transfers, { country: "", safeguard: "STANDARD_CONTRACTUAL_CLAUSES", vendorId: null, note: null }])}>
            Add a transfer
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
          {saving ? "Saving…" : activity ? "Save changes" : "Create"}
        </Button>
      </div>
    </form>
  );
}
