"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import { monthLabel } from "@/lib/leadership-report-rules";
import type { AreaView } from "@/lib/leadership-report-area";

type Loaded = { key: string; view: AreaView | null; error: string | null };

/**
 * The Business Area view (#644, from design C of #641): pick a Business Area and a month and see every Business Unit in it with its
 * report (approved, draft or missing), and one total over the approved reports, each System counted once. Read from
 * `GET /api/leadership-reports/business-areas/[id]`; shows a loading state while it waits and the server's message when it fails.
 */
export function AreaView({ areas, defaultMonth }: { areas: { id: string; name: string }[]; defaultMonth: string }) {
  const [areaId, setAreaId] = useState(areas[0]?.id ?? "");
  const [month, setMonth] = useState(defaultMonth);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${areaId}|${month}`;
  const valid = areaId !== "" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

  useEffect(() => {
    if (!valid) return;
    let current = true;
    fetch(`/api/leadership-reports/business-areas/${areaId}?month=${month}`)
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!current) return;
        if (!response.ok) setLoaded({ key, view: null, error: body.error ?? "Could not load the Business Area" });
        else setLoaded({ key, view: body.view as AreaView, error: null });
      })
      .catch(() => current && setLoaded({ key, view: null, error: "Could not load the Business Area" }));
    return () => {
      current = false;
    };
  }, [areaId, month, key, valid]);

  const result = loaded?.key === key ? loaded : null;
  const view = result?.view ?? null;
  const approved = view?.units.filter((unit) => unit.report?.status === "approved").length ?? 0;
  return (
    <div className="lr-stack">
      <div className="lr-picker">
        <label className="lr-field">
          Business Area
          <select value={areaId} onChange={(event) => setAreaId(event.target.value)}>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </label>
        <label className="lr-field">
          Reporting month
          <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
        </label>
      </div>
      {!valid ? (
        <p className="hc-empty">Choose a Business Area and a month.</p>
      ) : result === null ? (
        <div className="lr-skeleton" role="status" aria-label="Loading the Business Area">
          Loading…
        </div>
      ) : result.error !== null ? (
        <p role="alert" className="lr-note bad">
          {result.error}
        </p>
      ) : (
        view && (
          <>
            <section className="hc-stats" aria-label="This month in the Business Area">
              <div className="hc-card hc-stat">
                <span className="k">Business Units</span>
                <span className="v">{view.units.length}</span>
              </div>
              <div className="hc-card hc-stat ok">
                <span className="k">Approved</span>
                <span className="v">{approved}</span>
              </div>
              <div className="hc-card hc-stat warn">
                <span className="k">Missing or draft</span>
                <span className="v">{view.units.length - approved}</span>
              </div>
              <div className="hc-card hc-stat">
                <span className="k">Systems counted</span>
                <span className="v">{view.total?.systems ?? "—"}</span>
              </div>
            </section>
            <section className="hc-card" aria-labelledby="lr-area-units-h">
              <div className="hc-card-h">
                <h2 id="lr-area-units-h">
                  {view.area.name}, {monthLabel(view.month)}
                </h2>
                <p>The report of each Business Unit</p>
              </div>
              {view.units.length === 0 ? (
                <p className="hc-empty hc-card-b">This Business Area has no Business Units.</p>
              ) : (
                <div className="lr-tablewrap">
                  <table className="lr-table">
                    <thead>
                      <tr>
                        <th>Business Unit</th>
                        <th>Report</th>
                        <th>Reporting date</th>
                        <th>Approved by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.units.map((unit) => (
                        <tr key={unit.businessUnit.id} className={unit.report ? undefined : "missing"}>
                          <td>{unit.report ? <Link href={`/leadership-reports/${unit.report.id}`}>{unit.businessUnit.name}</Link> : unit.businessUnit.name}</td>
                          <td>
                            {unit.report === null ? <StatusChip tone="warn">Missing</StatusChip> : unit.report.status === "approved" ? <StatusChip tone="success">Approved</StatusChip> : <StatusChip tone="neutral">Draft</StatusChip>}
                          </td>
                          <td>{unit.report ? formatDay(`${unit.report.reportingDate}T00:00:00.000Z`) : "—"}</td>
                          <td>{unit.report?.approvedByName ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <section className="hc-card" aria-labelledby="lr-area-total-h">
              <div className="hc-card-h">
                <h2 id="lr-area-total-h">Total for the Business Area</h2>
                <p>{view.total ? `${view.total.approvedReports} approved ${view.total.approvedReports === 1 ? "report" : "reports"}` : "No approved report"}</p>
              </div>
              <div className="hc-card-b lr-stack">
                {view.total === null ? (
                  <p className="hc-empty">No Business Unit in this area has an approved report for the month, so there is no total yet. Drafts and missing reports are not counted.</p>
                ) : (
                  <>
                    <p className="lr-muted">
                      Built from the approved (frozen) reports only. {view.units.length - approved > 0 ? `${view.units.length - approved} of ${view.units.length} Business Units have no approved report and are not in it. ` : ""}
                      {view.total.mayCountSystemTwice ? "" : "A System that declares several of the area’s Business Units is counted once."}
                    </p>
                    {view.total.mayCountSystemTwice && (
                      <p role="note" className="lr-note warn">
                        <b>May count a System twice.</b> At least one of these reports was approved before the figures kept each System’s share, so this total adds up the units’ totals. A System that declares more than one of the area’s Business Units may be counted in each.
                      </p>
                    )}
                    <div className="lr-tablewrap">
                      <table className="lr-table">
                        <thead>
                          <tr>
                            <th>Measure</th>
                            <th>Figure</th>
                            <th>Value</th>
                            <th>Of</th>
                          </tr>
                        </thead>
                        <tbody>
                          {view.total.measures.flatMap((measure) =>
                            measure.lines.length === 0
                              ? [
                                  <tr key={measure.key}>
                                    <td>{measure.label}</td>
                                    <td className="lr-muted" colSpan={3}>
                                      No figures
                                    </td>
                                  </tr>,
                                ]
                              : measure.lines.map((line, index) => (
                                  <tr key={`${measure.key}:${index}`}>
                                    <td>{measure.label}</td>
                                    <td>{line.label}</td>
                                    <td>
                                      <b>{line.value === null ? "—" : `${line.value}%`}</b>
                                    </td>
                                    <td>
                                      {line.numerator} of {line.denominator}
                                    </td>
                                  </tr>
                                )),
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
