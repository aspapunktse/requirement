"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import "@/app/home/home.css";
import "@/app/risks/risk-register.css";
import { RiskRow, type Risk } from "@/components/RiskList";
import { StatusChip } from "@/components/ui/StatusChip";
import { riskStatusTone } from "@/lib/status-tones";

export type OrganizationRisk = Risk & {
  createdAt: string | Date;
  /** The Control of the Check-up that opened it, or null. */
  controlCode: string | null;
};

const STATUSES = ["OPEN", "MITIGATED", "ACCEPTED", "TRANSFERRED", "CLOSED"] as const;
const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const WORD = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();
const day = (value: string | Date | null | undefined) => (value ? new Date(value).toISOString().slice(0, 10) : "");
/** The Owner filter's "no owner" value; a User id is never empty-ish like this. */
const NO_OWNER = "none";

const ownerOf = (risk: Risk) => risk.ownerId ?? risk.owner?.id ?? null;

/** The stat cards. Unassigned and Past deadline are about open Risks only. */
function cards(today: string) {
  const open = (risk: Risk) => risk.status === "OPEN";
  return [
    { key: "all", label: "All", tone: "", match: () => true },
    { key: "open", label: "Open", tone: "", match: open },
    { key: "unassigned", label: "Unassigned", tone: "danger", match: (risk: Risk) => open(risk) && !ownerOf(risk) },
    { key: "late", label: "Past deadline", tone: "danger", match: (risk: Risk) => open(risk) && Boolean(risk.deadline) && day(risk.deadline) < today },
    { key: "mitigated", label: "Mitigated", tone: "ok", match: (risk: Risk) => risk.status === "MITIGATED" },
  ];
}

/**
 * The Organization Risk register (#157, design A of #506): the Risks that belong to no System, opened by an
 * Organization-level Nonconformity, shaped like the System Risk register (stat cards that filter, three selects, a table)
 * with the picked Risk's management panel beside it. A Risk Owner or an Admin (`canManage`) changes its owner, status,
 * Mitigation Plan, deadline, milestones and rating; the Internal Auditor only reads. The rows are loaded by the page and
 * passed down; saving goes to `PATCH /api/risks/[id]`.
 */
