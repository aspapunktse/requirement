"use client";

import { useState } from "react";
import type { PolicyDraftView } from "@/lib/organization-policies";

/** Submits the draft for an Admin's approval (#611). Needs the link and the retained copy; once submitted the version is read-only. */
export function SubmitDraft({ policyId, draft, onDone }: { policyId: string; draft: PolicyDraftView; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organization/policies/${policyId}/versions/${draft.id}/submit`, { method: "POST" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(payload.error ?? "The draft could not be submitted");
        return;
      }
      onDone();
    } catch {
      setError("The draft could not be submitted");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pl-submit">
      <div className="pl-actions">
        <button type="button" className="hc-btn primary" disabled={busy || !draft.copy} onClick={submit}>
          {busy ? "Submitting…" : "Submit for approval"}
        </button>
      </div>
      <p className="muted">{draft.copy ? "An Admin other than you approves it. After you submit, the version can't be edited." : "Attach the retained copy first."}</p>
      {error && (
        <p className="pl-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
