"use client";

import { useState } from "react";
import Link from "next/link";
import { EDITABLE_STATUSES, ENTRY_KIND_LABEL, SCORE_WEIGHTS, type EntryView, type PlanDetail } from "@/lib/audit-plan-rules";
import { formatDay } from "@/lib/format";
import type { WorkpaperView } from "@/lib/workpaper-rules";
import { AddEntries, AuditForm, ErrorLine, OverrideForm, QuarterForm, useAction, type AuditPlanChoices } from "./plan-actions";
import { WORKPAPER_CHIP, auditChip, isBehind, matches, planChip, workpaperOf, type FilterKey } from "./plan-view";

type Role = "INTERNAL_AUDITOR" | "ADMIN";

const FILTERS: { key: FilterKey; label: string; tone: string; note: (plan: PlanDetail) => string; auditorOnly?: boolean }[] = [
  { key: "plan", label: "In the plan", tone: "", note: (plan) => `of ${plan.entries.length} areas, the first ${plan.capacity}` },
  { key: "ovr", label: "Overridden", tone: "warn", note: () => "rank differs from the score, with a reason" },
  { key: "none", label: "No audit yet", tone: "warn", note: (plan) => (plan.status === "APPROVED" ? "in the plan, not started" : "audits start once approved") },
  { key: "wp", label: "Sign-off waiting", tone: "danger", note: () => "Workpapers for a second Internal Auditor", auditorOnly: true },
];

export const Chip = ({ cls, label }: { cls: string; label: string }) => <span className={`ap-chip ${cls}`}>{label}</span>;

function ScoreBreakdown({ entry, plan }: { entry: EntryView; plan: PlanDetail }) {
  const p = entry.parts;
  const row = (color: string, label: string, value: number, note: string) => (
    <div className="ap-fac">
      <i style={{ background: color }} />
      <span>{label}</span>
      <b>{value}</b>
      <small>{note}</small>
    </div>
  );
  return (
    <div className="ap-tight">
      {row("var(--rg-accent)", `Criticality ${p.criticality} of 5`, p.criticalityPoints, `${p.criticality} × ${SCORE_WEIGHTS.criticality}`)}
      {row(
        "var(--rg-danger)",
        `${p.openNonconformities} open ${p.openNonconformities === 1 ? "Nonconformity" : "Nonconformities"}`,
        p.nonconformityPoints,
        `${Math.min(p.openNonconformities, SCORE_WEIGHTS.nonconformityCap)} × ${SCORE_WEIGHTS.nonconformity}${p.openNonconformities > SCORE_WEIGHTS.nonconformityCap ? ` (capped at ${SCORE_WEIGHTS.nonconformityCap})` : ""}`,
      )}
      {row(
        "var(--rg-gold)",
        p.monthsSinceAudit === null ? "Never audited" : `${p.monthsSinceAudit} ${p.monthsSinceAudit === 1 ? "month" : "months"} since the last audit`,
        p.monthPoints,
        p.monthsSinceAudit === null ? `counted as ${SCORE_WEIGHTS.monthCap} × ${SCORE_WEIGHTS.month}` : `closed ${formatDay(`${p.lastAuditedOn}T00:00:00.000Z`)}, ${Math.min(p.monthsSinceAudit, SCORE_WEIGHTS.monthCap)} × ${SCORE_WEIGHTS.month}${p.monthsSinceAudit > SCORE_WEIGHTS.monthCap ? ` (capped at ${SCORE_WEIGHTS.monthCap})` : ""}`,
      )}
      <div className="ap-fac total">
        <i />
        <b>Score{plan.scoredAt ? ` as at ${formatDay(plan.scoredAt)}` : ""}</b>
        <b className="ap-score">{p.score}</b>
      </div>
    </div>
  );
}

function ScoreBar({ entry }: { entry: EntryView }) {
  const p = entry.parts;
  const pct = (points: number) => `${Math.min(100, points)}%`;
  return (
    <span className="ap-sbar" aria-hidden>
      <i style={{ width: pct(p.criticalityPoints), background: "var(--rg-accent)" }} />
      <i style={{ width: pct(p.nonconformityPoints), background: "var(--rg-danger)" }} />
      <i style={{ width: pct(p.monthPoints), background: "var(--rg-gold)" }} />
    </span>
  );
}

function RemoveEntry({ planId, entryId }: { planId: string; entryId: string }) {
  const { run, error, busy } = useAction();
  return (
    <div className="actions" style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <button type="button" className="hc-btn ap-btn-bad" disabled={busy} onClick={() => run(`/api/audit-plans/${planId}/entries/${entryId}`, "DELETE", undefined, "Could not remove the entry")}>
        Remove from the plan
      </button>
      <ErrorLine error={error} />
    </div>
  );
}

