"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { DPIA_OUTCOMES, OUTCOME_LABELS, SCREENING_OUTCOMES, type DecisionStepValue } from "@/lib/processing-activity-rules";

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";

/**
 * Records the open step of a Processing Activity (#647): screening (DPIA required or not) or the DPIA decision (with the assessment
 * link). Minimal; the full decision panel follows the picked design (#648). A decision can't be undone, so the button says so.
 */
export function DecisionForm(props: { activityId: string; step: DecisionStepValue; cycle: number }) {
  // Keyed by cycle and step, so the fields start empty when the step changes (no reset in an effect).
  return <DecisionFormFields key={`${props.cycle}-${props.step}`} {...props} />;
}

function DecisionFormFields({ activityId, step, cycle }: { activityId: string; step: DecisionStepValue; cycle: number }) {
  const router = useRouter();
  const outcomes = step === "SCREENING" ? SCREENING_OUTCOMES : DPIA_OUTCOMES;
  const [outcome, setOutcome] = useState<string>(outcomes[0]);
  const [reason, setReason] = useState("");
  const [assessmentUrl, setAssessmentUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/processing-activities/${activityId}/decisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step, outcome, reason, cycle, ...(step === "DPIA" && { assessmentUrl }) }),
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
    <form onSubmit={submit} className="flex flex-col gap-3 text-sm">
      <h3 className="text-base font-semibold">Record the {step === "SCREENING" ? "screening" : "DPIA decision"}</h3>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-rg-ink">{step === "SCREENING" ? "Is a DPIA required?" : "Decision"}</span>
        <select className={FIELD} value={outcome} onChange={(event) => setOutcome(event.target.value)}>
          {outcomes.map((value) => (
            <option key={value} value={value}>
              {OUTCOME_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-rg-ink">Reason</span>
        <textarea className={FIELD} rows={3} required maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      {step === "DPIA" && (
        <label className="flex flex-col gap-1">
          <span className="font-semibold text-rg-ink">Link to the assessment document</span>
          <input className={FIELD} type="url" required maxLength={2000} placeholder="https://" value={assessmentUrl} onChange={(event) => setAssessmentUrl(event.target.value)} />
        </label>
      )}
      <p className="text-rg-muted">A decision can&apos;t be edited or deleted afterwards. A material change to the activity puts it back to screening.</p>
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
