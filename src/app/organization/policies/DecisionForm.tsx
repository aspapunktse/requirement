"use client";

import { useState } from "react";
import { POLICY_REASON_MAX } from "@/lib/organization-policy-rules";

/**
 * An Admin's decision on a submitted version (#611): approve it, marking it a major or a minor revision (a major one asks the
 * readers to acknowledge afresh) and optionally setting a later publication day, or send it back to draft with a reason.
 */
export function DecisionForm({ policyId, versionId, onDone }: { policyId: string; versionId: string; onDone: () => void }) {
  const [decision, setDecision] = useState<"APPROVE" | "SEND_BACK">("APPROVE");
  const [revision, setRevision] = useState<"MAJOR" | "MINOR">("MAJOR");
  const [publishedOn, setPublishedOn] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body = decision === "APPROVE" ? { decision, revision, ...(publishedOn ? { publishedOn } : {}) } : { decision, reason };
      const response = await fetch(`/api/organization/policies/${policyId}/versions/${versionId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "The decision could not be saved");
        return;
      }
      onDone();
    } catch {
      setError("The decision could not be saved");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pl-form" onSubmit={submit} aria-label="Decide on this version">
      <fieldset>
        <legend>Decision</legend>
        <label className="pl-check">
          <input type="radio" name="decision" checked={decision === "APPROVE"} onChange={() => setDecision("APPROVE")} /> Approve
        </label>
        <label className="pl-check">
          <input type="radio" name="decision" checked={decision === "SEND_BACK"} onChange={() => setDecision("SEND_BACK")} /> Send back to draft
        </label>
      </fieldset>
      {decision === "APPROVE" ? (
        <>
          <label>
            Revision
            <select value={revision} onChange={(event) => setRevision(event.target.value as "MAJOR" | "MINOR")}>
              <option value="MAJOR">Major: readers acknowledge it again</option>
              <option value="MINOR">Minor: earlier acknowledgements stand</option>
            </select>
          </label>
          <label>
            Publish on (leave empty to publish today)
            <input type="date" value={publishedOn} onChange={(event) => setPublishedOn(event.target.value)} />
          </label>
        </>
      ) : (
        <label>
          Reason
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={POLICY_REASON_MAX} required />
        </label>
      )}
      {error && (
        <p className="pl-err" role="alert">
          {error}
        </p>
      )}
      <div className="pl-actions">
        <button type="submit" className="hc-btn primary" disabled={busy}>
          {busy ? "Saving…" : decision === "APPROVE" ? "Approve" : "Send back"}
        </button>
      </div>
    </form>
  );
}
