import { formatDay } from "@/lib/format";
import type { ReportDetail } from "@/lib/leadership-reports";
import { monthLabel, type MeasureLine, type TrendPoint } from "@/lib/leadership-report-rules";
import { CommentaryForm, ReportingDateForm } from "@/components/LeadershipReportDraftEditor";
import "@/app/home/home.css";
import "@/app/leadership-reports/leadership-reports.css";

type Measure = ReportDetail["measures"][number];

/** The scope's kind, in the words the app uses. */
export const scopeKindLabel = (kind: "BUSINESS_UNIT" | "BOUNDARY") => (kind === "BUSINESS_UNIT" ? "Business Unit" : "Compliance Boundary");

const tone = (value: number | null) => (value === null ? "" : value >= 80 ? "ok" : value >= 60 ? "warn" : "bad");

/** The compliance trend as a line over the months that have a figure; a month with none is a gap, said in words in the label. */
export function TrendChart({ trend, label }: { trend: TrendPoint[]; label: string }) {
  const known = trend.map((point, index) => ({ index, value: point.value })).filter((point): point is { index: number; value: number } => point.value !== null);
  if (known.length < 2) return null;
  const w = 300;
  const h = 84;
  const left = 26;
  const top = 8;
  const bottom = 16;
  const pw = w - left - 6;
  const ph = h - top - bottom;
  const lo = Math.max(0, Math.floor((Math.min(...known.map((p) => p.value)) - 5) / 10) * 10);
  const hi = Math.min(100, Math.ceil((Math.max(...known.map((p) => p.value)) + 2) / 10) * 10);
  const x = (i: number) => left + (pw * i) / (trend.length - 1);
  const y = (v: number) => top + ph * (1 - (v - lo) / (hi - lo || 1));
  const last = known[known.length - 1];
  return (
    <svg className="lr-trend" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label}, ${trend[0].asked.slice(0, 7)} to ${trend[trend.length - 1].asked.slice(0, 7)}: ${trend.map((p) => (p.value === null ? "no figure" : `${p.value}%`)).join(", ")}`}>
      {[lo, (lo + hi) / 2, hi].map((g) => (
        <g key={g}>
          <line className="gl" x1={left} x2={w - 6} y1={y(g)} y2={y(g)} />
          <text x={left - 4} y={y(g) + 3} textAnchor="end">
            {g}
          </text>
        </g>
      ))}
      <polyline className="ln" points={known.map((p) => `${x(p.index).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")} />
      <circle className="dt" cx={x(last.index).toFixed(1)} cy={y(last.value).toFixed(1)} r={3.2} />
      <text x={left} y={h - 3}>{trend[0].asked.slice(0, 7)}</text>
      <text x={w - 6} y={h - 3} textAnchor="end">{trend[trend.length - 1].asked.slice(0, 7)}</text>
    </svg>
  );
}

/** How the headline moved since the month before it, from the trend's last two points. */
function Delta({ trend }: { trend: TrendPoint[] }) {
  const now = trend[trend.length - 1]?.value ?? null;
  const before = trend[trend.length - 2]?.value ?? null;
  if (now === null || before === null) return null;
  const diff = Math.round((now - before) * 10) / 10;
  if (diff === 0) return <span className="lr-delta">no change since last month</span>;
  return (
    <span className={`lr-delta ${diff > 0 ? "up" : "down"}`}>
      {diff > 0 ? "+" : "−"}
      {Math.abs(diff)} pt since last month
    </span>
  );
}

function Line({ line, compliance }: { line: MeasureLine; compliance: boolean }) {
  const value = line.value === null ? "—" : `${line.value}%`;
  if (compliance) {
    return (
      <div className="lr-fw">
        <div>
          <div className="nm">{line.label}</div>
          <div className="lr-muted">
            {line.numerator} of {line.denominator} applicable Requirements Met
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <span className={`lr-big ${tone(line.value)}`}>{value}</span>
          <br />
          {line.trend && <Delta trend={line.trend} />}
        </div>
        {line.trend && <TrendChart trend={line.trend} label={`Compliance Percentage, ${line.label}`} />}
      </div>
    );
  }
  return (
    <div>
      <span className="lr-big">{value}</span>
      <div className="lr-sub">
        {line.label}: {line.numerator} of {line.denominator}
      </div>
    </div>
  );
}

