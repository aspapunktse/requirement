"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const WORDS = {
  withdraw: {
    path: "withdrawal",
    button: "Withdraw the request",
    label: (code: string) => `Withdraw the waiver request of ${code}`,
    hint: "The request ends and nobody decides it. You can file a new one.",
    failed: "Failed to withdraw the request",
  },
  revoke: {
    path: "revocation",
    button: "Revoke the approval",
    label: (code: string) => `Revoke the waiver approval of ${code}`,
    hint: "Authorization ends at once. It changes nothing else: no Assessment status or scoring moves.",
    failed: "Failed to revoke the approval",
  },
} as const;

/**
 * Withdraw a pending Waiver Approval request (the System's current owner) or revoke a current approval (a Risk Owner or an Admin who
 * isn't its owner), each with a required written reason (#605). Only rendered where the server says the reader may; the server
 * decides again, and a refusal (already decided, no longer current) is shown, with the page refreshed to what the server has after a 409.
 */
export function WaiverEndForm({ mode, approvalId, controlCode }: { mode: "withdraw" | "revoke"; approvalId: string; controlCode: string }) {
  const router = useRouter();
  const words = WORDS[mode];
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (reason.trim() === "") {
      setError("A written reason is required");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/waiver-approvals/${approvalId}/${words.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(typeof body.error === "string" ? body.error : words.failed);
        if (response.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch {
      setError(`${words.failed}: the request didn't reach the server. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label={words.label(controlCode)} onSubmit={(event) => event.preventDefault()} className="mb-6 flex max-w-2xl flex-col gap-3 text-sm">
      <label className="flex flex-col gap-1">
        Reason <span className="text-rg-muted">(required)</span>
        <textarea
          className="w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-rg-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void submit()}>
          {words.button}
        </Button>
      </div>
      <p className="text-rg-muted">{words.hint}</p>
    </form>
  );
}
