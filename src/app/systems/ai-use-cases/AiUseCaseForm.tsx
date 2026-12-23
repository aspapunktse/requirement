"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MAX_DATA_CATEGORIES, PROHIBITED_REJECT_ONLY_TEXT, REASSESSMENT_TEXT, RISK_TIERS, RISK_TIER_LABELS, type ReviewStatusValue, type RiskTierValue } from "@/lib/ai-use-case-rules";
import { editImpact } from "@/lib/ai-use-case-register-rules";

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
  reviewStatus: ReviewStatusValue;
};

/** What saving an edit would do to the review, in words. */
function impactText(status: ReviewStatusValue, material: string[], logged: string[]) {
  const list = material.join(", ");
  if (material.length > 0) {
    return status === "PENDING_REVIEW"
      ? `Still pending review. The AI Review Group decides on the changed ${list}.`
      : `Saving puts this use case back to pending review. Changed: ${list}.`;
  }
  if (logged.length > 0) return `Only logged, no new review. Changed: ${logged.join(", ")}.`;
  return REASSESSMENT_TEXT;
}

/**
 * Adds or changes an AI Use Case (#654, in the picked style #656). `useCase` set means an edit (PATCH; the System is fixed),
 * otherwise a create (POST). The Information Types offered are the ones the chosen System declares; one already linked stays
 * selectable even if it no longer is. Data categories are edited one label at a time, so a label with a comma stays one label.
 * With `onSaved` (the detail panel) a saved edit stays where it is; otherwise the use case's page is opened.
 */
export function AiUseCaseForm({
  useCase,
  choices,
  currentUserId,
  defaultSystemId,
  onSaved,
}: {
  useCase?: AiUseCaseFormValues;
  choices: AiUseCaseChoices;
  currentUserId: string;
  defaultSystemId?: string;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(useCase?.name ?? "");
  const [systemId, setSystemId] = useState(useCase?.systemId ?? defaultSystemId ?? "");
  const [ownerId, setOwnerId] = useState(useCase?.ownerId ?? currentUserId);
  const [intendedUse, setIntendedUse] = useState(useCase?.intendedUse ?? "");
  const [modelReference, setModelReference] = useState(useCase?.modelReference ?? "");
  const nextKey = useRef(useCase?.dataCategories.length ?? 0);
  const [categories, setCategories] = useState(() => (useCase?.dataCategories ?? []).map((label, key) => ({ key, label })));
  const [draft, setDraft] = useState("");
  const [typeIds, setTypeIds] = useState<string[]>((useCase?.informationTypes ?? []).map((type) => type.id));
  const [humanOversight, setHumanOversight] = useState(useCase?.humanOversight ?? "");
  const [riskTier, setRiskTier] = useState<RiskTierValue>(useCase?.riskTier ?? "LIMITED");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const system = choices.systems.find((entry) => entry.id === systemId);
  const offered = [...(system?.informationTypes ?? [])];
  for (const type of useCase?.informationTypes ?? []) if (!offered.some((entry) => entry.id === type.id)) offered.push({ id: type.id, name: `${type.name} (no longer declared)` });

  // A label typed but not yet added is still sent, so it isn't lost.
  const dataCategories = [...categories.map((entry) => entry.label), draft.trim()].filter((label) => label.trim() !== "");
  const impact = useCase
    ? editImpact(
        { ...useCase, informationTypeIds: useCase.informationTypes.map((type) => type.id) },
        { name, ownerId, intendedUse, modelReference, dataCategories, informationTypeIds: typeIds, humanOversight, riskTier },
      )
    : null;
  const addCategory = () => {
    if (!draft.trim()) return;
    setCategories([...categories, { key: nextKey.current++, label: draft.trim() }]);
    setDraft("");
  };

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
      const fields = { name, ownerId, intendedUse, modelReference, dataCategories, informationTypeIds: typeIds, humanOversight, riskTier };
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
      if (onSaved) onSaved();
      else router.push(`/systems/ai-use-cases/${body.useCase.id}`);
      router.refresh();
    } catch {
      setError("The AI Use Case could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={useCase ? "Edit AI Use Case" : "New AI Use Case"} className="ai-form">
      <label>
        Name
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
      </label>
      <div className="two">
        <label>
          System
          <select value={systemId} onChange={(event) => changeSystem(event.target.value)} disabled={useCase !== undefined} required>
            <option value="">Choose a System</option>
            {choices.systems.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Owner
          <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} required>
            {choices.users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Intended use
        <textarea value={intendedUse} onChange={(event) => setIntendedUse(event.target.value)} maxLength={2000} required />
      </label>
      <label>
        Model reference
        <input value={modelReference} onChange={(event) => setModelReference(event.target.value)} maxLength={300} required />
      </label>
      <fieldset>
        <legend>Information Types</legend>
        {offered.length === 0 ? (
          <span className="ai-muted">{system ? "This System declares no Information Types." : "Choose a System to see the Information Types it declares."}</span>
        ) : (
          offered.map((type) => (
            <label key={type.id} className="check">
              <input type="checkbox" checked={typeIds.includes(type.id)} onChange={() => toggleType(type.id)} />
              {type.name}
            </label>
          ))
        )}
      </fieldset>
      <fieldset>
        <legend>Data categories</legend>
        {categories.map((entry, index) => (
          <div key={entry.key} className="row">
            <input
              aria-label={`Data category ${index + 1}`}
              value={entry.label}
              maxLength={100}
              onChange={(event) => setCategories(categories.map((other) => (other.key === entry.key ? { ...other, label: event.target.value } : other)))}
            />
            <button type="button" className="hc-btn" aria-label={`Remove data category ${entry.label}`} onClick={() => setCategories(categories.filter((other) => other.key !== entry.key))}>
              Remove
            </button>
          </div>
        ))}
        {categories.length < MAX_DATA_CATEGORIES && (
          <div className="row">
            <input
              aria-label="Add a data category"
              placeholder="Add a data category"
              value={draft}
              maxLength={100}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                addCategory();
              }}
            />
            <button type="button" className="hc-btn" onClick={addCategory}>
              Add
            </button>
          </div>
        )}
      </fieldset>
      <label>
        Human oversight
        <textarea value={humanOversight} onChange={(event) => setHumanOversight(event.target.value)} maxLength={2000} required />
      </label>
      <label>
        EU AI Act risk tier
        <select value={riskTier} onChange={(event) => setRiskTier(event.target.value as RiskTierValue)}>
          {RISK_TIERS.map((tier) => (
            <option key={tier} value={tier}>
              {RISK_TIER_LABELS[tier]}
            </option>
          ))}
        </select>
      </label>
      {riskTier === "PROHIBITED" && <p className="ai-note">{PROHIBITED_REJECT_ONLY_TEXT}.</p>}
      {impact ? (
        <p className={`ai-note ${impact.material.length > 0 && useCase?.reviewStatus !== "PENDING_REVIEW" ? "warn" : ""}`} role="status">
          {impactText(useCase!.reviewStatus, impact.material, impact.logged)}
        </p>
      ) : (
        <p className="ai-note">Registering sends the use case to the AI Review Group for a decision. The System&apos;s ATO is not affected.</p>
      )}
      {error && (
        <p role="alert" className="ai-err">
          {error}
        </p>
      )}
      <div className="ai-actions">
        <button type="submit" className="hc-btn primary" disabled={saving}>
          {saving ? "Saving…" : useCase ? "Save changes" : "Register and send for review"}
        </button>
      </div>
    </form>
  );
}
