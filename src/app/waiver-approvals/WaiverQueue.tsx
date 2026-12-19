"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import "@/app/home/home.css";
import "./waiver-queue.css";
import { Ring } from "@/components/HomeGraphics";
import type { PaletteItem } from "@/components/JumpPalette";
import { usePagePalette } from "@/components/PaletteProvider";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import { pendingControlKeys, waiverControlKey, waiverDaysLeft, waiverLane, WAIVER_FILTER_LANES, WAIVER_LANES, type WaiverLane, type WaiverLaneItem } from "@/lib/waiver-approval-lanes";
import { WAIVER_STATE_LABEL, WAIVER_STATE_TONE } from "@/lib/waiver-approval-rules";
import type { WaiverQueue as Queue } from "@/lib/waiver-approval-queue";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";
import { WaiverApprovalPanel, WaiverNoApprovalPanel } from "./WaiverApprovalPanel";

export const waiverQueueHref = (id: string) => `/waiver-approvals?selected=${encodeURIComponent(id)}`;
const noneId = (assessmentId: string) => `none:${assessmentId}`;

const toLaneItem = (approval: WaiverApprovalDetail): WaiverLaneItem => ({
  id: approval.id,
  systemId: approval.system.id,
  controlId: approval.control.id,
  state: approval.state,
  expiresOn: approval.expiresOn,
  requestedAt: approval.requestedAt,
  decidedAt: approval.decidedAt,
  renewsId: approval.renewsId,
});

function daysChip(approval: WaiverApprovalDetail, today: string) {
  if (!approval.expiresOn || (approval.state !== "APPROVED" && approval.state !== "EXPIRED")) return null;
  const left = waiverDaysLeft(approval.expiresOn, today);
  if (left < 0) return <span className="wq-left gone">{-left} days ago</span>;
  return <span className={`wq-left${left <= 30 ? " soon" : ""}`}>{left === 0 ? "last day" : `${left} days left`}</span>;
}

/**
 * The Waiver Approval queue (#606, slice 4 of #550; design proposal A "Approver's queue") in the Home look: a hero with a ring of
 * what is current, waiting and expired, stat cards that filter four of the lanes (click to filter, click again to clear), the lanes
 * of rows, and the selected record beside them with what the reader may do on top. `queue` holds only what the acting user may read
 * (System visibility is applied in the loader), so everything here is computed from it. The selection is the page's `?selected=`
 * search param, so a link reopens it. Nothing here changes an Assessment status or a score.
 */
