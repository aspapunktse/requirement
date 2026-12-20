"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { riskStatusTone } from "@/lib/status-tones";
import { RISK_SOURCES, RISK_SOURCE_LABELS } from "@/lib/risk-source";
import { ORGANIZATION_RISK_LABEL, ORGANIZATION_RISKS_HREF, systemRiskHref } from "@/lib/risk-roles";
import type { RiskRegisterData, RiskRegisterRow } from "@/lib/risk-register";
import { breachText } from "@/lib/risk-appetite-text";
import { ratingScore } from "@/lib/risk-rating-rules";
import { RiskHeatMap, heatKey, type HeatCells } from "@/components/RiskHeatMap";
import { RiskRatingPanel } from "@/components/RiskRatingPanel";
import "@/app/home/home.css";
import "./risk-register.css";

const STATUSES = ["OPEN", "MITIGATED", "ACCEPTED", "TRANSFERRED", "CLOSED"] as const;
const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const WORD = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();

type Filters = { source: string; status: string; severity: string };

/** A filter value from the URL only counts if it is one of the known values. */
function known(value: string, allowed: readonly string[]) {
  return allowed.includes(value) ? value : "";
}

/** Where the Risk is managed: the Risk itself on its System's page (#360), or the Organization Risks page. */
function whereManaged(risk: RiskRegisterRow) {
  return risk.system ? systemRiskHref(risk.system.id, risk.id) : ORGANIZATION_RISKS_HREF;
}

/** The appetite lanes (#636): an OPEN Risk is in exactly one. Only an Open Risk can be in breach, so the others have no lane. */
const LANES = [
  { key: "breach", label: "Above appetite", hint: "Residual score over the threshold", tone: "danger" },
  { key: "not-rated", label: "Not rated", hint: "No complete rating yet", tone: "warn" },
  { key: "legacy", label: "Legacy assessment", hint: "Only the old severity, never rated", tone: "" },
  { key: "within", label: "Within appetite", hint: "Residual at or below the threshold", tone: "ok" },
] as const;
type LaneKey = (typeof LANES)[number]["key"];

function laneOf(risk: RiskRegisterRow): LaneKey | null {
  if (risk.status !== "OPEN") return null;
  if (risk.breach) return "breach";
  return risk.rating.state === "rated" ? "within" : risk.rating.state;
}

const scoreOf = (pair: { likelihood: number; impact: number } | null) => (pair ? ratingScore(pair.likelihood, pair.impact) : null);

/** A score as the rubric writes it: the number, then its likelihood by impact. Colour is never the only signal (a breach says so in words). */
function Score({ pair, threshold }: { pair: { likelihood: number; impact: number } | null; threshold: number }) {
  const score = scoreOf(pair);
  if (score === null) return <span className="muted">Not rated</span>;
  return (
    <span className={`rr-score ${heatToneClass(score, threshold)}`} title={`${pair!.likelihood} × ${pair!.impact}`}>
      <b>{score}</b>
      <small>
        {pair!.likelihood}×{pair!.impact}
      </small>
    </span>
  );
}
const heatToneClass = (score: number, threshold: number) => (score > threshold ? "over" : score > threshold - 4 ? "near" : "ok");

function AppetiteChip({ risk }: { risk: RiskRegisterRow }) {
  if (risk.status !== "OPEN") return <span className="muted">Not open</span>;
  if (risk.breach) return <StatusChip tone="danger">Above appetite</StatusChip>;
  if (risk.rating.state === "rated") return <StatusChip tone="success">Within appetite</StatusChip>;
  if (risk.rating.state === "not-rated") return <StatusChip tone="warn">Not rated</StatusChip>;
  return <StatusChip tone="neutral">{`Legacy · ${WORD(risk.severity)}`}</StatusChip>;
}

const ratingsUrlOf = (risk: RiskRegisterRow) => (risk.system ? `/api/systems/${risk.system.id}/risks/${risk.id}/ratings` : `/api/risks/${risk.id}/ratings`);

