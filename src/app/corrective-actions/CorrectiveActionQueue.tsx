"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import "@/app/home/home.css";
import "./corrective-queue.css";
import { Ring } from "@/components/HomeGraphics";
import type { PaletteItem } from "@/components/JumpPalette";
import { usePagePalette } from "@/components/PaletteProvider";
import { StatusChip } from "@/components/ui/StatusChip";
import type { CorrectiveActionQueue as Queue, CorrectiveActionQueueItem } from "@/lib/corrective-action-queue";
import { dueChip, FILTER_LANES, flagChip, laneCounts, LANES, queueHref, statusChip, targetName, type QueueFilter } from "./queue-view";

function QueueRow({ item, selected }: { item: CorrectiveActionQueueItem; selected: boolean }) {
  const status = statusChip(item);
  const due = dueChip(item);
  const flag = flagChip(item);
  return (
    <li>
      <Link className="cq-row" href={queueHref(item.id)} scroll={false} aria-current={selected ? "true" : undefined}>
        <span>
          <span className={`cq-scope${item.target.kind === "organization" ? " org" : ""}`}>{item.target.kind === "system" ? "System" : "Organization"}</span>
          <b>
            {item.control.code} on {targetName(item)}
          </b>
          <small>
            {item.assigneeName ? `Assignee ${item.assigneeName}` : "No assignee"}
            {item.auditTitle ? ` · ${item.auditTitle}` : ""}
          </small>
        </span>
        <span className="cq-side">
          <StatusChip tone={status.tone}>{status.label}</StatusChip>
          {due && <StatusChip tone={due.tone}>{due.label}</StatusChip>}
          {flag && <StatusChip tone={flag.tone}>{flag.label}</StatusChip>}
        </span>
      </Link>
    </li>
  );
}

/**
 * The Corrective Action queue (#595, the Queue tab of design proposal A) in the Home look: a hero with a ring of what is verified,
 * waiting for verification and with the audit team, stat cards that filter four of the five lanes (click to filter, click again to
 * clear), the lanes of rows, and the selected action beside them. `queue` holds only what the acting user may read (the page's
 * loader applies the one rule), so everything here is computed from it. The selection is the page's `?action=` search param: a row
 * is a link, so a reload or a shared URL reopens the action, and `detail` is the server-rendered panel for `selectedId`. The
 * forms inside it refresh the page, which reloads both.
 */
export function CorrectiveActionQueue({ queue, selectedId, detail }: { queue: Queue; selectedId: string | null; detail: ReactNode }) {
  const [filter, setFilter] = useState<QueueFilter | null>(null);
  const { items, scope } = queue;
  const counts = useMemo(() => laneCounts(items), [items]);
  const total = items.length;
  const ofAll = Math.max(1, total);

  const paletteItems: PaletteItem[] = useMemo(
    () =>
      items.map((item) => ({
        group: "Corrective actions",
        icon: "audit" as const,
        label: `${item.control.code} on ${targetName(item)}`,
        meta: LANES.find((lane) => lane.key === item.lane)?.title ?? "",
        href: queueHref(item.id),
      })),
    [items],
  );
  usePagePalette({ items: paletteItems, placeholder: "Jump to a Corrective Action…" });

  const toggle = (next: QueueFilter) => setFilter((current) => (current === next ? null : next));
  const shownLanes = LANES.filter((lane) => filter === null || lane.key === filter);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const filterTitle = FILTER_LANES.find((lane) => lane.key === filter)?.title;

  return (
    <div className="hc cq" data-page-id="CORRECTIVE ACTIONS">
      <section className="hc-hero" aria-labelledby="cq-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">{scope === "all" ? "Internal Audits · Corrective actions" : "Corrective actions"}</span>
          </div>
          <h1 id="cq-title">Corrective Action queue</h1>
          <p className="hc-lede">
            Every Nonconformity that needs a fix, in one queue: what waits for verification, what needs the audit team (no assignee, no due date, or an assignee who is no longer
            eligible), what is with the assignee and what is paused. Open one to assign it, set the due date, or verify or return the submitted fix with a reason.
          </p>
        </div>
        <div className="hc-move">
          <Ring
            segments={[
              [counts.VERIFIED / ofAll, "var(--rg-success)"],
              [counts.TO_VERIFY / ofAll, "var(--rg-accent)"],
              [counts.NEEDS_TEAM / ofAll, "var(--rg-danger)"],
            ]}
            size={92}
            stroke={11}
            center={`${counts.VERIFIED}/${total}`}
            sub="verified"
            label={`${counts.VERIFIED} of ${total} Corrective Actions verified, ${counts.TO_VERIFY} to verify, ${counts.NEEDS_TEAM} need the audit team`}
          />
          <ul aria-label="Corrective Actions by lane" className="cq-legend">
            {FILTER_LANES.map((lane) => (
              <li key={lane.key}>
                <i style={{ background: lane.color }} aria-hidden="true" />
                <b>{counts[lane.key]}</b> {lane.title}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {total === 0 ? (
        <section className="hc-card" aria-label="No Corrective Actions">
          <div className="hc-done">
            <h3>{scope === "all" ? "There are no Corrective Actions yet" : "No Corrective Actions on targets you can open"}</h3>
            <p>
              {scope === "all"
                ? "A Nonconformity opens one when an Internal Auditor evaluates a Check-up."
                : "You see an action when you are its assignee or the owner of its target. Nothing is assigned to you or waits on your System or Control."}
            </p>
          </div>
        </section>
      ) : (
        <>
          <section className="hc-stats" aria-label="Filter the queue">
            {FILTER_LANES.map((lane) => (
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

          <div className="cq-main">
            <section className="hc-card" aria-labelledby="cq-queue-h">
              <div className="hc-card-h">
                <h2 id="cq-queue-h">Queue</h2>
                <p>{scope === "all" ? (filterTitle ? `Filtered: ${filterTitle}` : "All actions, the audit team first") : "Only actions on targets you can open"}</p>
              </div>
              <div className="cq-lanes">
                {shownLanes.map((lane) => {
                  const rows = items.filter((item) => item.lane === lane.key);
                  return (
                    <section key={lane.key} aria-label={lane.title}>
                      <h3 className="hc-lane-h">
                        <i style={{ background: lane.color }} aria-hidden="true" />
                        {lane.title}
                        <small>{rows.length}</small>
                      </h3>
                      {rows.length === 0 ? (
                        <p className="cq-none">Nothing here.</p>
                      ) : (
                        <ul className="cq-rows">
                          {rows.map((item) => (
                            <QueueRow key={item.id} item={item} selected={item.id === selectedId} />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            </section>

            <section className="hc-card cq-detail" aria-labelledby="cq-detail-h">
              <div className="hc-card-h">
                <h2 id="cq-detail-h">Corrective Action</h2>
                <p>{selected ? `${selected.control.code} · ${targetName(selected)}` : ""}</p>
              </div>
              <div className="hc-card-b">{selected && detail ? detail : <p className="hc-empty">Pick an action from the queue.</p>}</div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
