import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { ACTIVE_USER } from "@/lib/active-user";
import { loadLeadershipReport } from "@/lib/leadership-reports";
import { ApproveButton, SharePanel } from "@/components/LeadershipReportApproval";
import { CommentaryForm, ReportingDateForm } from "@/components/LeadershipReportDraftEditor";

/** One Leadership Report (#642): live figures and commentary forms for a draft, the stored copy for a approved (frozen) one; the owner approves and shares it, a reader it was shared with only reads it (#643). The fuller design is #644. */
export default async function LeadershipReportPage({ params }: PageProps<"/leadership-reports/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const result = await loadLeadershipReport(user, id);
  if (result.kind === "not-found") return <p className="p-6 text-rg-muted">Leadership Report not found.</p>;
  if (result.kind === "forbidden") return <p className="p-6 text-rg-muted">Only an Admin, the scope&apos;s Business Risk Owner or the Boundary Owner can open this Leadership Report.</p>;
  const { report } = result;
  const frozen = report.frozenAt !== null;
  const manages = report.access === "manage";
  const candidates = manages && frozen ? await prisma.user.findMany({ where: ACTIVE_USER, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }) : [];

  return (
    <div className="mx-auto max-w-2xl p-6">
      <p className="mb-2 text-sm">
        <Link href="/leadership-reports" className="underline">
          Leadership Reports
        </Link>
      </p>
      <h1 className="mb-1 text-2xl">
        {frozen ? (report.frozenScopeName ?? report.scope.name) : report.scope.name} — {report.month}
      </h1>
      <p className="mb-4 text-sm text-rg-muted">
        {report.scope.kind === "BUSINESS_UNIT" ? "Business Unit" : "Compliance Boundary"} · {frozen ? `Approved${report.approvedByName ? ` by ${report.approvedByName}` : ""}, figures as of ${report.reportingDate}` : `Draft: live figures as of ${report.reportingDate}`}
      </p>
      {!frozen && <ReportingDateForm reportId={report.id} reportingDate={report.reportingDate} month={report.month} />}
      {!frozen && <ApproveButton reportId={report.id} />}
      <div className="mt-4 flex flex-col gap-4">
        {report.measures.map((measure) => (
          <section key={measure.key} className="rounded border border-rg-line p-3">
            <h2 className="text-base">{measure.label}</h2>
            <p className="mb-2 text-xs text-rg-muted">{measure.definition}</p>
            {measure.lines.length === 0 ? (
              <p className="text-sm text-rg-muted">No figures: nothing was recorded for this scope as of the reporting date.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {measure.lines.map((line) => (
                  <li key={line.label}>
                    {line.label}: <strong>{line.value === null ? "—" : `${line.value}%`}</strong> ({line.numerator} of {line.denominator})
                    {line.trend && (
                      <span className="block text-xs text-rg-muted">
                        Trend: {line.trend.map((point) => `${point.asked.slice(0, 7)} ${point.value === null ? "—" : `${point.value}%`}`).join(" · ")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {frozen ? (
              <p className="mt-2 text-sm">{measure.commentary ?? <span className="text-rg-muted">No commentary.</span>}</p>
            ) : (
              <CommentaryForm reportId={report.id} measureKey={measure.key} label={measure.label} commentary={measure.commentary} />
            )}
          </section>
        ))}
      </div>
      {manages && frozen && <SharePanel reportId={report.id} shares={report.shares} candidates={candidates} />}
    </div>
  );
}
