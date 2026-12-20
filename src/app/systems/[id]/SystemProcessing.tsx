"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { ActivityChoices, ProcessingActivityView, SystemActivityItem } from "@/lib/processing-activities";
import { OUTCOME_LABELS, STATE_LABELS, STATE_TONES, STEP_LABELS } from "@/lib/processing-activity-rules";
import { ActivityPanel } from "@/app/systems/processing-activities/ActivityPanel";
import { ProcessingActivityForm } from "@/app/systems/processing-activities/ProcessingActivityForm";

export const systemActivityHref = (systemId: string, activityId: string) => `/systems/${systemId}/processing?selected=${encodeURIComponent(activityId)}`;

/** The latest decision of the current cycle as one line: "DPIA decision: Approved, 12 Dec 2026", or that nothing is decided yet. */
export function latestDecisionText(latest: SystemActivityItem["latestDecision"]): string {
  return latest ? `${STEP_LABELS[latest.step]}: ${OUTCOME_LABELS[latest.outcome]}, ${formatDay(latest.decidedAt)}` : "Nothing decided yet";
}

/**
 * A System's personal data (#648, design proposal C), for the System Owner and the activity owner: the activities that run on this
 * System with where each stands and its latest decision, the selected one open beside them, and a form that declares a new activity
 * with this System already linked.
 */
export function SystemProcessing({
  system,
  activities,
  selected,
  choices,
  currentUserId,
}: {
  system: { id: string; name: string; ownerName: string };
  activities: SystemActivityItem[];
  selected: ProcessingActivityView | null;
  choices: ActivityChoices;
  currentUserId: string;
}) {
  const [declaring, setDeclaring] = useState(false);
  const open = activities.filter((activity) => activity.state === "NEEDS_SCREENING" || activity.state === "DPIA_IN_PROGRESS").length;

  return (
    <div className="hc pa" data-page-id="SYSTEM_PROCESSING">
      <section className="hc-hero" aria-labelledby="pa-sys-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Systems · Privacy</span>
          </div>
          <h1 id="pa-sys-title">Personal data on {system.name}</h1>
          <p className="hc-lede">
            The Processing Activities that run on this System and where each stands. A System Owner or an activity owner declares an activity here; the
            Privacy Review Group screens it and records the DPIA decision. System Documentation shows the decision as a reference.
          </p>
          <div className="hc-chips">
            <span className="chip plain">Owner {system.ownerName}</span>
            <Link className="hc-btn" href={`/systems/${system.id}`}>
              Back to the System
            </Link>
          </div>
        </div>
      </section>

      <div className="pa-main">
        <div className="pa-stack">
          <section className="hc-card" aria-labelledby="pa-sys-h">
            <div className="hc-card-h">
              <h2 id="pa-sys-h">Activities on this System</h2>
              <p>{activities.length === 0 ? "None yet" : `${activities.length} in all, ${open} open`}</p>
            </div>
            <div className="hc-card-b">
              {activities.length === 0 ? (
                <p className="hc-empty">No Processing Activity you can read is linked to this System.</p>
              ) : (
                <ul className="pa-rows">
                  {activities.map((activity) => (
                    <li key={activity.id}>
                      <Link className="pa-row" href={systemActivityHref(system.id, activity.id)} scroll={false} aria-current={activity.id === selected?.id ? "true" : undefined}>
                        <span>
                          <b>{activity.name}</b>
                          <small>
                            {activity.ownerName} · {latestDecisionText(activity.latestDecision)}
                          </small>
                        </span>
                        <span className="pa-side">
                          <StatusChip tone={STATE_TONES[activity.state]}>{STATE_LABELS[activity.state]}</StatusChip>
                          {activity.canDecide && <span className="pa-left">Waiting on you</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="hc-card" aria-labelledby="pa-declare-h">
            <div className="hc-card-h">
              <h2 id="pa-declare-h">Declare an activity on this System</h2>
              <p>Any User</p>
            </div>
            <div className="hc-card-b">
              {declaring ? (
                <ProcessingActivityForm choices={choices} currentUserId={currentUserId} defaultSystemIds={[system.id]} />
              ) : (
                <button type="button" className="hc-btn primary" onClick={() => setDeclaring(true)}>
                  Declare an activity
                </button>
              )}
            </div>
          </section>
        </div>

        <section className="hc-card pa-detail" aria-labelledby="pa-sys-detail-h">
          <div className="hc-card-h">
            <h2 id="pa-sys-detail-h">Activity</h2>
            <p>{selected ? selected.name : ""}</p>
          </div>
          <div className="hc-card-b">
            {selected ? (
              <ActivityPanel key={`${selected.id}:${selected.updatedAt}:${selected.decisions.length}`} activity={selected} />
            ) : (
              <p className="hc-empty">Open an activity to see its record and decisions.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
