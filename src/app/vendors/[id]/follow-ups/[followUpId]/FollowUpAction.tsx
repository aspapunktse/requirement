"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import type { FollowUpPageView } from "@/lib/vendor-review-decisions";

/** A follow-up action: what to do, for which Vendor, by when, and a button for whoever may mark it done. The server decides who may. */
export function FollowUpAction({ view }: { view: FollowUpPageView }) {
  const router = useRouter();
  const { followUp } = view;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function markDone() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/vendors/${view.vendorId}/follow-ups/${followUp.id}/done`, { method: "POST" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(typeof body.error === "string" ? body.error : "Failed to mark the follow-up done");
        return;
      }
      router.refresh();
    } catch {
      setError("Failed to mark the follow-up done");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hc-card" aria-labelledby="fu-h">
      <div className="hc-card-h">
        <h1 id="fu-h">{followUp.title}</h1>
        <span className="vd-tag">{followUp.done ? "Done" : followUp.overdue ? "Overdue" : "Open"}</span>
      </div>
      <div className="vd-body">
        {error && (
          <p role="alert" className="vd-err">
            {error}
          </p>
        )}
        <dl className="sc-about">
          <div>
            <dt>Vendor</dt>
            <dd>{view.vendorName}</dd>
          </div>
          <div>
            <dt>Owner</dt>
            <dd>{followUp.owner.name}</dd>
          </div>
          <div>
            <dt>Due date</dt>
            <dd>{formatDay(followUp.dueDate)}</dd>
          </div>
          {followUp.done && (
            <div>
              <dt>Done</dt>
              <dd>
                {formatDay(followUp.done.at)} by {followUp.done.by}
              </dd>
            </div>
          )}
          {followUp.risk && (
            <div>
              <dt>Risk</dt>
              <dd>
                <Link href={followUp.risk.href}>{followUp.risk.title}</Link>
              </dd>
            </div>
          )}
        </dl>
        {followUp.canMarkDone && (
          <div className="vd-btns">
            <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void markDone()}>
              Mark done
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
