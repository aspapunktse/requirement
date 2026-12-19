"use client";

import { useState } from "react";
import type { PolicyReviewView } from "@/lib/organization-policies";
import { formatDay } from "@/lib/format";

const day = (iso: string) => formatDay(`${iso}T00:00:00.000Z`);

/**
 * The owner's review of the current version (#613): when it is due, the two outcomes ("Reviewed: no change" moves the next date,
 * "Reviewed: start a new draft" opens a draft from the current version) and the reviews so far. Only the owner (or, for a deactivated
 * owner, a Compliance Manager or an Admin) sees the buttons, and only once the review has opened.
 */
export function ReviewPanel({ policyId, review, onDone }: { policyId: string; review: PolicyReviewView; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function complete(outcome: "NO_CHANGE" | "REVISE") {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organization/policies/${policyId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, note: note.trim() || null }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(payload.error ?? "The review could not be saved");
        return;
      }
      setNote("");
      onDone();
    } catch {
      setError("The review could not be saved");
    } finally {
      setBusy(false);
    }
  }

  const status =
    review.state === "NONE"
      ? "There is no current version to review yet."
      : review.state === "IN_REVISION"
        ? "The owner reviewed the current version and a new version is on its way. The next review date is set when it is approved."
        : review.state === "OVERDUE"
          ? `The review was due ${review.nextOn ? day(review.nextOn) : ""}. It stays open until the owner completes it.`
          : review.state === "DUE"
            ? `The review is due ${review.nextOn ? day(review.nextOn) : ""}.`
            : `The next review is ${review.nextOn ? day(review.nextOn) : ""}${review.opensOn ? ` and opens ${day(review.opensOn)}` : ""}.`;

  return (
    <div className="pl-review">
      <p className={`pl-note${review.state === "OVERDUE" ? " bad" : review.state === "DUE" ? " warn" : ""}`} role="status">
        {status}
      </p>
      {review.canComplete && (
        <div className="pl-form">
          <label>
            Note (optional)
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={2000} />
          </label>
          <div className="pl-actions">
            <button type="button" className="hc-btn primary" disabled={busy} onClick={() => complete("NO_CHANGE")}>
              Reviewed: no change
            </button>
            {review.canRevise && (
              <button type="button" className="hc-btn" disabled={busy} onClick={() => complete("REVISE")}>
                Reviewed: start a new draft
              </button>
            )}
          </div>
          {error && (
            <p className="pl-err" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      {review.entries.length > 0 && (
        <ul className="pl-list" aria-label="Completed reviews">
          {review.entries.map((entry) => (
            <li key={entry.id}>
              <b>{formatDay(entry.completedAt)}</b> · {entry.completedByName} · version {entry.versionLabel} · {entry.outcome === "NO_CHANGE" ? "no change" : "a new draft was started"}
              {entry.note && <span className="muted"> · {entry.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
