"use client";

import { useState } from "react";
import type { MyAcknowledgement, OwnerAcknowledgements } from "@/lib/organization-policy-acknowledgements";

/**
 * The reader's acknowledgement of the current version (#612). The button appears after the link and the retained copy, so the User
 * has the exact version in front of them; it posts for that version's id, so a version that was replaced meanwhile is refused (409).
 */
export function Acknowledge({ policyId, mine, onDone }: { policyId: string; mine: MyAcknowledgement; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function acknowledge() {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organization/policies/${policyId}/versions/${mine.versionId}/acknowledge`, { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "The acknowledgement could not be saved");
        return;
      }
      onDone();
    } catch {
      setError("The acknowledgement could not be saved");
    } finally {
      setBusy(false);
    }
  }

  if (!mine.open) {
    return (
      <p className="muted" role="status">
        You acknowledged version {mine.covered?.label} on {mine.covered?.acknowledgedAt.slice(0, 10)}
        {mine.covered && mine.covered.label !== mine.label ? `, which still applies to version ${mine.label} (a minor revision)` : ""}.
      </p>
    );
  }
  return (
    <div className="pl-ack">
      <p>Read version {mine.label} through the link or the retained copy above, then acknowledge it.</p>
      <button type="button" className="hc-btn" onClick={acknowledge} disabled={busy}>
        {busy ? "Saving…" : "Acknowledge"}
      </button>
      {error && (
        <p className="pl-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Who has acknowledged the current version and who has not: shown to the owner, Compliance Managers and Admins only (#612). */
export function OwnerAcknowledgementList({ owner }: { owner: OwnerAcknowledgements }) {
  return (
    <div className="pl-body">
      <p className="muted">
        {owner.acknowledged.length} of {owner.acknowledged.length + owner.outstanding.length} active readers are covered for version {owner.label}.
      </p>
      <h3>Not acknowledged ({owner.outstanding.length})</h3>
      {owner.outstanding.length === 0 ? (
        <p className="muted">Every active reader has acknowledged it.</p>
      ) : (
        <ul className="pl-list">
          {owner.outstanding.map((reader) => (
            <li key={reader.userId}>{reader.name}</li>
          ))}
        </ul>
      )}
      <h3>Acknowledged ({owner.acknowledged.length})</h3>
      {owner.acknowledged.length === 0 ? (
        <p className="muted">Nobody has acknowledged it yet.</p>
      ) : (
        <ul className="pl-list">
          {owner.acknowledged.map((reader) => (
            <li key={reader.userId}>
              {reader.name} <span className="muted">· version {reader.versionLabel} · {reader.acknowledgedAt.slice(0, 10)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
