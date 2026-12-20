import Link from "next/link";
import { formatDay } from "@/lib/format";
import type { ReportDetail } from "@/lib/leadership-reports";
import { ApproveButton, SharePanel, type ShareUser } from "@/components/LeadershipReportApproval";
import { scopeKindLabel } from "@/components/LeadershipReportSheet";
import { buttonClassName } from "@/components/ui/Button";

/** The print view of an approved report: the browser saves it as a PDF (#644). */
export function ExportPdfLink({ reportId }: { reportId: string }) {
  return (
    <Link href={`/leadership-reports/${reportId}/print`} target="_blank" className={buttonClassName("primary")}>
      Export PDF
    </Link>
  );
}

/** What happened to the report, from the records it holds: created, approved, shared. Only a manager sees who it was shared with. */
export function reportHistory(report: ReportDetail): { what: string; who: string | null; on: string }[] {
  const events = [{ what: "Draft created", who: null as string | null, on: report.createdAt }];
  if (report.frozenAt) events.push({ what: "Approved and frozen", who: report.approvedByName, on: report.frozenAt });
  for (const share of report.shares) events.push({ what: `Shared with ${share.name}`, who: share.sharedByName, on: share.sharedAt });
  return events.sort((a, b) => b.on.localeCompare(a.on));
}

/**
 * The panel beside the sheet: approval (the owner approves a draft; an approved report says who approved it and when), sharing (the
 * owner shares an approved report; a reader sees nothing of the share list), the PDF export (approved reports only) and the history.
 */
export function ReportSide({ report, candidates }: { report: ReportDetail; candidates: ShareUser[] }) {
  const frozen = report.frozenAt !== null;
  const manages = report.access === "manage";
  const history = reportHistory(report);
  return (
    <aside className="lr-stack lr-side" aria-label="Approval, sharing and export">
      <section className="hc-card" aria-labelledby="lr-approval-h">
        <div className="hc-card-h">
          <h2 id="lr-approval-h">Approval</h2>
          <p>{scopeKindLabel(report.scope.kind)}</p>
        </div>
        <div className="hc-card-b lr-stack">
          {frozen ? (
            <div className="lr-apv">
              <h3>Approved and frozen</h3>
              <dl className="lr-kv">
                <dt>Approved by</dt>
                <dd>{report.approvedByName ?? "Unknown"}</dd>
                <dt>Approved on</dt>
                <dd>{formatDay(report.frozenAt!)}</dd>
                <dt>Reporting date</dt>
                <dd>{formatDay(`${report.reportingDate}T00:00:00.000Z`)}</dd>
              </dl>
            </div>
          ) : (
            <div className="lr-apv">
              <h3>Approve and freeze</h3>
              <ul>
                <li>The {report.measures.length} measures, with their values and denominators, as of {formatDay(`${report.reportingDate}T00:00:00.000Z`)}</li>
                <li>The labels, including the name “{report.scope.name}”</li>
                <li>Your commentary on each measure</li>
              </ul>
              <ApproveButton reportId={report.id} />
            </div>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="lr-share-h">
        <div className="hc-card-h">
          <h2 id="lr-share-h">Share and export</h2>
        </div>
        <div className="hc-card-b lr-stack">
          {frozen && manages && <SharePanel reportId={report.id} shares={report.shares} candidates={candidates} />}
          {!frozen && <p className="lr-muted">A report can be shared and exported once it is approved and frozen.</p>}
          {frozen && !manages && <p className="lr-muted">This report was shared with you. You can read it and export it, and nothing else.</p>}
          {frozen ? (
            <div className="lr-row">
              <ExportPdfLink reportId={report.id} />
            </div>
          ) : (
            <div className="lr-row">
              <button type="button" className={buttonClassName("primary")} disabled title="Only the frozen report can be exported">
                Export PDF
              </button>
              <span className="lr-muted">Available after approval</span>
            </div>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="lr-history-h">
        <div className="hc-card-h">
          <h2 id="lr-history-h">History</h2>
        </div>
        <div className="hc-card-b">
          <ol className="lr-tl">
            {history.map((event) => (
              <li key={`${event.what}-${event.on}`}>
                <b>{event.what}</b>
                <div className="when">
                  {event.who ? `${event.who} · ` : ""}
                  {formatDay(event.on)}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </aside>
  );
}