export function OrganizationRiskList({
  initialRisks,
  canManage,
  canOpenCheckUp,
  canOpenCorrectiveAction,
  owners,
  today,
}: {
  initialRisks: OrganizationRisk[];
  canManage: boolean;
  canOpenCheckUp: boolean;
  canOpenCorrectiveAction?: boolean;
  owners: { id: string; name: string }[];
  /** `YYYY-MM-DD`, from the server, so both renders agree on what is past. */
  today: string;
}) {
  const [risks, setRisks] = useState(initialRisks);
  const [card, setCard] = useState("all");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [owner, setOwner] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The panel opens below the table on a narrow screen: move there with the focus.
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, [selectedId]);

  const defs = cards(today);
  const inCard = defs.find((entry) => entry.key === card)!.match;
  const shown = risks.filter(
    (risk) =>
      inCard(risk) &&
      (!status || risk.status === status) &&
      (!severity || risk.severity === severity) &&
      (!owner || (owner === NO_OWNER ? !ownerOf(risk) : ownerOf(risk) === owner)),
  );
  const selected = risks.find((risk) => risk.id === selectedId) ?? null;
  const rowOwners = [...new Map(risks.flatMap((risk) => (risk.owner ? [[risk.owner.id, risk.owner.name] as const] : []))).entries()].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const filtering = card !== "all" || Boolean(status || severity || owner);

  return (
    <div className="hc rr">
      <section className="hc-hero" aria-labelledby="or-title">
        <div>
          <span className="hc-eyebrow">Risks</span>
          <h1 id="or-title">Organization Risks</h1>
          <p className="hc-lede">
            Risks that belong to no System: an Internal Auditor&apos;s Nonconformity on the Organization&apos;s own implementation of a Control opens one, and it
            links to that finding.
            {canManage ? "" : " You can read them; a Risk Owner or an Admin manages them."}
          </p>
          <nav className="hc-chips" aria-label="Risk register">
            <span className="rr-seg">
              <Link href="/risks">System Risks</Link>
              <span aria-current="page">Organization Risks</span>
            </span>
          </nav>
        </div>
      </section>

      <section className="hc-stats" aria-label="Filter Risks">
        {defs.map((entry) => (
          <button
            key={entry.key}
            type="button"
            className={`hc-card hc-stat rr-lane ${entry.tone}`}
            aria-pressed={card === entry.key}
            onClick={() => setCard(card === entry.key ? "all" : entry.key)}
          >
            <span className="k">
              {entry.label}
              <em aria-hidden="true">{card === entry.key ? "Showing" : "Show"}</em>
            </span>
            <span className="v">{risks.filter(entry.match).length}</span>
          </button>
        ))}
      </section>

      <div className={selected ? "rr-cols" : "rr-main"}>
        <section className="hc-card" aria-labelledby="or-list-h">
          <div className="hc-card-h">
            <h2 id="or-list-h">Risks</h2>
            <p aria-live="polite">
              {shown.length} of {risks.length} shown
            </p>
          </div>
          <div className="hc-card-b">
            <div className="hc-toolbar">
              <label className="rr-field">
                Status
                <select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">Any status</option>
                  {STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {WORD(value)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rr-field">
                Severity
                <select aria-label="Filter by severity" value={severity} onChange={(event) => setSeverity(event.target.value)}>
                  <option value="">Any severity</option>
                  {SEVERITIES.map((value) => (
                    <option key={value} value={value}>
                      {WORD(value)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rr-field">
                Owner
                <select aria-label="Filter by owner" value={owner} onChange={(event) => setOwner(event.target.value)}>
                  <option value="">Any owner</option>
                  <option value={NO_OWNER}>Unassigned</option>
                  {rowOwners.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {filtering && (
                <button
                  type="button"
                  className="hc-btn"
                  onClick={() => {
                    setCard("all");
                    setStatus("");
                    setSeverity("");
                    setOwner("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="hc-empty hc-card-b">
              {risks.length === 0 ? "No Organization Risks. An Organization-level Nonconformity opens one." : "No Organization Risks match these filters."}
            </p>
          ) : (
            <div className="rr-tablewrap">
              <table className="rr-table">
                <thead>
                  <tr>
                    <th>Risk</th>
                    <th>Control</th>
                    <th>Severity</th>
                    <th>Likelihood</th>
                    <th>Status</th>
                    <th>Owner</th>
                    <th>Deadline</th>
                    <th>Opened</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((risk) => (
                    <tr key={risk.id} aria-current={selectedId === risk.id ? "true" : undefined}>
                      <td>
                        <button type="button" id={`or-pick-${risk.id}`} className="rr-pick" onClick={() => setSelectedId(risk.id)}>
                          {risk.title}
                        </button>
                      </td>
                      <td>{risk.controlCode ?? <span className="muted">None</span>}</td>
                      <td>{WORD(risk.severity)}</td>
                      <td>{WORD(risk.likelihood)}</td>
                      <td>
                        <StatusChip tone={riskStatusTone(risk.status)}>{WORD(risk.status)}</StatusChip>
                      </td>
                      <td>{risk.owner ? risk.owner.name : <span className="muted">Unassigned</span>}</td>
                      <td className="muted rr-date">{day(risk.deadline) || "None"}</td>
                      <td className="muted rr-date">{day(risk.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selected && (
          <section className="hc-card rr-detail" aria-labelledby="or-detail-h">
            <div className="hc-card-h">
              <h2 id="or-detail-h" ref={headingRef} tabIndex={-1}>{canManage ? "Manage the Risk" : "Risk"}</h2>
              <button
                type="button"
                className="hc-btn"
                onClick={() => {
                  // Back to the row it was opened from.
                  document.getElementById(`or-pick-${selected.id}`)?.focus();
                  setSelectedId(null);
                }}
              >
                Close
              </button>
            </div>
            <ul className="hc-card-b">
              <RiskRow
                // Keyed, so what is typed about one Risk never carries over to another.
                key={selected.id}
                risk={selected}
                patchUrl={`/api/risks/${selected.id}`}
                canManageStatus={canManage}
                canOpenCheckUp={canOpenCheckUp}
                canOpenCorrectiveAction={canOpenCorrectiveAction}
                owners={canManage ? owners : undefined}
                ratingsUrl={`/api/risks/${selected.id}/ratings`}
                canRate={canManage}
                onUpdated={(updated) => setRisks((previous) => previous.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)))}
              />
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
