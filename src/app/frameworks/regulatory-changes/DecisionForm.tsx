"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { DECISIONS, REASON_MAX, STATUS_LABELS, type DecisionValue } from "@/lib/regulatory-change-rules";

/** The applicability decision of one Regulatory Change (#630): made once, with a reason. */
export function DecisionForm({ changeId }: { changeId: string }) {
  const router = useRouter();
  const [decision, setDecision] = useState<DecisionValue | "">("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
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
    <form onSubmit={submit} aria-label="Decide applicability" className="flex max-w-3xl flex-col gap-3 rounded-2xl border border-rg-line bg-rg-surface p-5">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-semibold text-rg-ink">Does this change apply?</legend>
        {DECISIONS.map((value) => (
          <label key={value} className="flex items-center gap-2 text-sm text-rg-ink">
            <input type="radio" name="decision" value={value} checked={decision === value} onChange={() => setDecision(value)} required />
            {STATUS_LABELS[value]}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 font-semibold text-rg-ink">
        Reason
        <textarea
          className="rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={REASON_MAX}
          rows={3}
          required
        />
      </label>
      <p className="text-sm text-rg-muted">The decision can&apos;t be changed afterwards. Not applicable closes the change.</p>
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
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