/**
 * The Risk register (#322), now the Risk appetite page (#636, picked design A of #633): a heat map of the current ratings, the
 * register with inherent and residual ratings and the breach marker, and the selected Risk with its rating form and history.
 * The appetite and the rubric are read on the server (`loadRiskRegister`); a rating is made through the existing ratings routes.
 *
 * The appetite cards, the heat map cells and the three selects filter the table; the selects are kept in the URL (`?source=&status=&severity=`) so a view can be linked.
 */
export function RiskRegister({
  rows,
  threshold,
  rubric,
  canReadOrganizationRisks,
  initialFilters,
}: {
  rows: RiskRegisterRow[];
  threshold: RiskRegisterData["threshold"];
  rubric: RiskRegisterData["rubric"];
  canReadOrganizationRisks: boolean;
  initialFilters: Filters;
}) {
  const router = useRouter();
  const fromUrl: Filters = {
    source: known(initialFilters.source, RISK_SOURCES),
    status: known(initialFilters.status, STATUSES),
    severity: known(initialFilters.severity, SEVERITIES),
  };
  const [filters, setFilters] = useState<Filters>(fromUrl);
  // The URL is the source of truth: when a navigation brings other filters (the header's Risks link drops
  // them all), follow it. Reset during render, not in an effect, so the table never shows the old filters.
  const urlKey = `${fromUrl.source}|${fromUrl.status}|${fromUrl.severity}`;
  const [seenUrlKey, setSeenUrlKey] = useState(urlKey);
  if (urlKey !== seenUrlKey) {
    setSeenUrlKey(urlKey);
    setFilters(fromUrl);
  }

  function update(next: Partial<Filters>) {
    const merged = { ...filters, ...next };
    setFilters(merged);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) if (value) params.set(key, value);
    const query = params.toString();
    router.replace(query ? `/risks?${query}` : "/risks", { scroll: false });
  }

  const [lane, setLane] = useState<LaneKey | null>(null);
  const [kind, setKind] = useState<"residual" | "inherent">("residual");
  const [cell, setCell] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const openRows = useMemo(() => rows.filter((risk) => risk.status === "OPEN"), [rows]);
  // The map plots the open Risks that are rated: a Risk without a complete rating is on no cell.
  const cells = useMemo(() => {
    const counts: HeatCells = {};
    for (const risk of openRows) {
      const pair = kind === "residual" ? risk.rating.residual : risk.rating.inherent;
      if (pair) counts[heatKey(pair.likelihood, pair.impact)] = (counts[heatKey(pair.likelihood, pair.impact)] ?? 0) + 1;
    }
    return counts;
  }, [openRows, kind]);

  const shown = useMemo(() => {
    const filtered = rows.filter((risk) => {
      if (filters.source && risk.source !== filters.source) return false;
      if (filters.status && risk.status !== filters.status) return false;
      if (filters.severity && risk.severity !== filters.severity) return false;
      if (lane && laneOf(risk) !== lane) return false;
      if (cell) {
        const pair = kind === "residual" ? risk.rating.residual : risk.rating.inherent;
        if (risk.status !== "OPEN" || !pair || heatKey(pair.likelihood, pair.impact) !== cell) return false;
      }
      return true;
    });
    // Breaches first, the highest residual score at the top; the rest keep the newest-first order.
    return filtered.sort((a, b) => (b.breach?.score ?? 0) - (a.breach?.score ?? 0));
  }, [rows, filters, lane, cell, kind]);
  const laneCount = (key: LaneKey) => openRows.filter((risk) => laneOf(risk) === key).length;
  const selected = rows.find((risk) => risk.id === selectedId) ?? null;
  const filtering = Boolean(filters.source || filters.status || filters.severity || lane || cell);
  const clearAll = () => {
    setLane(null);
    setCell(null);
    update({ source: "", status: "", severity: "" });
  };

  return (
    <div className="hc rr">
      <section className="hc-hero" aria-labelledby="rr-title">
        <div>
          <span className="hc-eyebrow">Risks · Risk appetite</span>
          <h1 id="rr-title">Risk register</h1>
          <p className="hc-lede">
            {rows.length} {rows.length === 1 ? "Risk" : "Risks"} you can see, {openRows.length} open. Every Risk is rated on one rubric, before (inherent) and
            after (residual) its mitigating Controls. A residual score above the appetite is an Appetite breach. Pick a Risk to rate it.
          </p>
          <p className="hc-chips">
            <span className="rr-chip" data-testid="appetite-chip">
              Risk appetite {threshold} of 25{rubric ? ` · rubric version ${rubric.version}` : ""}
            </span>
          </p>
          {canReadOrganizationRisks && (
            <p className="rr-links">
              Risks that belong to no System are managed on <Link href={ORGANIZATION_RISKS_HREF}>Organization Risks</Link>.
            </p>
          )}
        </div>
      </section>

      <section className="hc-stats" aria-label="Open Risks by appetite">
        {LANES.map((entry) => (
          <button
            key={entry.key}
            type="button"
            className={`hc-card hc-stat rr-lane ${entry.tone}`}
            aria-pressed={lane === entry.key}
            onClick={() => setLane(lane === entry.key ? null : entry.key)}
          >
            <span className="k">
              {entry.label}
              <em>{lane === entry.key ? "Showing" : "Show"}</em>
            </span>
            <span className="v">{laneCount(entry.key)}</span>
            <span className="rr-hint">{entry.hint}</span>
          </button>
        ))}
      </section>

      <div className="rr-cols">
        <div className="rr-main">
          <section className="hc-card" aria-labelledby="rr-heat-h">
            <div className="hc-card-h">
              <h2 id="rr-heat-h">Heat map</h2>
              <p>{rubric ? `${kind === "residual" ? "Residual" : "Inherent"} ratings · rubric version ${rubric.version}` : "No rubric set up"}</p>
            </div>
            <div className="hc-card-b">
              <div className="rr-mapbar">
                <span className="rr-seg" role="group" aria-label="Which rating">
                  <button type="button" aria-pressed={kind === "residual"} onClick={() => (setKind("residual"), setCell(null))}>
                    Residual
                  </button>
                  <button type="button" aria-pressed={kind === "inherent"} onClick={() => (setKind("inherent"), setCell(null))}>
                    Inherent
                  </button>
                </span>
                <span className="rr-hint">{cell ? "Showing one cell. Click it again to clear." : "Click a cell to list its Risks. Risks that aren't rated are not on the map."}</span>
              </div>
              <RiskHeatMap
                cells={cells}
                threshold={threshold}
                likelihoodLabels={rubric?.likelihood ?? []}
                impactLabels={rubric?.impact ?? []}
                selected={cell}
                onSelect={setCell}
              />
            </div>
          </section>

          <section className="hc-card" aria-labelledby="rr-list-h">
            <div className="hc-card-h">
              <h2 id="rr-list-h">Risks</h2>
              <p aria-live="polite">
                {shown.length} of {rows.length} shown
              </p>
            </div>
            <div className="hc-card-b">
              <div className="hc-toolbar">
                <label className="rr-field">
                  Risk Source
                  <select aria-label="Filter by Risk Source" value={filters.source} onChange={(event) => update({ source: event.target.value })}>
                    <option value="">All sources</option>
                    {RISK_SOURCES.map((source) => (
                      <option key={source} value={source}>
                        {RISK_SOURCE_LABELS[source]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="rr-field">
                  Status
                  <select aria-label="Filter by status" value={filters.status} onChange={(event) => update({ status: event.target.value })}>
                    <option value="">Any status</option>
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {WORD(status)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="rr-field">
                  Severity
                  <select aria-label="Filter by severity" value={filters.severity} onChange={(event) => update({ severity: event.target.value })}>
                    <option value="">Any severity</option>
                    {SEVERITIES.map((severity) => (
                      <option key={severity} value={severity}>
                        {WORD(severity)}
                      </option>
                    ))}
                  </select>
                </label>
                {filtering && (
                  <button type="button" className="hc-btn" onClick={clearAll}>
                    Clear filters
                  </button>
                )}
              </div>
            </div>
            {shown.length === 0 ? (
              <p className="hc-empty hc-card-b">{rows.length === 0 ? "No Risks to show." : "No Risks match these filters."}</p>
            ) : (
              <div className="rr-tablewrap">
                <table className="rr-table">
                  <thead>
                    <tr>
                      <th>Risk</th>
                      <th>System</th>
                      <th>Risk Source</th>
                      <th>Inherent</th>
                      <th>Residual</th>
                      <th>Appetite</th>
                      <th>Status</th>
                      <th>Owner</th>
                      <th>Opened</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((risk) => (
                      <tr key={risk.id} aria-current={selectedId === risk.id ? "true" : undefined} className={risk.breach ? "breach" : undefined}>
                        <td>
                          <button type="button" className="rr-pick" onClick={() => setSelectedId(risk.id)}>
                            {risk.title}
                          </button>
                        </td>
                        <td>{risk.system ? risk.system.name : ORGANIZATION_RISK_LABEL}</td>
                        <td>{RISK_SOURCE_LABELS[risk.source]}</td>
                        <td>
                          <Score pair={risk.rating.inherent} threshold={threshold} />
                        </td>
                        <td>
                          <Score pair={risk.rating.residual} threshold={threshold} />
                        </td>
                        <td>
                          <AppetiteChip risk={risk} />
                        </td>
                        <td>
                          <StatusChip tone={riskStatusTone(risk.status)}>{WORD(risk.status)}</StatusChip>
                        </td>
                        <td>{risk.owner ? risk.owner.name : <span className="muted">Unassigned</span>}</td>
                        <td className="muted">{risk.createdAt.slice(0, 10)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <section className="hc-card rr-detail" aria-labelledby="rr-detail-h">
          <div className="hc-card-h">
            <h2 id="rr-detail-h">Risk</h2>
            <p>{selected ? "" : "Nothing picked"}</p>
          </div>
          <div className="hc-card-b">
            {!selected ? (
              <p className="hc-empty">Pick a Risk from the register to read its rating, history and treatment decision, or to rate it.</p>
            ) : (
              <div className="rr-stack" key={selected.id}>
                <div>
                  <b>{selected.title}</b>
                  <div className="rr-hint">
                    {selected.system ? selected.system.name : ORGANIZATION_RISK_LABEL} · {RISK_SOURCE_LABELS[selected.source]} · {WORD(selected.status)} ·{" "}
                    {selected.owner ? `Risk Owner ${selected.owner.name}` : "No owner"}
                  </div>
                </div>
                {selected.rating.state === "legacy" && (
                  <p className="rr-note">
                    <b>Legacy assessment.</b> This Risk only has its old severity, {WORD(selected.severity)}, and likelihood, {WORD(selected.likelihood)}. It isn&apos;t scored on the
                    rubric and is never in breach until it is rated.
                  </p>
                )}
                <div className="rr-pair">
                  <div>
                    <span className="rr-hint">Inherent</span>
                    <Score pair={selected.rating.inherent} threshold={threshold} />
                  </div>
                  <span aria-hidden>→</span>
                  <div>
                    <span className="rr-hint">Residual</span>
                    <Score pair={selected.rating.residual} threshold={threshold} />
                  </div>
                </div>
                {selected.breach && (
                  <p className="rr-note bad" role="status">
                    <b>Appetite breach:</b> {breachText(selected.breach)}. It clears when the residual is re-rated at or below the appetite or an Admin changes the threshold.
                    An Accept treatment decision doesn&apos;t clear it.
                  </p>
                )}
                <RiskRatingPanel
                  key={selected.id}
                  ratingsUrl={ratingsUrlOf(selected)}
                  riskTitle={selected.title}
                  canRate={selected.canRate}
                  alwaysOpen
                  // A new rating changes the map, the lanes and the breach marker: read the page again.
                  onRated={() => router.refresh()}
                />
                <p className="rr-links">
                  <Link href={whereManaged(selected)}>Open where this Risk is managed</Link>
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
