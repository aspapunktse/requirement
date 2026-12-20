"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { monthLabel } from "@/lib/leadership-report-rules";
import type { ReportSummary } from "@/lib/leadership-reports";
import { scopeKindLabel } from "@/components/LeadershipReportSheet";

const scopeKey = (report: ReportSummary) => `${report.scope.kind}:${report.scope.id}`;

/**
 * The top of the report page (#644, design A): pick the Business Unit or Compliance Boundary, then the month. Each month is a link to that
 * report, marked Frozen (approved) or Draft. `selectedId` is the report on the page below, if any.
 */
export function ReportPicker({ reports, selectedId }: { reports: ReportSummary[]; selectedId?: string }) {
  const router = useRouter();
  if (reports.length === 0) return <p className="hc-empty">There are no Leadership Reports for you yet.</p>;
  const selected = reports.find((report) => report.id === selectedId) ?? null;
  const currentKey = selected ? scopeKey(selected) : scopeKey(reports[0]);
  const scopes = new Map<string, ReportSummary>();
  for (const report of reports) if (!scopes.has(scopeKey(report))) scopes.set(scopeKey(report), report);
  const months = reports.filter((report) => scopeKey(report) === currentKey).sort((a, b) => b.month.localeCompare(a.month));
  return (
    <div className="lr-picker">
      <label className="lr-field">
        Business Unit or Compliance Boundary
        <select
          value={currentKey}
          onChange={(event) => {
            const first = reports.filter((report) => scopeKey(report) === event.target.value).sort((a, b) => b.month.localeCompare(a.month))[0];
            if (first) router.push(`/leadership-reports/${first.id}`);
          }}
        >
          {[...scopes.entries()].map(([key, report]) => (
            <option key={key} value={key}>
              {report.scope.name} ({scopeKindLabel(report.scope.kind)})
            </option>
          ))}
        </select>
      </label>
      <div className="lr-months" role="group" aria-label="Month">
        {months.map((report) => (
          <Link key={report.id} href={`/leadership-reports/${report.id}`} className="lr-month" aria-current={report.id === selectedId ? "page" : undefined}>
            {monthLabel(report.month)}
            <span className={`lr-tag${report.frozenAt ? "" : " draft"}`}>{report.frozenAt ? "Frozen" : "Draft"}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
