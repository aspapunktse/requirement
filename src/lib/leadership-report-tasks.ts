import type { UserRole } from "@prisma/client";
import type { TaskRow } from "@/lib/task-row";
import { listLeadershipReports } from "@/lib/leadership-reports";
import { formatDay } from "@/lib/format";

/**
 * The "My tasks" rows of Leadership Reports (#642, slice 1 of #556): one row for each draft the user may write, so the Business
 * Risk Owner, the Boundary Owner or an Admin sees what is still open. Derived on every read, never stored, so a row goes when the
 * report is approved (#643). Whoever may write a draft may approve it, so the row is the reminder to approve. A report shared with the user is not a task. The list is the one the Leadership Reports page shows.
 */
export async function getLeadershipReportTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  const reports = await listLeadershipReports(user);
  return reports
    .filter((report) => report.access === "manage" && report.frozenAt === null)
    .map((report) => ({
      id: `${report.id}:leadership-report`,
      kind: "Leadership Report",
      title: `${report.scope.name} — ${report.month}`,
      subtitle: `Draft, ready to approve · as of ${formatDay(`${report.reportingDate}T00:00:00.000Z`)}`,
      tone: "accent" as const,
      status: "Draft",
      updatedAt: new Date(report.createdAt),
      href: `/leadership-reports/${report.id}`,
    }));
}
