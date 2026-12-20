import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { ACTIVE_USER } from "@/lib/active-user";
import { listLeadershipReports, loadLeadershipReport } from "@/lib/leadership-reports";
import { ReportPicker } from "@/components/LeadershipReportPicker";
import { ReportSheet, scopeKindLabel } from "@/components/LeadershipReportSheet";
import { ReportSide } from "@/components/LeadershipReportSide";
import { monthLabel } from "@/lib/leadership-report-rules";

/**
 * One Leadership Report as one page (#642, #643, #644; design A of #641): live figures and commentary forms for a draft, the stored copy for
 * an approved one. The owner approves and shares it, a reader it was shared with only reads it and can export the PDF.
 */
export default async function LeadershipReportPage({ params }: PageProps<"/leadership-reports/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const result = await loadLeadershipReport(user, id);
  if (result.kind === "not-found") return <p className="p-6 text-rg-muted">Leadership Report not found.</p>;
  if (result.kind === "forbidden") return <p className="p-6 text-rg-muted">Only an Admin, the scope&apos;s Business Risk Owner or the Boundary Owner can open this Leadership Report.</p>;
  const { report } = result;
  const manages = report.access === "manage";
  const [reports, candidates] = await Promise.all([
    listLeadershipReports(user),
    manages && report.frozenAt !== null ? prisma.user.findMany({ where: ACTIVE_USER, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }) : [],
  ]);

  return (
    <div className="hc lr">
      <section className="hc-hero" aria-labelledby="lr-title">
        <div>
          <span className="hc-eyebrow">Boundaries · Leadership reports</span>
          <h1 id="lr-title">
            {report.frozenAt ? (report.frozenScopeName ?? report.scope.name) : report.scope.name}, {monthLabel(report.month)}
          </h1>
          <p className="hc-lede">
            {scopeKindLabel(report.scope.kind)} · {report.frozenAt ? "Approved and frozen." : "A draft: the owner writes the commentary and approves it."}{" "}
            <Link href="/leadership-reports" className="lr-link">
              All Leadership Reports
            </Link>
          </p>
        </div>
      </section>
      <div className="hc-card">
        <div className="hc-card-b">
          <ReportPicker reports={reports} selectedId={report.id} />
        </div>
      </div>
      <div className="lr-cols">
        <section className="hc-card" aria-labelledby="lr-sheet-h">
          <div className="hc-card-b">
            <ReportSheet report={report} />
          </div>
        </section>
        <ReportSide report={report} candidates={candidates} />
      </div>
    </div>
  );
}
