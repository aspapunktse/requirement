"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { PlanVersionView } from "@/lib/business-service-recovery";

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";

/**
 * The recovery plan of a Business Service (#651), minimal: every version with its link and summary (the current one marked, older
 * approved ones superseded), a form for an editor to add a draft, and an Approve button for a Risk Owner or Admin who isn't the owner.
 */
export function RecoveryPlanSection({ serviceId, versions, canEdit }: { serviceId: string; versions: PlanVersionView[]; canEdit: boolean }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(url: string, init: RequestInit, onDone?: () => void) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The recovery plan could not be saved");
        return;
      }
      onDone?.();
      router.refresh();
    } catch {
      setError("The recovery plan could not be saved");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="plan" aria-label="Recovery plan" className="mb-6">
      <h2 className="mb-2 mt-6 text-lg">Recovery plan</h2>
      {versions.length === 0 ? (
        <p className="mb-2 text-sm text-rg-muted">No recovery plan yet.</p>
      ) : (
        <ul className="mb-3 flex flex-col gap-2 text-sm">
          {versions.map((version) => (
            <li key={version.id} className="rounded-[var(--rg-radius-md)] border border-rg-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <b>Version {version.number}</b>
                <span className="text-rg-muted">{version.status === "DRAFT" ? "Draft" : version.current ? "Current" : "Superseded"}</span>
                <a href={version.link} target="_blank" rel="noopener noreferrer">
                  Open the plan
                </a>
                {version.canApprove && (
                  <Button variant="secondary" disabled={busy} onClick={() => send(`/api/business-services/${serviceId}/plan-versions/${version.id}/approve`, { method: "POST" })}>
                    Approve version {version.number}
                  </Button>
                )}
              </div>
              <p className="mt-1">{version.summary}</p>
              <p className="text-xs text-rg-muted">
                Drafted {version.createdAt.slice(0, 10)}
                {version.createdByName ? ` by ${version.createdByName}` : ""}
                {version.approvedAt ? `; approved ${version.approvedAt.slice(0, 10)}${version.approvedByName ? ` by ${version.approvedByName}` : ""}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          aria-label="New recovery plan version"
          className="flex max-w-xl flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send(`/api/business-services/${serviceId}/plan-versions`, { method: "POST", body: JSON.stringify({ link, summary }) }, () => {
              setLink("");
              setSummary("");
            });
          }}
        >
          <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
            Plan link
            <input className={FIELD} type="url" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://" required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
            Plan summary
            <textarea className={FIELD} value={summary} onChange={(event) => setSummary(event.target.value)} rows={2} maxLength={2000} required />
          </label>
          <Button type="submit" variant="primary" disabled={busy}>
            Add as a draft version
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-rg-danger">
          {error}
        </p>
      )}
    </section>
  );
}
