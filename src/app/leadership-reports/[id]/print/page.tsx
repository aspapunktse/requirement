import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { readOrganizationName } from "@/lib/app-settings";
import { loadPrintableReport } from "@/lib/leadership-reports";
import { PrintLeadershipReport } from "./PrintLeadershipReport";
import { accessState } from "@/components/access/access-state";

/**
 * An approved Leadership Report as a document for the print dialog (#644). Read like the report itself (whoever may open it may print
 * it), approved reports only: a draft says to approve it first. It holds the frozen figures, definitions and commentary and no share list.
 */
export default async function LeadershipReportPrintPage({ params }: PageProps<"/leadership-reports/[id]/print">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "leadership-report", state: "no-user" });

  const result = await loadPrintableReport(user, id);
  if (result.kind !== "ok") {
    const path = `/leadership-reports/${id}/print`;
    const back = { href: "/leadership-reports", label: "Leadership Reports" };
    if (result.kind === "not-found") return accessState({ page: "leadership-report", state: "missing", user, path, thing: "Leadership Report", back });
    if (result.kind === "forbidden")
      return accessState({ page: "leadership-report", state: "role", user, path, text: "Only an Admin, the scope's Business Risk Owner, the Boundary Owner or a User it was shared with can open this Leadership Report.", back });
    return accessState({
      page: "leadership-report",
      state: "closed",
      user,
      path,
      title: "This Leadership Report is a draft",
      text: "Approve it first: only an approved report can be exported.",
      back: { href: `/leadership-reports/${id}`, label: "The report" },
    });
  }
  const organizationName = await readOrganizationName(prisma);
  return <PrintLeadershipReport report={result.report} organizationName={organizationName} />;
}
