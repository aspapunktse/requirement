"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  allowedOutcomes,
  DECISION_OUTCOMES,
  DECISION_OUTCOME_LABELS,
  DECISION_REASON_MAX,
  PROHIBITED_REJECT_ONLY_TEXT,
  type DecisionOutcomeValue,
  type RiskTierValue,
} from "@/lib/ai-use-case-rules";

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";

/** Records the AI Review Group's decision (#655). Minimal; the full panel follows the picked design (#656). A decision can't be undone. */
export function DecisionForm(props: { useCaseId: string; cycle: number; riskTier: RiskTierValue }) {
  // Keyed by cycle, so the fields start empty when the use case is back for review (no reset in an effect).
  return <DecisionFormFields key={props.cycle} {...props} />;
}

function DecisionFormFields({ useCaseId, cycle, riskTier }: { useCaseId: string; cycle: number; riskTier: RiskTierValue }) {
  const router = useRouter();
  const allowed = allowedOutcomes(riskTier);
  // No preselected outcome: approving has to be a choice.
  const [outcome, setOutcome] = useState<DecisionOutcomeValue | "">("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/ai-use-cases/${useCaseId}/decisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, reason, cycle }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The decision could not be saved");
        return;
      }
      router.refresh();
    } catch {
      setError("The decision could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Record the review decision" className="flex flex-col gap-3 rounded-2xl border border-rg-line bg-rg-surface p-5 text-sm">
      <h2 className="text-lg">Record the review decision</h2>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-rg-ink">Decision</span>
        <select className={FIELD} required value={outcome} onChange={(event) => setOutcome(event.target.value as DecisionOutcomeValue | "")}>
          <option value="">Choose a decision</option>
          {DECISION_OUTCOMES.map((value) => (
            <option key={value} value={value} disabled={!allowed.includes(value)}>
              {DECISION_OUTCOME_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
      {!allowed.includes("APPROVED") && <p className="text-rg-muted">{PROHIBITED_REJECT_ONLY_TEXT}.</p>}
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-rg-ink">Reason</span>
        <textarea className={FIELD} rows={3} required maxLength={DECISION_REASON_MAX} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <p className="text-rg-muted">A decision can&apos;t be edited or deleted afterwards. Everyone who can see the use case sees it and the reason.</p>
      {error && (
        <p role="alert" className="text-rg-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : "Record decision"}
        </Button>
      </div>
    </form>
  );
}
