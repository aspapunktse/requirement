"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

/**
 * A Risk Owner's or Admin's decision on a pending Waiver Approval (#603): Approve or Reject, each with a required written reason.
 * Only rendered where the server says the reader may decide; the server decides again, the first valid decision wins, and a refusal
 * (already decided, no reason) is shown, with the page refreshed to what the server has after a 409.
 */
export function WaiverDecisionForm({ approvalId, controlCode, maxExpiry }: { approvalId: string; controlCode: string; maxExpiry: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  // Optional (#604): an earlier last valid day than `maxExpiry`, with the reason for shortening. Empty means the full term.
  const [expiresOn, setExpiresOn] = useState("");
  const [termReason, setTermReason] = useState("");
  const shortened = expiresOn !== "" && expiresOn < maxExpiry;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision: "APPROVE" | "REJECT") {
    if (reason.trim() === "") {
      setError("A written reason is required");
      return;
    }
    if (decision === "APPROVE" && shortened && termReason.trim() === "") {
      setError("A reason is required for shortening the term");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/waiver-approvals/${approvalId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason, ...(decision === "APPROVE" && expiresOn !== "" && { expiresOn, termReason: shortened ? termReason : null }) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(typeof body.error === "string" ? body.error : "Failed to save the decision");
        if (response.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError("Failed to save the decision: the request didn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label={`Decide the waiver of ${controlCode}`} onSubmit={(event) => event.preventDefault()} className="mb-6 flex max-w-2xl flex-col gap-3 text-sm">
      <label className="flex flex-col gap-1">
        Reason <span className="text-rg-muted">(required, for approving or rejecting)</span>
        <textarea
          className="w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        Shorten the term <span className="text-rg-muted">(optional: the last valid UTC day, up to {maxExpiry}; blank runs through {maxExpiry})</span>
        <input
          type="date"
          className="w-full max-w-xs rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm"
          value={expiresOn}
          max={maxExpiry}
          onChange={(event) => setExpiresOn(event.target.value)}
        />
      </label>
      {shortened && (
        <label className="flex flex-col gap-1">
          Reason for shortening <span className="text-rg-muted">(required)</span>
          <textarea
            className="w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm"
            rows={2}
            value={termReason}
            onChange={(event) => setTermReason(event.target.value)}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-rg-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="primary" disabled={busy} onClick={() => void decide("APPROVE")}>
          Approve
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void decide("REJECT")}>
          Reject
        </Button>
      </div>
      <p className="text-rg-muted">An approval takes effect now and runs through the date above, at most 90 days. It changes nothing else: no Assessment status or scoring moves.</p>
    </form>
  );
}
