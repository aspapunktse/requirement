import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { listLeadershipReports } from "@/lib/leadership-reports";
import { LeadershipReportCreateForm } from "@/components/LeadershipReportCreateForm";

/** The Leadership Reports the acting user may write, and the form that starts one (#642). The fuller design is #644. */
export default async function LeadershipReportsPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const all = await listLeadershipReports(user);
  const reports = all.filter((report) => report.access === "manage");
  const sharedWithYou = all.filter((report) => report.access === "shared");
  const unitIds = user.role === "ADMIN" ? undefined : user.role === "BUSINESS_RISK_OWNER" ? (await getAssignedScope(user.id)).businessUnitIds : [];
  const [units, boundaries] = await Promise.all([
    unitIds !== undefined && unitIds.length === 0 ? [] : prisma.businessUnit.findMany({ where: unitIds ? { id: { in: unitIds } } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.complianceBoundary.findMany({ where: { retiredAt: null, ...(user.role === "ADMIN" ? {} : { boundaryOwnerId: user.id }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const now = new Date();
  const defaultMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-1 text-2xl">Leadership Reports</h1>
      <p className="mb-4 text-sm text-rg-muted">
        A monthly report on one Business Unit or Compliance Boundary. A draft shows live figures as of its reporting date; the Business Risk Owner, the Boundary Owner or an Admin writes the commentary.
      </p>
      {reports.length === 0 ? (
        <p className="mb-4 text-sm text-rg-muted">There are no Leadership Reports for you yet.</p>
      ) : (
        <ul className="mb-6 flex flex-col gap-2">
          {reports.map((report) => (
            <li key={report.id} className="rounded border border-rg-line p-3 text-sm">
              <Link href={`/leadership-reports/${report.id}`} className="underline">
                {report.scope.name} — {report.month}
              </Link>{" "}
              <span className="text-rg-muted">
                ({report.scope.kind === "BUSINESS_UNIT" ? "Business Unit" : "Compliance Boundary"}, as of {report.reportingDate}, {report.frozenAt ? "approved" : "draft"})
              </span>
            </li>
          ))}
        </ul>
      )}
      {sharedWithYou.length > 0 && (
        <section className="mb-6" aria-label="Shared with you">
          <h2 className="mb-2 text-base">Shared with you</h2>
          <ul className="flex flex-col gap-2">
            {sharedWithYou.map((report) => (
              <li key={report.id} className="rounded border border-rg-line p-3 text-sm">
                <Link href={`/leadership-reports/${report.id}`} className="underline">
                  {report.scope.name} — {report.month}
                </Link>{" "}
                <span className="text-rg-muted">
                  ({report.scope.kind === "BUSINESS_UNIT" ? "Business Unit" : "Compliance Boundary"}, approved, as of {report.reportingDate})
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <LeadershipReportCreateForm
        businessUnits={units.map((unit) => ({ value: unit.id, label: unit.name }))}
        boundaries={boundaries.map((boundary) => ({ value: boundary.id, label: boundary.name }))}
        defaultMonth={defaultMonth}
      />
    </div>
  );
}
