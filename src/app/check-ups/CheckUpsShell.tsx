"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useState } from "react";
import "@/app/home/home.css";
import "./check-ups.css";
import { Ring } from "@/components/HomeGraphics";
import { StatusChip } from "@/components/ui/StatusChip";
import type { CheckUpList } from "@/lib/check-up-list";
import { checkUpChip, dueText, filtersFor, matchesCheckUpFilter, type CheckUpFilter } from "./check-up-list-logic";
import { markPicked } from "./focus-on-pick";

/**
 * The Check-up pages' list-and-detail layout (#506, design A): hero with the answered ring, stat cards that filter and
 * the list, with the selected Check-up (`children`, the page of `/check-ups/[id]`) beside it. It lives in the segment's
 * layout, so the filter survives picking another Check-up and the detail survives filtering.
 */
export function CheckUpsShell({ list, children }: { list: CheckUpList; children: React.ReactNode }) {
  const selectedId = useSelectedLayoutSegment();
  const [filter, setFilter] = useState<CheckUpFilter>("all");
  const { rows, seesAll } = list;
  const shown = rows.filter((row) => matchesCheckUpFilter(row, filter));
  // A withdrawn Check-up is neither answered nor waiting for an answer, so the ring leaves it out.
  const live = rows.filter((row) => !row.withdrawn);
  const answered = live.filter((row) => row.answered).length;

  return (
    <div className="hc cu">
      <section className="hc-hero" aria-labelledby="cu-title">
        <div>
          <span className="hc-eyebrow">Assurance · Check-ups</span>
          <h1 id="cu-title">{seesAll ? "Check-ups" : "Your Check-ups"}</h1>
          <p className="hc-lede">
            {seesAll
              ? "Every Check-up in the launched Internal Audits. Open an answered one to read the response and record Conforming, Observation or Nonconformity."
              : "The Check-ups addressed to you as the owner of the target, open and answered."}
          </p>
        </div>
        {live.length > 0 && (
          <div className="hc-move">
            <Ring segments={[[answered / live.length, "var(--rg-success)"]]} size={76} stroke={9} center={`${answered}/${live.length}`} sub="answered" label={`${answered} of ${live.length} Check-ups answered`} />
          </div>
        )}
      </section>

      <section className="hc-stats" aria-label="Filter Check-ups">
        {filtersFor(seesAll).map(({ key, label, tone }) => (
          <button key={key} type="button" className={`hc-card hc-stat ${tone ?? ""}`} aria-pressed={filter === key} onClick={() => setFilter(filter === key ? "all" : key)}>
            <span className="k">
              {label}
              <em aria-hidden="true">{filter === key ? "Showing" : "Filter →"}</em>
            </span>
            <span className="v">{rows.filter((row) => matchesCheckUpFilter(row, key)).length}</span>
          </button>
        ))}
      </section>

      <div className="cu-cols">
        <section className="hc-card cu-listcard" aria-labelledby="cu-list-h">
          <div className="hc-card-h">
            <h2 id="cu-list-h">Check-ups</h2>
            <p aria-live="polite">
              {shown.length} of {rows.length}
            </p>
          </div>
          {shown.length === 0 ? (
            <p className="hc-empty hc-card-b">
              {rows.length > 0 ? "No Check-ups match this filter." : seesAll ? "No Internal Audit is launched with Check-ups." : "No Check-ups are addressed to you."}
            </p>
          ) : (
            <ul className="cu-list">
              {shown.map((row) => {
                const chip = checkUpChip(row);
                return (
                  <li key={row.id}>
                    <Link href={`/check-ups/${row.id}`} aria-current={selectedId === row.id ? "true" : undefined} onClick={selectedId === row.id ? undefined : markPicked}>
                      <span className="top">
                        <b>
                          {row.code} {row.title}
                        </b>
                        <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
                      </span>
                      <small>
                        {row.target} · {row.auditTitle}
                      </small>
                      <small>
                        Due {row.dueDate}
                        {row.open && row.daysLeft !== null ? ` · ${dueText(row.daysLeft)}` : ""}
                        {seesAll ? ` · ${row.recipient?.name ?? "No Control Owner"}` : ""}
                      </small>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <div className="hc-card cu-detail">{children}</div>
      </div>
    </div>
  );
}