function Detail({ entry, plan, role, choices, workpapers, today, openWorkpaper }: { entry: EntryView; plan: PlanDetail; role: Role; choices: AuditPlanChoices; workpapers: WorkpaperView[]; today: string; openWorkpaper: () => void }) {
  const auditor = role === "INTERNAL_AUDITOR";
  const editable = auditor && EDITABLE_STATUSES.includes(plan.status);
  const workpaper = workpaperOf(workpapers, entry);
  const audit = entry.internalAudit;
  return (
    <div className="ap-stack" style={{ gap: 14 }}>
      <div className="ap-row">
        <Chip {...planChip(plan.status)} />
        <Chip {...auditChip(entry)} />
      </div>
      <div className="ap-sec">
        <h3>Score</h3>
        <ScoreBreakdown entry={entry} plan={plan} />
      </div>
      <div className="ap-sec">
        <h3>Rank and override</h3>
        {entry.override ? (
          <div className="ap-dec bad">
            <b>
              Overridden: score rank {entry.scoreRank} → rank {entry.override.rank}
            </b>{" "}
            by {entry.override.byName ?? "a deleted user"}, {formatDay(entry.override.at)}
            <div className="q">{entry.override.reason}</div>
          </div>
        ) : (
          <p className="ap-muted" style={{ margin: 0 }}>
            Ranked by score alone: rank {entry.rank}.
          </p>
        )}
        {editable ? (
          <OverrideForm key={`${entry.id}:${entry.override?.rank ?? ""}`} planId={plan.id} entry={entry} count={plan.entries.length} />
        ) : (
          <p className="ap-muted" style={{ margin: 0 }}>
            {plan.status === "APPROVED" || plan.status === "SUBMITTED" || plan.status === "SUPERSEDED" ? "The ranking is frozen with the plan." : "Only an Internal Auditor overrides a rank, while the plan is a draft or sent back."}
          </p>
        )}
        {entry.overrideHistory.length > 1 || (entry.overrideHistory.length === 1 && !entry.override) ? (
          <details className="ap-muted">
            <summary>Override history ({entry.overrideHistory.length})</summary>
            <ul>
              {entry.overrideHistory.map((record) => (
                <li key={record.id}>
                  {formatDay(record.at)}: {record.rank === null ? "removed" : `rank ${record.rank}`} (score rank {record.scoreRank}) by {record.byName ?? "a deleted user"}. {record.reason}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {editable && <RemoveEntry planId={plan.id} entryId={entry.id} />}
      </div>
      <div className="ap-sec">
        <h3>Quarter</h3>
        {editable ? (
          <QuarterForm key={`${entry.id}:${entry.plannedQuarter ?? ""}`} planId={plan.id} entry={entry} year={plan.year} />
        ) : (
          <p className="ap-muted" style={{ margin: 0 }}>
            {entry.plannedQuarter === null ? "No quarter planned." : `Planned for Q${entry.plannedQuarter} ${plan.year}.`}
          </p>
        )}
      </div>
      <div className="ap-sec">
        <h3>Into an Internal Audit</h3>
        {!audit && isBehind(plan, entry, today) && (
          <div className="ap-row">
            <Chip cls="over" label="Behind plan" />
          </div>
        )}
        {!entry.inPlan ? (
          <p className="ap-muted" style={{ margin: 0 }}>
            Below the line: not in this year&apos;s plan, so no audit is started from it.
          </p>
        ) : audit ? (
          <div className="ap-tight">
            <div className="ap-row">
              <Chip {...auditChip(entry)} />
              {isBehind(plan, entry, today) && <Chip cls="over" label="Behind plan" />}
            </div>
            <div>{audit.title}</div>
            <dl className="ap-kv">
              <dt>Due</dt>
              <dd>{formatDay(`${audit.dueDate}T00:00:00.000Z`)}</dd>
            </dl>
            <Link href={`/internal-audits/${audit.id}`} className="hc-btn" style={{ justifySelf: "start" }}>
              Open the Internal Audit
            </Link>
          </div>
        ) : plan.status !== "APPROVED" ? (
          <div className="ap-note">
            An audit starts from an approved plan. {plan.status === "SUBMITTED" ? "This one is waiting for an Admin." : `This plan is still ${plan.status === "RETURNED" ? "sent back" : "a draft"}.`}
          </div>
        ) : auditor ? (
          <AuditForm key={entry.id} planId={plan.id} entry={entry} choices={choices} />
        ) : (
          <p className="ap-muted" style={{ margin: 0 }}>
            No Internal Audit yet. An Internal Auditor starts or links one.
          </p>
        )}
      </div>
      <div className="ap-sec">
        <h3>Workpaper</h3>
        {!auditor ? (
          <div className="ap-lock">
            <b>Workpapers are private to Internal Auditors.</b>
            Sample rationale, evidence references and sign-offs are not shown to Admins, Compliance Managers or anyone else. A signed-off Workpaper can leave only in an export pack.
          </div>
        ) : !audit ? (
          <p className="ap-muted" style={{ margin: 0 }}>
            A Workpaper belongs to an Internal Audit. Start or link one first.
          </p>
        ) : (
          <div className="ap-tight">
            {workpaper ? (
              <div className="ap-row">
                <Chip {...WORKPAPER_CHIP[workpaper.status]} />
                <span className="ap-muted">Prepared by {workpaper.preparedByName}</span>
              </div>
            ) : (
              <p className="ap-muted" style={{ margin: 0 }}>
                No Workpaper for this audit yet.
              </p>
            )}
            <button type="button" className="hc-btn" style={{ justifySelf: "start" }} onClick={openWorkpaper}>
              {workpaper ? "Open the Workpaper" : "Prepare the Workpaper"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** The plan tab (#640): the ranked table with the cut line, filter cards, and the selected area open beside it. */
export function PlanRegister({ plan, role, choices, workpapers, today, sel, setSel, openWorkpaper }: { plan: PlanDetail; role: Role; choices: AuditPlanChoices; workpapers: WorkpaperView[]; today: string; sel: string | null; setSel: (id: string) => void; openWorkpaper: () => void }) {
  const [filter, setFilter] = useState<FilterKey | null>(null);
  const auditor = role === "INTERNAL_AUDITOR";
  const editable = auditor && EDITABLE_STATUSES.includes(plan.status);
  const { run, error, busy } = useAction();
  const [capacity, setCapacity] = useState(String(plan.capacity));
  const cards = FILTERS.filter((card) => !card.auditorOnly || auditor);
  const active = filter ? FILTERS.find((card) => card.key === filter)! : null;
  const shown = plan.entries.filter((entry) => !filter || matches(filter, entry, workpapers));
  const entry = plan.entries.find((candidate) => candidate.id === sel) ?? plan.entries[0];
  const cutRowId = filter ? null : (shown.find((row) => !row.inPlan)?.id ?? null);

  return (
    <div className="ap-pane">
      <div className="ap-row" style={{ marginBottom: 12 }}>
        <Chip {...planChip(plan.status)} />
        {editable ? (
          <form
            className="ap-row"
            onSubmit={(event) => {
              event.preventDefault();
              void run(`/api/audit-plans/${plan.id}`, "PATCH", { capacity: Number(capacity) }, "Could not change the capacity");
            }}
          >
            <label className="ap-row ap-muted">
              Audits the plan holds
              <input type="number" min={1} max={200} className="ap-sel" style={{ width: 72 }} value={capacity} onChange={(event) => setCapacity(event.target.value)} />
            </label>
            <button type="submit" className="hc-btn" disabled={busy || Number(capacity) === plan.capacity || Number(capacity) < 1}>
              Set
            </button>
          </form>
        ) : (
          <span className="ap-muted">The plan holds {plan.capacity} audits</span>
        )}
        <ErrorLine error={error} />
      </div>
      {plan.status === "RETURNED" && plan.returnReason && (
        <div className="ap-dec bad" role="status" style={{ marginBottom: 12 }}>
          <b>Sent back{plan.returnedByName ? ` by ${plan.returnedByName}` : ""}</b>
          <div className="q">{plan.returnReason}</div>
        </div>
      )}
      <div className="hc-stats" role="group" aria-label="Filter the plan">
        {cards.map((card) => (
          <button key={card.key} type="button" className={`hc-card hc-stat ${card.tone}`} aria-pressed={filter === card.key} onClick={() => setFilter(filter === card.key ? null : card.key)}>
            <span className="k">
              {card.label}
              <em>{filter === card.key ? "Showing" : "Show"}</em>
            </span>
            <span className="v">{plan.entries.filter((candidate) => matches(card.key, candidate, workpapers)).length}</span>
            <span className="ap-muted" style={{ gridColumn: "1 / -1" }}>
              {card.note(plan)}
            </span>
          </button>
        ))}
      </div>
      <div className="ap-note" style={{ marginTop: 12 }}>
        <b>Score, 0 to 100.</b> Criticality (1 to 5) × {SCORE_WEIGHTS.criticality}, plus open Nonconformities × {SCORE_WEIGHTS.nonconformity} (counted up to {SCORE_WEIGHTS.nonconformityCap}), plus months since the last Internal Audit closed × {SCORE_WEIGHTS.month} (counted up to {SCORE_WEIGHTS.monthCap}; never audited counts as {SCORE_WEIGHTS.monthCap}). The same three facts and the same weights for every System, Compliance Boundary and Organization Control. An override is the only way to change a rank, and it needs a reason.
      </div>

      <div className="ap-cols">
        <section className="hc-card" aria-labelledby="ap-q-h" style={{ minWidth: 0 }}>
          <div className="hc-card-h">
            <h2 id="ap-q-h">Ranked areas</h2>
            <p>
              {active ? `Filtered: ${active.label}` : `Audit Plan ${plan.year}, revision ${plan.revision}`}
              {plan.scoredAt ? ` · scores as at ${formatDay(plan.scoredAt)}` : " · scores are live until approval"}
            </p>
          </div>
          {plan.entries.length === 0 ? (
            <div className="hc-card-b">
              <p className="hc-empty">No entries yet.{editable ? " Add the Systems, Compliance Boundaries and Organization Controls to rank below." : ""}</p>
            </div>
          ) : (
            <div className="ap-tbw">
              <table className="ap-tb">
                <thead>
                  <tr>
                    <th className="num">Rank</th>
                    <th>Area</th>
                    <th className="num" title="Criticality">
                      Crit.
                    </th>
                    <th className="num" title="Open Nonconformities">
                      NCs
                    </th>
                    <th className="num" title="Months since the last Internal Audit">
                      Months
                    </th>
                    <th>Score</th>
                    <th title="Planned quarter">Qtr</th>
                    <th>Audit</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.length === 0 && (
                    <tr>
                      <td colSpan={8} className="ap-muted">
                        Nothing matches this filter.
                      </td>
                    </tr>
                  )}
                  {shown.map((row) => {
                    const sep = row.id === cutRowId;
                    return [
                      sep && (
                        <tr key={`cut-${row.id}`} className="cutline">
                          <td colSpan={8}>Below the line · not in the plan this year</td>
                        </tr>
                      ),
                      <tr key={row.id} className={`pick ${row.inPlan ? "" : "out"}`} tabIndex={0} aria-current={entry?.id === row.id} onClick={() => setSel(row.id)} onKeyDown={(event) => event.key === "Enter" && setSel(row.id)}>
                        <td className="num">
                          <b>{row.rank}</b>
                        </td>
                        <td>
                          <div style={{ fontWeight: 650 }}>{row.name}</div>
                          <span className={`ap-kind ${row.kind === "CONTROL" ? "org" : ""}`}>{ENTRY_KIND_LABEL[row.kind]}</span>{" "}
                          {row.override && (
                            <span className="ap-ovr" title={`Override: ${row.override.reason}`}>
                              overridden from {row.scoreRank}
                            </span>
                          )}
                        </td>
                        <td className="num">{row.parts.criticality}</td>
                        <td className="num">{row.parts.openNonconformities}</td>
                        <td className="num">{row.parts.monthsSinceAudit ?? "never"}</td>
                        <td>
                          <span className="ap-score">{row.parts.score}</span> <ScoreBar entry={row} />
                        </td>
                        <td>{row.plannedQuarter === null ? "—" : `Q${row.plannedQuarter}`}</td>
                        <td>
                          {row.inPlan && <Chip {...auditChip(row)} />}
                          {isBehind(plan, row, today) && <> <Chip cls="over" label="Behind" /></>}
                        </td>
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="hc-card ap-sticky" aria-labelledby="ap-d-h" style={{ minWidth: 0 }}>
          <div className="hc-card-h">
            <h2 id="ap-d-h">{entry ? entry.name : "Area"}</h2>
            <p>{entry ? `${ENTRY_KIND_LABEL[entry.kind]} · rank ${entry.rank}${entry.inPlan ? "" : ", below the line"}` : ""}</p>
          </div>
          <div className="hc-card-b">
            {entry ? <Detail key={entry.id} entry={entry} plan={plan} role={role} choices={choices} workpapers={workpapers} today={today} openWorkpaper={openWorkpaper} /> : <p className="hc-empty">Pick an area to see its score, override, audit and Workpaper.</p>}
          </div>
        </section>
      </div>
      {editable && (
        <section className="hc-card" style={{ marginTop: 16 }} aria-labelledby="ap-add-h">
          <div className="hc-card-h">
            <h2 id="ap-add-h">Add to the plan</h2>
            <p>Scores are taken as you add</p>
          </div>
          <div className="hc-card-b">
            <AddEntries planId={plan.id} choices={choices} />
          </div>
        </section>
      )}
    </div>
  );
}
