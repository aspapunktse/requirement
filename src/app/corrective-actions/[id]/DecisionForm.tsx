"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

/**
 * An Internal Auditor's decision on a submitted revision (#588, proposal A): Verify, or Return with a required reason (a reason on
 * Verify is optional). Only rendered for an Internal Auditor who didn't submit the revision; the server decides, the first valid
 * decision wins, and a refusal (already decided, no reason) is shown.
 */
export function DecisionForm({ actionId, revisionId, revisionNumber, assigneeName }: { actionId: string; revisionId: string; revisionNumber: number; assigneeName: string | null }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision: "VERIFIED" | "RETURNED") {
    if (decision === "RETURNED" && reason.trim() === "") {
      setError("A reason is required to return a revision");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/corrective-actions/${actionId}/revisions/${revisionId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(typeof body.error === "string" ? body.error : "Failed to save the decision");
        // Someone else may have decided it first: show what the server has now.
        if (response.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("Failed to save the decision");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label="Decide revision" onSubmit={(event) => event.preventDefault()} className="mb-6 flex max-w-2xl flex-col gap-3 text-sm">
      <label className="flex flex-col gap-1">
        Reason <span className="text-rg-muted">(required to return, optional to verify)</span>
        <textarea
          className="w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm"
          rows={3}
          value={reason}
          placeholder="Why it is verified, or what is still missing"
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-rg-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" disabled={busy} onClick={() => void decide("VERIFIED")}>
          Verify revision {revisionNumber}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void decide("RETURNED")}>
          {assigneeName ? `Return to ${assigneeName}` : "Return"}
        </Button>
      </div>
      <p className="text-rg-muted">Verifying closes the action and changes nothing else: no Evidence is added and no status moves.</p>
    </form>
  );
}
