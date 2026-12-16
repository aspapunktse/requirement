"use client";

import { useEffect, useState } from "react";
import { RENEWAL_STATE_LABEL, type RenewalRequestState } from "@/lib/evidence-renewal-rules";
import { FRESHNESS_LABEL, type InheritedFreshness } from "@/lib/inherited-freshness";

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The Evidence freshness of a fully inherited Control (#579), on the System page's Controls tab. Renewal is requested from the
 * Organization or the Provider, so here the System only sees how fresh that Evidence is: its state, the earliest expiry and the
 * source's own renewal request. A Provider the viewer can't open shows who the Control is inherited from and nothing else.
 */
export function InheritedEvidenceFreshness({ systemId, controlId, controlCode }: { systemId: string; controlId: string; controlCode: string }) {
  const [summary, setSummary] = useState<InheritedFreshness | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/systems/${systemId}/inherited-freshness`)
      .then(async (response) => {
        if (!response.ok) throw new Error("failed");
        const body = (await response.json()) as { controls: InheritedFreshness[] };
        if (!cancelled) setSummary(body.controls.find((entry) => entry.controlId === controlId) ?? null);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [systemId, controlId]);

  if (failed) return <p className="sc-faint">The inherited Evidence freshness couldn&apos;t be loaded.</p>;
  if (summary === undefined) return <p className="sc-faint">Loading the inherited Evidence freshness…</p>;
  if (summary === null) return null;
  const from = summary.source.kind === "ORGANIZATION" ? "the Organization" : `Provider ${summary.source.name}`;
  return (
    <section className="sc-section" aria-label={`Inherited Evidence freshness of ${controlCode}`}>
      <h4>Inherited Evidence</h4>
      <p className="sc-faint">Covered by {from}, which keeps and renews the Evidence. Renewal is requested there, not on this System.</p>
      {!summary.readable || summary.freshness === null ? (
        <p className="sc-faint">You can&apos;t open this Provider, so its Evidence is not shown here.</p>
      ) : (
        <dl className="sc-dl">
          <div>
            <dt>Freshness</dt>
            <dd>
              {FRESHNESS_LABEL[summary.freshness]}
              {summary.evidenceCount ? ` (${summary.evidenceCount} ${summary.evidenceCount === 1 ? "item" : "items"})` : ""}
            </dd>
          </div>
          {summary.earliestExpiry && (
            <div>
              <dt>Earliest expiry</dt>
              <dd>{day(summary.earliestExpiry)}</dd>
            </div>
          )}
          {summary.renewal && (
            <div>
              <dt>Renewal request</dt>
              <dd>
                {RENEWAL_STATE_LABEL[summary.renewal.state as RenewalRequestState] ?? summary.renewal.state}, due {day(summary.renewal.dueDate)}
                {summary.renewal.overdue ? " (overdue)" : ""}
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