export function WaiverQueue({ queue, selectedId, canApprove }: { queue: Queue; selectedId: string | null; canApprove: boolean }) {
  const [filter, setFilter] = useState<WaiverLane | null>(null);
  const { today, approvals, noApproval } = queue;

  const rows = useMemo(() => {
    const items = approvals.map(toLaneItem);
    const pending = pendingControlKeys(items);
    return approvals.map((approval, index) => ({ approval, lane: waiverLane(items[index], pending, today) }));
  }, [approvals, today]);
  const counts = useMemo(() => {
    const count: Record<WaiverLane, number> = { WAITING: 0, EXPIRING: 0, EXPIRED: 0, CURRENT: 0, NONE: noApproval.length, CLOSED: 0 };
    for (const row of rows) count[row.lane] += 1;
    return count;
  }, [rows, noApproval]);
  const recordsByControl = useMemo(() => {
    const map = new Map<string, WaiverApprovalDetail[]>();
    for (const approval of approvals) {
      const key = waiverControlKey({ systemId: approval.system.id, controlId: approval.control.id });
      map.set(key, [...(map.get(key) ?? []), approval]);
    }
    return map;
  }, [approvals]);

  const paletteItems: PaletteItem[] = useMemo(
    () =>
      rows
        .filter((row) => row.lane !== "CLOSED")
        .map(({ approval }) => ({ group: "Waiver Approvals", icon: "control" as const, label: `${approval.control.code} on ${approval.system.name}`, meta: WAIVER_STATE_LABEL[approval.state], href: waiverQueueHref(approval.id) })),
    [rows],
  );
  usePagePalette({ items: paletteItems, placeholder: "Jump to a Waiver Approval…" });

  const total = approvals.length;
  const ofAll = Math.max(1, counts.WAITING + counts.EXPIRING + counts.EXPIRED + counts.CURRENT);
  const toggle = (next: WaiverLane) => setFilter((current) => (current === next ? null : next));
  const shownLanes = WAIVER_LANES.filter((lane) => filter === null || lane.key === filter);
  const selected = selectedId?.startsWith("none:") ? null : (approvals.find((approval) => approval.id === selectedId) ?? null);
  const selectedNone = selectedId?.startsWith("none:") ? (noApproval.find((item) => noneId(item.assessmentId) === selectedId) ?? null) : null;
  const filterTitle = WAIVER_FILTER_LANES.find((lane) => lane.key === filter)?.title;
  const empty = total === 0 && noApproval.length === 0;

  return (
    <div className="hc wq" data-page-id="WAIVER APPROVALS">
      <section className="hc-hero" aria-labelledby="wq-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">{canApprove ? "Risk · Waiver Approvals" : "Waiver Approvals"}</span>
          </div>
          <h1 id="wq-title">Waiver Approvals</h1>
          <p className="hc-lede">
            Every time-limited approval of a Waived Control, in one queue: what waits for a decision, what runs out within 30 days, what has already expired and what is current.
            {canApprove ? " Open one to approve or reject it with a reason, or to revoke a current approval." : " Open one to withdraw a request, or to ask for a renewal or a fresh approval."} A Waived Control keeps its
            status; the approval is only the time limit on it.
          </p>
        </div>
        <div className="hc-move">
          <Ring
            segments={[
              [(counts.CURRENT + counts.EXPIRING) / ofAll, "var(--rg-success)"],
              [counts.WAITING / ofAll, "var(--rg-accent)"],
              [counts.EXPIRED / ofAll, "var(--rg-danger)"],
            ]}
            size={92}
            stroke={11}
            center={`${counts.CURRENT + counts.EXPIRING}`}
            sub="current"
            label={`${counts.CURRENT + counts.EXPIRING} Waiver Approvals current, ${counts.WAITING} waiting for a decision, ${counts.EXPIRED} expired`}
          />
          <ul aria-label="Waiver Approvals by lane" className="wq-legend">
            {WAIVER_FILTER_LANES.map((lane) => (
              <li key={lane.key}>
                <i style={{ background: lane.color }} aria-hidden="true" />
                <b>{counts[lane.key]}</b> {lane.title}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {empty ? (
        <section className="hc-card" aria-label="No Waiver Approvals">
          <div className="hc-done">
            <h3>There are no Waiver Approvals to show</h3>
            <p>A System&apos;s owner requests one for a Control they have waived. You see the Waiver Approvals of the Systems you can open; none is waiting, current or expired there.</p>
          </div>
        </section>
      ) : (
        <>
          <section className="hc-stats" aria-label="Filter the queue">
            {WAIVER_FILTER_LANES.map((lane) => (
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

          <div className="wq-main">
            <section className="hc-card" aria-labelledby="wq-queue-h">
              <div className="hc-card-h">
                <h2 id="wq-queue-h">Queue</h2>
                <p>{filterTitle ? `Filtered: ${filterTitle}` : canApprove ? "All records, what waits for a decision first" : "Only the Systems you can open"}</p>
              </div>
              <div className="wq-lanes">
                {shownLanes.map((lane) => {
                  const laneRows = rows.filter((row) => row.lane === lane.key);
                  const none = lane.key === "NONE";
                  const count = none ? noApproval.length : laneRows.length;
                  return (
                    <section key={lane.key} aria-label={lane.title}>
                      <h3 className="hc-lane-h">
                        <i style={{ background: lane.color }} aria-hidden="true" />
                        {lane.title}
                        <small>{count}</small>
                      </h3>
                      {count === 0 ? (
                        <p className="wq-none">Nothing here.</p>
                      ) : (
                        <ul className="wq-rows">
                          {none
                            ? noApproval.map((item) => (
                                <li key={item.assessmentId}>
                                  <Link className="wq-row" href={waiverQueueHref(noneId(item.assessmentId))} scroll={false} aria-current={noneId(item.assessmentId) === selectedId ? "true" : undefined}>
                                    <span>
                                      <b>
                                        {item.control.code} on {item.system.name}
                                      </b>
                                      <small>{item.control.title}</small>
                                    </span>
                                    <span className="wq-side">
                                      <StatusChip tone="warn">Waived, no time-limited approval</StatusChip>
                                    </span>
                                  </Link>
                                </li>
                              ))
                            : laneRows.map(({ approval }) => (
                                <li key={approval.id}>
                                  <Link className="wq-row" href={waiverQueueHref(approval.id)} scroll={false} aria-current={approval.id === selectedId ? "true" : undefined}>
                                    <span>
                                      <b>
                                        {approval.control.code} on {approval.system.name}
                                      </b>
                                      <small>
                                        {approval.renewsId ? "Renewal · " : ""}requested by {approval.requestedBy.name}, {formatDay(approval.requestedAt)}
                                        {approval.expiresOn ? ` · through ${formatDay(`${approval.expiresOn}T00:00:00.000Z`)}` : ""}
                                      </small>
                                    </span>
                                    <span className="wq-side">
                                      <StatusChip tone={WAIVER_STATE_TONE[approval.state]}>{WAIVER_STATE_LABEL[approval.state]}</StatusChip>
                                      {daysChip(approval, today)}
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

            <section className="hc-card wq-detail" aria-labelledby="wq-detail-h">
              <div className="hc-card-h">
                <h2 id="wq-detail-h">Waiver Approval</h2>
                <p>{selected ? `${selected.control.code} · ${selected.system.name}` : selectedNone ? `${selectedNone.control.code} · ${selectedNone.system.name}` : ""}</p>
              </div>
              <div className="hc-card-b">
                {selected ? (
                  <WaiverApprovalPanel
                    key={selected.id}
                    approval={selected}
                    records={recordsByControl.get(waiverControlKey({ systemId: selected.system.id, controlId: selected.control.id })) ?? [selected]}
                    today={today}
                    hrefFor={waiverQueueHref}
                  />
                ) : selectedNone ? (
                  <WaiverNoApprovalPanel key={selectedNone.assessmentId} item={selectedNone} />
                ) : (
                  <p className="hc-empty">Pick a record from the queue.</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
