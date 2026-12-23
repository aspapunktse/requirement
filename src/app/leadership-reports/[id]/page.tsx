import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { ACTIVE_USER } from "@/lib/active-user";
import { listLeadershipReports, loadLeadershipReport } from "@/lib/leadership-reports";
import { ReportPicker } from "@/components/LeadershipReportPicker";
import { ReportSheet, scopeKindLabel } from "@/components/LeadershipReportSheet";
import { ReportSide } from "@/components/LeadershipReportSide";
import { monthLabel } from "@/lib/leadership-report-rules";
import { accessState } from "@/components/access/access-state";

/**
 * One Leadership Report as one page (#642, #643, #644; design A of #641): live figures and commentary forms for a draft, the stored copy for
 * an approved one. The owner approves and shares it, a reader it was shared with only reads it and can export the PDF.
 */
export default async function LeadershipReportPage({ params }: PageProps<"/leadership-reports/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "leadership-report", state: "no-user" });

  const result = await loadLeadershipReport(user, id);
  if (result.kind === "not-found") return accessState({ page: "leadership-report", state: "missing", user, path: `/leadership-reports/${id}`, thing: "Leadership Report", back: { href: "/leadership-reports", label: "Leadership Reports" } });
  if (result.kind === "forbidden") return accessState({ page: "leadership-report", state: "role", user, path: `/leadership-reports/${id}`, text: "Only an Admin, the scope's Business Risk Owner or the Boundary Owner can open this Leadership Report.", back: { href: "/leadership-reports", label: "Leadership Reports" } });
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
