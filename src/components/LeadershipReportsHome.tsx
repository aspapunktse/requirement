"use client";

import { useState } from "react";
import Link from "next/link";
import { monthLabel } from "@/lib/leadership-report-rules";
import type { ReportSummary } from "@/lib/leadership-reports";
import { AreaView } from "@/components/LeadershipReportAreaView";
import { LeadershipReportCreateForm, type ScopeOption } from "@/components/LeadershipReportCreateForm";
import { ReportPicker } from "@/components/LeadershipReportPicker";
import { scopeKindLabel } from "@/components/LeadershipReportSheet";
import "@/app/home/home.css";
import "@/app/leadership-reports/leadership-reports.css";

/**
 * The Leadership Reports page (#644): the hero, then the reports you may open (the picker of design A, one month per link), the form
 * that starts a draft, and the reports shared with you. A Business Risk Owner with a Business Area, and an Admin, also get the Business
 * Area tab (design C): the area's Business Units for one month and one total.
 */
export function LeadershipReportsHome({
  reports,
  businessUnits,
  boundaries,
  areas,
  defaultMonth,
}: {
  reports: ReportSummary[];
  businessUnits: ScopeOption[];
  boundaries: ScopeOption[];
  areas: { id: string; name: string }[];
  defaultMonth: string;
}) {
  const [tab, setTab] = useState<"reports" | "area">("reports");
  const managed = reports.filter((report) => report.access === "manage");
  const shared = reports.filter((report) => report.access === "shared");
  const drafts = managed.filter((report) => report.frozenAt === null).length;
  return (
    <div className="hc lr">
      <section className="hc-hero" aria-labelledby="lr-title">
        <div>
          <span className="hc-eyebrow">Boundaries · Leadership reports</span>
          <h1 id="lr-title">Leadership reports</h1>
          <p className="hc-lede">
            One report each month for a Business Unit or a Compliance Boundary. Its Business Risk Owner or Boundary Owner writes the commentary and approves it; from then on the values, labels and commentary are frozen. Leaders read the frozen page and can export it as a PDF.
          </p>
          <p className="hc-chips">
            <span className="lr-tag">{managed.length} yours</span>
            {drafts > 0 && <span className="lr-tag draft">{drafts} to approve</span>}
            {shared.length > 0 && <span className="lr-tag">{shared.length} shared with you</span>}
          </p>
        </div>
      </section>

      <section className="hc-card">
        {areas.length > 0 && (
          <div className="hc-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "reports"} onClick={() => setTab("reports")}>
              Reports
            </button>
            <button type="button" role="tab" aria-selected={tab === "area"} onClick={() => setTab("area")}>
              Business Area
            </button>
          </div>
        )}
        <div className="hc-card-b" role="tabpanel">
          {tab === "area" && areas.length > 0 ? (
            <AreaView areas={areas} defaultMonth={defaultMonth} />
          ) : (
            <div className="lr-stack">
              <ReportPicker reports={managed} />
              <LeadershipReportCreateForm businessUnits={businessUnits} boundaries={boundaries} defaultMonth={defaultMonth} />
            </div>
          )}
        </div>
      </section>

      {tab === "reports" && shared.length > 0 && (
        <section className="hc-card" aria-labelledby="lr-shared-h">
          <div className="hc-card-h">
            <h2 id="lr-shared-h">Shared with you</h2>
            <p>Approved reports you can read</p>
          </div>
          <ul className="hc-card-b lr-stack" style={{ listStyle: "none", margin: 0 }}>
            {shared.map((report) => (
              <li key={report.id}>
                <Link href={`/leadership-reports/${report.id}`} className="lr-link">
                  {report.scope.name}, {monthLabel(report.month)}
                </Link>{" "}
                <span className="lr-muted">
                  {scopeKindLabel(report.scope.kind)}, approved, as of {report.reportingDate}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
