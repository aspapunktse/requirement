import { formatDay } from "@/lib/format";
import { monthLabel } from "@/lib/leadership-report-rules";
import type { ReportDetail } from "@/lib/leadership-reports";
import { AutoPrint } from "./AutoPrint";
import "../../print.css";

/**
 * An approved Leadership Report as a document for the print dialog (#644): a cover with the scope, the month, the reporting date and who
 * approved it, then each measure with its definition, figures and commentary. Everything comes from the stored (frozen) report; nothing
 * is recomputed, and the people it was shared with are not on it. Plain black on white, A4 (`print.css`). The print dialog opens on load.
 */
export function PrintLeadershipReport({ report, organizationName }: { report: ReportDetail; organizationName: string | null }) {
  const name = report.frozenScopeName ?? report.scope.name;
  const kind = report.scope.kind === "BUSINESS_UNIT" ? "Business Unit" : "Compliance Boundary";
  return (
    <main className="lr-print">
      <AutoPrint />
      <header className="lr-cover">
        <h1>Leadership Report</h1>
        <p className="lr-faint">
          {name}, {monthLabel(report.month)}
        </p>
        <dl>
          {organizationName && (
            <>
              <dt>Organization</dt>
              <dd>{organizationName}</dd>
            </>
          )}
          <dt>{kind}</dt>
          <dd>{name}</dd>
          <dt>Reporting month</dt>
          <dd>{monthLabel(report.month)}</dd>
          <dt>Reporting date</dt>
          <dd>{formatDay(`${report.reportingDate}T00:00:00.000Z`)}</dd>
          <dt>Approved</dt>
          <dd>
            {formatDay(report.frozenAt!)}
            {report.approvedByName ? ` by ${report.approvedByName}` : ""}
          </dd>
        </dl>
        <p className="lr-note">Frozen at approval: the figures, definitions and commentary below don&apos;t change afterwards. Aggregates only; no individual records.</p>
      </header>

      {report.measures.map((measure) => (
        <section key={measure.key} className="lr-measure" aria-label={measure.label}>
          <h2>{measure.label}</h2>
          <p className="lr-faint">{measure.definition}</p>
          {measure.lines.length === 0 ? (
            <p>No figures: nothing was recorded for this scope as of the reporting date.</p>
          ) : (
            <table className="lr-table">
              <thead>
                <tr>
                  <th scope="col">Figure</th>
                  <th scope="col">Value</th>
                  <th scope="col">Numerator of denominator</th>
                  {measure.lines.some((line) => line.trend) && <th scope="col">Trend</th>}
                </tr>
              </thead>
              <tbody>
                {measure.lines.map((line) => (
                  <tr key={line.label}>
                    <td>{line.label}</td>
                    <td>
                      <strong>{line.value === null ? "—" : `${line.value}%`}</strong>
                    </td>
                    <td>
                      {line.numerator} of {line.denominator}
                    </td>
                    {measure.lines.some((other) => other.trend) && (
                      <td>{line.trend ? line.trend.map((point) => `${point.asked.slice(0, 7)} ${point.value === null ? "—" : `${point.value}%`}`).join(", ") : ""}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="lr-faint">As of {formatDay(`${measure.asOf}T00:00:00.000Z`)}.</p>
          {measure.commentary ? <p className="lr-commentary">{measure.commentary}</p> : <p className="lr-faint">No commentary was written.</p>}
        </section>
      ))}
    </main>
  );
}
