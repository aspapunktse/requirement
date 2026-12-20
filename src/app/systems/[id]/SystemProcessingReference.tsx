"use client";

import Link from "next/link";
import { useCallback } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import type { SystemActivityItem } from "@/lib/processing-activities";
import { STATE_LABELS, STATE_TONES } from "@/lib/processing-activity-rules";
import { latestDecisionText } from "./SystemProcessing";
import { useRemote } from "./use-remote";

/**
 * The "Processing activities" part of System Documentation (#648): each Processing Activity linked to this System that the reader may
 * read, with where it stands and the latest decision of the current cycle, linking to the activity. One the reader may not read is
 * neither listed nor counted. The decision is a reference; it changes no review gate, ATO or Control Assessment.
 */
export function SystemProcessingReference({ systemId }: { systemId: string }) {
  const read = useCallback(async (): Promise<SystemActivityItem[]> => {
    const response = await fetch(`/api/systems/${systemId}/processing-activities`);
    if (!response.ok) throw new Error("Failed to load the processing activities");
    const body = await response.json();
    return body.activities ?? [];
  }, [systemId]);
  const { data, failed, reload } = useRemote(read);

  return (
    <section className="hc-card" aria-labelledby="sc-processing-h">
      <div className="hc-card-h">
        <h2 id="sc-processing-h">Processing activities</h2>
        <Link className="hc-btn" href={`/systems/${systemId}/processing`}>
          Personal data on this System
        </Link>
      </div>
      <div className="hc-card-b">
        {failed && (
          <p role="alert" className="sc-err">
            Couldn&apos;t load the processing activities.{" "}
            <button type="button" className="sc-link" onClick={reload}>
              Try again
            </button>
          </p>
        )}
        {data === null ? (
          !failed && (
            <p role="status" className="hc-empty">
              Loading processing activities…
            </p>
          )
        ) : data.length === 0 ? (
          <p className="hc-empty">No Processing Activity you can read is linked to this System.</p>
        ) : (
          <ul className="sc-formblock" aria-label="Processing activities">
            {data.map((activity) => (
              <li key={activity.id} className="sc-btnrow">
                <Link className="sc-link" href={`/systems/processing-activities/${activity.id}`}>
                  {activity.name}
                </Link>
                <StatusChip tone={STATE_TONES[activity.state]}>{STATE_LABELS[activity.state]}</StatusChip>
                <span className="muted">{latestDecisionText(activity.latestDecision)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
