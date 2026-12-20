import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { readOrganizationName } from "@/lib/app-settings";
import { loadPrintableReport } from "@/lib/leadership-reports";
import { PrintLeadershipReport } from "./PrintLeadershipReport";

/**
 * An approved Leadership Report as a document for the print dialog (#644). Read like the report itself (whoever may open it may print
 * it), approved reports only: a draft says to approve it first. It holds the frozen figures, definitions and commentary and no share list.
 */
export default async function LeadershipReportPrintPage({ params }: PageProps<"/leadership-reports/[id]/print">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const result = await loadPrintableReport(user, id);
  if (result.kind !== "ok") {
    const message =
      result.kind === "not-found"
        ? "Leadership Report not found"
        : result.kind === "forbidden"
          ? "Only an Admin, the scope's Business Risk Owner, the Boundary Owner or a User it was shared with can open this Leadership Report"
          : "This Leadership Report is a draft. Approve it first: only an approved report can be exported";
    return (
      <p className="p-6" role="status">
        {message}. <Link href={result.kind === "not-approved" ? `/leadership-reports/${id}` : "/leadership-reports"}>Back</Link>
      </p>
    );
  }
  const organizationName = await readOrganizationName(prisma);
  return <PrintLeadershipReport report={result.report} organizationName={organizationName} />;
}