/**
 * One measure of the sheet: its figures (value, numerator over denominator, the trend for compliance), the definition and reporting date in a
 * disclosure, and the commentary: a form while the report is a draft the viewer may write, the owner's words otherwise.
 */
export function MeasureCard({ measure, reportId, frozen, editable }: { measure: Measure; reportId: string; frozen: boolean; editable: boolean }) {
  const compliance = measure.key === "COMPLIANCE_PERCENTAGE";
  return (
    <article className="lr-ms" data-measure={measure.key}>
      <header>
        <h3>{measure.label}</h3>
        {frozen && <span className="lr-tag">Frozen</span>}
      </header>
      {measure.lines.length === 0 ? (
        <p className="lr-sub">No figures: nothing was recorded for this scope as of the reporting date.</p>
      ) : (
        measure.lines.map((line) => <Line key={line.label} line={line} compliance={compliance} />)
      )}
      {editable ? (
        <CommentaryForm reportId={reportId} measureKey={measure.key} label={measure.label} commentary={measure.commentary} />
      ) : measure.commentary ? (
        <div className="lr-quote">{measure.commentary}</div>
      ) : (
        <p className="lr-sub">No commentary was written.</p>
      )}
      <details className="lr-def">
        <summary>Definition and reporting date</summary>
        <p>{measure.definition}</p>
        <p>
          <b>Reporting date.</b> {formatDay(`${measure.asOf}T00:00:00.000Z`)}
          {frozen ? ", frozen at approval" : ", figures can still change until approval"}.
        </p>
      </details>
    </article>
  );
}

/**
 * The report as one page (#644, design A of #641): the page the owner prepares, the leaders read and the PDF is made from. A draft shows
 * live figures with a reporting date and commentary forms for whoever manages the scope; an approved report shows the stored copy, read-only.
 */
export function ReportSheet({ report }: { report: ReportDetail }) {
  const frozen = report.frozenAt !== null;
  const editable = !frozen && report.access === "manage";
  const name = frozen ? (report.frozenScopeName ?? report.scope.name) : report.scope.name;
  return (
    <div className="lr-sheet">
      <div className="lr-sheet-h">
        <h2 id="lr-sheet-h">
          {name}, {monthLabel(report.month)}
        </h2>
        <div className="lr-meta">
          <span>{scopeKindLabel(report.scope.kind)}</span>
          <span>
            Reporting date <b>{formatDay(`${report.reportingDate}T00:00:00.000Z`)}</b>
          </span>
          {frozen && report.approvedByName && (
            <span>
              Approved by <b>{report.approvedByName}</b>
            </span>
          )}
        </div>
      </div>
      {frozen ? (
        <div className="lr-note ok">
          <b>Frozen.</b> {report.approvedByName ? `${report.approvedByName} approved` : "This report was approved"} on {formatDay(report.frozenAt!)}. Its values, labels and commentary don&apos;t change after that, even when the records behind them do.
          {name !== report.scope.name ? ` It keeps the name “${name}” the ${scopeKindLabel(report.scope.kind)} had then.` : ""}
        </div>
      ) : (
        <div className="lr-note warn">
          <b>Draft.</b> The figures are live, as of the reporting date, and can still change. At approval the values, labels and commentary freeze.
        </div>
      )}
      {editable && <ReportingDateForm reportId={report.id} reportingDate={report.reportingDate} month={report.month} />}
      <div className="lr-mgrid">
        {report.measures.map((measure) => (
          <MeasureCard key={measure.key} measure={measure} reportId={report.id} frozen={frozen} editable={editable} />
        ))}
      </div>
      {report.access === "shared" && <p className="lr-muted">You see the frozen aggregates and the commentary, not the records behind them.</p>}
    </div>
  );
}
