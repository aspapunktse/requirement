"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import type { UserRole } from "@prisma/client";
import { EvidenceRenewalCard } from "@/components/EvidenceRenewalCard";
import { RENEWAL_LANES, type RenewalLane, type RenewalQueueRow } from "@/lib/evidence-renewal-queue";
import { canManageEvidenceRenewal } from "@/lib/evidence-renewal-rules";
import "@/app/home/home.css";
import "@/app/systems/[id]/system-cockpit.css";
import "./renewals.css";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const TONE: Record<RenewalLane, string> = { DUE_SOON: "warn", AWAITING_REVIEW: "", RETURNED: "warn", OVERDUE: "danger", PAUSED: "", CANT_SCHEDULE: "warn" };

/**
 * The renewal queue (#578): stat cards that filter by lane, the lanes with their rows, and the selected renewal's card (the same
 * Renewal card as the Control drawer, with its submit and review forms) beside them. A refresh after every action re-reads the
 * queue from the server, so a row moves lane when it is submitted, returned or accepted.
 */
export function RenewalQueue({ rows, role }: { rows: RenewalQueueRow[]; role: UserRole }) {
  const router = useRouter();
  const [lane, setLane] = useState<RenewalLane | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const manager = canManageEvidenceRenewal({ role });

  const counts = useMemo(() => Object.fromEntries(RENEWAL_LANES.map((entry) => [entry.key, rows.filter((row) => row.lane === entry.key).length])) as Record<RenewalLane, number>, [rows]);
  const shown = lane ? rows.filter((row) => row.lane === lane) : rows;
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const refresh = useCallback(() => router.refresh(), [router]);

  return (
    <div className="hc rq">
      <section className="hc-hero" aria-labelledby="rq-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Controls · Evidence renewal</span>
          </div>
          <h1 id="rq-title">Renewal queue</h1>
          <p className="hc-lede">
            {manager
              ? "Every Control whose Evidence a Compliance Manager asked owners to renew: what is due soon, what waits for review, what was returned and what is overdue. Open one to see the revision the owner submitted, mark each item required or optional, then accept or return it."
              : "The Evidence renewals of the Controls you own: what is due soon, what was returned and what is overdue. Open one to submit renewed Evidence or an attestation, or to read the reviewer's reason for a return."}
          </p>
          <p>
            <Link href="/controls">Back to the Control Library</Link>
          </p>
        </div>
      </section>

      <section className="hc-stats" aria-label="Filter the queue">
        {RENEWAL_LANES.map((entry) => (
          <button
            key={entry.key}
            type="button"
            className={`hc-card hc-stat ${counts[entry.key] > 0 ? TONE[entry.key] : ""}`}
            aria-pressed={lane === entry.key}
            onClick={() => setLane(lane === entry.key ? null : entry.key)}
          >
            <span className="k">
              {entry.label}
              <em aria-hidden="true">Filter →</em>
            </span>
            <span className="v">{counts[entry.key]}</span>
          </button>
        ))}
      </section>

      <div className="rq-main">
        <section className="hc-card" aria-labelledby="rq-queue-h">
          <div className="hc-card-h">
            <h2 id="rq-queue-h">Queue</h2>
            <p>{lane ? `${RENEWAL_LANES.find((entry) => entry.key === lane)?.label}: ${shown.length}` : `${rows.length} open`}</p>
          </div>
          {shown.length === 0 ? (
            <p className="rq-empty">{rows.length === 0 ? "No renewals are open for you." : "Nothing in this lane."}</p>
          ) : (
            RENEWAL_LANES.filter((entry) => shown.some((row) => row.lane === entry.key)).map((entry) => (
              <div key={entry.key}>
                <h3 className="hc-lane-h">
                  {entry.label}
                  <small>{shown.filter((row) => row.lane === entry.key).length}</small>
                </h3>
                <ul className="rq-list" aria-label={entry.label}>
                  {shown
                    .filter((row) => row.lane === entry.key)
                    .map((row) => (
                      <li key={row.id}>
                        <button type="button" className="rq-row" aria-pressed={selectedId === row.id} onClick={() => setSelectedId(row.id)}>
                          <span className="t">
                            <b>
                              {row.controlCode} · {row.where}
                            </b>
                            <small>
                              {row.controlTitle} · owner {row.owner ?? "none"} · reviewer {row.reviewer}
                            </small>
                          </span>
                          <span className="when">
                            {row.state === "PAUSED" ? `due ${day(row.dueDate)} · Paused: ${row.note}` : (row.note ?? `due ${day(row.dueDate)}${row.overdue ? " · Overdue" : ""}`)}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <section className="hc-card rq-panel" aria-labelledby="rq-panel-h">
          <div className="hc-card-h">
            <h2 id="rq-panel-h">Renewal</h2>
            {selected && (
              <p>
                <Link href={selected.href}>Open the Control</Link>
              </p>
            )}
          </div>
          <div className="rq-panel-b">
            {selected ? (
              <EvidenceRenewalCard key={selected.id} endpoint={selected.endpoint} controlCode={selected.controlCode} onChanged={refresh} />
            ) : (
              <p className="rq-empty">Choose a renewal in the queue to submit or review it here.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
