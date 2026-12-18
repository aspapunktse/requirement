"use client";

import { useState } from "react";
import type { PolicyDraftView } from "@/lib/organization-policies";

/**
 * The policy's one draft version (#610): the version-specific link to the document system (required) and a summary of what
 * changed. Creates the draft when there is none, edits it otherwise; the draft stays editable until it is submitted (slice 2).
 */
export function DraftForm({ policyId, draft, onDone }: { policyId: string; draft: PolicyDraftView | null; onDone: () => void }) {
  const [documentUrl, setDocumentUrl] = useState(draft?.documentUrl ?? "");
  const [summary, setSummary] = useState(draft?.summary ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/organization/policies/${policyId}/draft`, {
        method: draft ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentUrl, summary }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "The draft could not be saved");
        return;
      }
      onDone();
    } catch {
      setError("The draft could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="pl-form" onSubmit={submit} aria-label="Draft version">
      <label>
        Link to this version of the document
        <input type="url" value={documentUrl} onChange={(event) => setDocumentUrl(event.target.value)} placeholder="https://" required />
      </label>
      <label>
        What changed
        <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={4} maxLength={2000} />
      </label>
      {error && (
        <p className="pl-err" role="alert">
          {error}
        </p>
      )}
      <div className="pl-actions">
        <button type="submit" className="hc-btn primary" disabled={saving}>
          {saving ? "Saving…" : draft ? "Save draft" : "Start a draft"}
        </button>
      </div>
    </form>
  );
}
