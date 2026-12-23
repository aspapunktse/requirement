"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { REASSESSMENT_TEXT, RISK_TIERS, RISK_TIER_LABELS, type RiskTierValue } from "@/lib/ai-use-case-rules";

type Option = { id: string; name: string };
export type AiUseCaseChoices = { systems: { id: string; name: string; informationTypes: Option[] }[]; users: Option[] };
export type AiUseCaseFormValues = {
  id: string;
  name: string;
  systemId: string;
  ownerId: string;
  intendedUse: string;
  modelReference: string;
  dataCategories: string[];
  informationTypes: Option[];
  humanOversight: string;
  riskTier: RiskTierValue;
};

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";

/** Data categories are typed one per line (commas also separate); blanks are dropped. */
export const parseCategories = (value: string) => value.split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean);

/**
 * Adds or changes an AI Use Case (#654): minimal. `useCase` set means an edit (PATCH; the System is fixed), otherwise a create (POST).
 * The Information Types offered are the ones the chosen System declares; one already linked stays selectable even if it no longer is.
 */
export function AiUseCaseForm({ useCase, choices, currentUserId, defaultSystemId }: { useCase?: AiUseCaseFormValues; choices: AiUseCaseChoices; currentUserId: string; defaultSystemId?: string }) {
  const router = useRouter();
  const [name, setName] = useState(useCase?.name ?? "");
  const [systemId, setSystemId] = useState(useCase?.systemId ?? defaultSystemId ?? "");
  const [ownerId, setOwnerId] = useState(useCase?.ownerId ?? currentUserId);
  const [intendedUse, setIntendedUse] = useState(useCase?.intendedUse ?? "");
  const [modelReference, setModelReference] = useState(useCase?.modelReference ?? "");
  const [categories, setCategories] = useState((useCase?.dataCategories ?? []).join("\n"));
  const [typeIds, setTypeIds] = useState<string[]>((useCase?.informationTypes ?? []).map((type) => type.id));
  const [humanOversight, setHumanOversight] = useState(useCase?.humanOversight ?? "");
  const [riskTier, setRiskTier] = useState<RiskTierValue>(useCase?.riskTier ?? "LIMITED");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const system = choices.systems.find((entry) => entry.id === systemId);
  const offered = [...(system?.informationTypes ?? [])];
  for (const type of useCase?.informationTypes ?? []) if (!offered.some((entry) => entry.id === type.id)) offered.push({ id: type.id, name: `${type.name} (no longer declared)` });

  const toggleType = (id: string) => setTypeIds(typeIds.includes(id) ? typeIds.filter((entry) => entry !== id) : [...typeIds, id]);
  const changeSystem = (next: string) => {
    setSystemId(next);
    setTypeIds([]);
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const fields = { name, ownerId, intendedUse, modelReference, dataCategories: parseCategories(categories), informationTypeIds: typeIds, humanOversight, riskTier };
      const response = await fetch(useCase ? `/api/ai-use-cases/${useCase.id}` : "/api/ai-use-cases", {
        method: useCase ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(useCase ? fields : { systemId, ...fields }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The AI Use Case could not be saved");
        return;
      }
      router.push(`/systems/ai-use-cases/${body.useCase.id}`);
      router.refresh();
    } catch {
      setError("The AI Use Case could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={useCase ? "Edit AI Use Case" : "New AI Use Case"} className="flex max-w-3xl flex-col gap-4 rounded-2xl border border-rg-line bg-rg-surface p-5">
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Name
        <input className={FIELD} value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        System
        <select className={FIELD} value={systemId} onChange={(event) => changeSystem(event.target.value)} disabled={useCase !== undefined} required>
          <option value="">Choose a System</option>
          {choices.systems.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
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
        Intended use
        <textarea className={FIELD} value={intendedUse} onChange={(event) => setIntendedUse(event.target.value)} maxLength={2000} rows={3} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Model reference
        <input className={FIELD} value={modelReference} onChange={(event) => setModelReference(event.target.value)} maxLength={300} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Data categories (one per line)
        <textarea className={FIELD} value={categories} onChange={(event) => setCategories(event.target.value)} rows={3} />
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold text-rg-ink">Information Types</legend>
        {offered.length === 0 ? (
          <span className="text-sm text-rg-muted">{system ? "This System declares no Information Types." : "Choose a System to see the Information Types it declares."}</span>
        ) : (
          offered.map((type) => (
            <label key={type.id} className="flex items-center gap-2 text-sm text-rg-ink">
              <input type="checkbox" checked={typeIds.includes(type.id)} onChange={() => toggleType(type.id)} />
              {type.name}
            </label>
          ))
        )}
      </fieldset>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Human oversight
        <textarea className={FIELD} value={humanOversight} onChange={(event) => setHumanOversight(event.target.value)} maxLength={2000} rows={3} required />
      </label>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        EU AI Act risk tier
        <select className={FIELD} value={riskTier} onChange={(event) => setRiskTier(event.target.value as RiskTierValue)}>
          {RISK_TIERS.map((tier) => (
            <option key={tier} value={tier}>
              {RISK_TIER_LABELS[tier]}
            </option>
          ))}
        </select>
      </label>
      {useCase && <p className="text-sm text-rg-muted">{REASSESSMENT_TEXT}</p>}
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : useCase ? "Save changes" : "Create"}
        </Button>
      </div>
    </form>
  );
}
