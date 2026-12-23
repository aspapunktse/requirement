"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DECISIONS, REASON_MAX, STATUS_LABELS, type DecisionValue } from "@/lib/regulatory-change-rules";

/** The applicability decision of one Regulatory Change (#630): made once, with a reason. */
export function DecisionForm({ changeId }: { changeId: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    // Which of the two buttons was used.
    const decision = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") as DecisionValue | undefined;
    if (!decision) return;
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/regulatory-changes/${changeId}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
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
    <form onSubmit={submit} aria-label="Decide applicability" className="rc-form">
      <label>
        Reason (required)
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={REASON_MAX} rows={3} required />
      </label>
      <p className="rc-muted">The decision can&apos;t be changed afterwards. Not applicable closes the change; Applies keeps it open until the revised version is published.</p>
      {error && (
        <p role="alert" className="rc-err">
          {error}
        </p>
      )}
      <div className="rc-actions">
        {DECISIONS.map((value) => (
          <button key={value} type="submit" name="decision" value={value} disabled={saving} className={`hc-btn ${value === "APPLIES" ? "primary" : ""}`}>
            {STATUS_LABELS[value]}
          </button>
        ))}
        {saving && <span role="status" className="rc-muted">Saving…</span>}
      </div>
    </form>
  );
}
