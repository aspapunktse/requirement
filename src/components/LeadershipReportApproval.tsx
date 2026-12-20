"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

/** Runs one request against a Leadership Report route, refreshes the page on success and shows the server's message on failure. */
function useReportAction() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(url: string, init: RequestInit, failure: string) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(url, init);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) setError(body.error ?? failure);
      else router.refresh();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  return { run, error, busy };
}

const errorLine = (error: string | null) =>
  error && (
    <span role="alert" className="text-sm text-rg-danger">
      {error}
    </span>
  );

/** Approves a draft (#643). Approving freezes the figures and commentary, so it asks first. */
export function ApproveButton({ reportId }: { reportId: string }) {
  const { run, error, busy } = useReportAction();
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <div className="mt-4">
        <Button type="button" onClick={() => setConfirming(true)}>
          Approve
        </Button>
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded border border-rg-line p-3 text-sm">
      <span>Approve this report? The figures and commentary are frozen and can&apos;t be changed afterwards.</span>
      <Button type="button" disabled={busy} onClick={() => run(`/api/leadership-reports/${reportId}/approve`, { method: "POST" }, "Could not approve the report")}>
        {busy ? "Approving…" : "Yes, approve"}
      </Button>
      <Button type="button" disabled={busy} onClick={() => setConfirming(false)}>
        Cancel
      </Button>
      {errorLine(error)}
    </div>
  );
}

export type ShareUser = { id: string; name: string; email: string };
export type ShareRow = { userId: string; name: string; email: string; sharedAt: string; sharedByName: string | null };

/** The shares of an approved report (#643): who it is shared with, with remove, and a form to share it with more Users. */
export function SharePanel({ reportId, shares, candidates }: { reportId: string; shares: ShareRow[]; candidates: ShareUser[] }) {
  const { run, error, busy } = useReportAction();
  const [chosen, setChosen] = useState<string[]>([]);
  const shared = new Set(shares.map((share) => share.userId));
  const options = candidates.filter((user) => !shared.has(user.id));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (chosen.length === 0) return;
    await run(`/api/leadership-reports/${reportId}/shares`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userIds: chosen }) }, "Could not share the report");
    setChosen([]);
  }

  return (
    <section className="mt-6 rounded border border-rg-line p-3" aria-label="Sharing">
      <h2 className="text-base">Shared with</h2>
      <p className="mb-2 text-xs text-rg-muted">A User it is shared with can read this approved report and nothing else: no editing, no sharing, and no access to the records behind it.</p>
      {shares.length === 0 ? (
        <p className="mb-2 text-sm text-rg-muted">Not shared with anyone yet.</p>
      ) : (
        <ul className="mb-3 flex flex-col gap-1 text-sm">
          {shares.map((share) => (
            <li key={share.userId} className="flex items-center gap-2">
              <span>
                {share.name} <span className="text-rg-muted">({share.email})</span>
              </span>
              <Button type="button" disabled={busy} onClick={() => run(`/api/leadership-reports/${reportId}/shares/${share.userId}`, { method: "DELETE" }, "Could not remove the share")} aria-label={`Remove ${share.name}`}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex flex-col gap-2 text-sm">
        <label htmlFor="share-users">Share with</label>
        <select id="share-users" multiple size={6} className="rounded border border-rg-control p-1" value={chosen} onChange={(event) => setChosen(Array.from(event.target.selectedOptions, (option) => option.value))}>
          {options.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name} ({user.email})
            </option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={busy || chosen.length === 0}>
            {busy ? "Sharing…" : "Share"}
          </Button>
          {errorLine(error)}
        </div>
      </form>
    </section>
  );
}
