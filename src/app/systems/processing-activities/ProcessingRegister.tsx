"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import type { ProcessingActivityListItem, ProcessingActivityView } from "@/lib/processing-activities";
import { NO_PRIVACY_GROUP_TEXT, STATE_LABELS, STATE_TONES, type ProcessingStateValue } from "@/lib/processing-activity-rules";
import { ACTIVITY_LANES, activityHref } from "./activity-lanes";
import { ActivityPanel } from "./ActivityPanel";
import { ExportPanel } from "./ExportPanel";

/**
 * The processing register (#648, design proposal A) in the Home look: stat cards that filter the four lanes (click to filter, click
 * again to clear), the lanes of rows, and the selected activity beside them (`?selected=`, read by the page in the same snapshot).
 * The Export tab downloads the register as CSV. Pages stay under Systems, with no main-navigation item.
 */
export function ProcessingRegister({
  activities,
  selected,
  selectedId,
  groupName,
  isMember,
  handed,
}: {
  activities: ProcessingActivityListItem[];
  selected: ProcessingActivityView | null;
  selectedId: string | null;
  /** The Privacy Review Group's name; null while none is chosen. */
  groupName: string | null;
  isMember: boolean;
  /** A save just handed an activity over, so it left this reader's list. */
  handed: boolean;
}) {
  const [tab, setTab] = useState<"register" | "export">("register");
  const [filter, setFilter] = useState<ProcessingStateValue | null>(null);

  const counts = useMemo(() => {
    const count: Record<ProcessingStateValue, number> = { NEEDS_SCREENING: 0, DPIA_IN_PROGRESS: 0, DPIA_DECIDED: 0, NO_DPIA_NEEDED: 0 };
    for (const activity of activities) count[activity.state] += 1;
    return count;
  }, [activities]);
  const shownLanes = ACTIVITY_LANES.filter((lane) => filter === null || lane.key === filter);
  const toggle = (next: ProcessingStateValue) => setFilter((current) => (current === next ? null : next));
  const waitingOnYou = activities.filter((activity) => activity.canDecide).length;

  return (
    <div className="hc pa" data-page-id="PROCESSING_REGISTER">
      <section className="hc-hero" aria-labelledby="pa-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Systems · Privacy</span>
          </div>
          <h1 id="pa-title">Processing register</h1>
          <p className="hc-lede">
            Every Processing Activity of personal data, with its purpose, owner, Systems and recipients. The Privacy Review Group screens each one (is a
            DPIA needed?) and records the DPIA decision. A member who owns a System the activity uses can&apos;t decide it. A decision is a reference: it
            changes no review gate or ATO.
          </p>
          <div className="hc-chips">
            <span className="chip plain" data-testid="privacy-group-status">
              {groupName ? `Privacy Review Group: ${groupName}.` : NO_PRIVACY_GROUP_TEXT}
            </span>
            {groupName && <span className="chip plain">{isMember ? "You are a member" : "You are not a member"}</span>}
          </div>
        </div>
      </section>

      {handed && (
        <p role="status" className="pa-note">
          Saved. The activity now belongs to someone else, so it is no longer in your list.
        </p>
      )}

      <div className="hc-tabs pa-tabs" role="tablist" aria-label="Register views">
        <button type="button" role="tab" aria-selected={tab === "register"} onClick={() => setTab("register")}>
          Register <span className="n">{activities.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "export"} onClick={() => setTab("export")}>
          Export
        </button>
      </div>

      {tab === "export" ? (
        <section className="hc-card" role="tabpanel" aria-labelledby="pa-export-h">
          <div className="hc-card-h">
            <h2 id="pa-export-h">Export the register</h2>
            <p>Only what you can read</p>
          </div>
          <div className="hc-card-b">
            <ExportPanel />
          </div>
        </section>
      ) : (
        <div role="tabpanel" className="pa-stack">
          <section className="hc-stats" aria-label="Filter the register">
            {ACTIVITY_LANES.map((lane) => (
              <button key={lane.key} type="button" className={`hc-card hc-stat ${lane.tone ?? ""}`} aria-pressed={filter === lane.key} onClick={() => toggle(lane.key)}>
                <span className="k">
                  {lane.title}
                  <em aria-hidden="true">{filter === lane.key ? "On ✕" : "Filter →"}</em>
                </span>
                <span className="v">{counts[lane.key]}</span>
                <span className="k" style={{ fontWeight: 500 }}>
                  {lane.note}
                </span>
              </button>
            ))}
          </section>

          <div className="pa-main">
            <section className="hc-card" aria-labelledby="pa-register-h">
              <div className="hc-card-h">
                <h2 id="pa-register-h">Register</h2>
                <p>
                  {filter ? `Filtered: ${STATE_LABELS[filter]}` : waitingOnYou > 0 ? `${waitingOnYou} wait${waitingOnYou === 1 ? "s" : ""} on you` : "What needs screening first"}
                </p>
                <Link href="/systems/processing-activities/new" className="hc-btn primary">
                  New Processing Activity
                </Link>
              </div>
              <div className="pa-lanes">
                {activities.length === 0 && <p className="hc-empty" style={{ padding: "0 18px 12px" }}>There are no Processing Activities you can see.</p>}
                {shownLanes.map((lane) => {
                  const rows = activities.filter((activity) => activity.state === lane.key);
                  return (
                    <section key={lane.key} aria-label={lane.title}>
                      <h3 className="hc-lane-h">
                        <i style={{ background: lane.color }} aria-hidden="true" />
                        {lane.title}
                        <small>{rows.length}</small>
                      </h3>
                      {rows.length === 0 ? (
                        <p className="pa-none">Nothing here.</p>
                      ) : (
                        <ul className="pa-rows">
                          {rows.map((activity) => (
                            <li key={activity.id}>
                              <Link className="pa-row" href={activityHref(activity.id)} scroll={false} aria-current={activity.id === selectedId ? "true" : undefined}>
                                <span>
                                  <b>{activity.name}</b>
                                  <small>
                                    {activity.ownerName} · {activity.systems.length === 0 ? "No System you can see" : activity.systems.map((system) => system.name).join(", ")}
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
                    </section>
                  );
                })}
              </div>
            </section>

            <section className="hc-card pa-detail" aria-labelledby="pa-detail-h">
              <div className="hc-card-h">
                <h2 id="pa-detail-h">Activity</h2>
                <p>{selected ? selected.name : ""}</p>
              </div>
              <div className="hc-card-b">
                {selected ? (
                  <ActivityPanel key={`${selected.id}:${selected.updatedAt}:${selected.decisions.length}`} activity={selected} />
                ) : (
                  <p className="hc-empty">Pick an activity from the register.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
