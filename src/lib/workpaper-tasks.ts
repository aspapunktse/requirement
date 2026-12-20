import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of the Workpaper (#639): an Internal Auditor sees each submitted Workpaper someone else prepared (waiting for their
 * sign-off), and each of their own that was returned, with the reason. Derived on every read, never stored, so a row goes the moment the
 * Workpaper is decided or submitted again. Nobody else has one: Workpapers are private to Internal Auditors.
 */
export async function getWorkpaperTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  if (user.role !== "INTERNAL_AUDITOR") return [];
  const rows = await prisma.workpaper.findMany({
    where: { OR: [{ status: "SUBMITTED", preparedById: { not: user.id } }, { status: "RETURNED", preparedById: user.id }] },
    select: {
      id: true,
      status: true,
      internalAuditId: true,
      internalAudit: { select: { title: true } },
      preparedBy: { select: { name: true } },
      revisions: { orderBy: { number: "desc" }, take: 1, select: { submittedAt: true, decidedAt: true, decisionReason: true } },
    },
    orderBy: { updatedAt: "asc" },
  });
  return rows.map((row) => {
    const latest = row.revisions[0];
    const returned = row.status === "RETURNED";
    return {
      id: `${row.id}:workpaper`,
      kind: "Workpaper",
      title: `Workpaper for "${row.internalAudit.title}"`,
      subtitle: returned ? `Returned: ${latest?.decisionReason ?? "no reason recorded"}` : `Awaiting your sign-off · prepared by ${row.preparedBy.name}`,
      tone: "warn" as const,
      status: returned ? "Returned" : "Awaiting sign-off",
      updatedAt: (returned ? latest?.decidedAt : latest?.submittedAt) ?? undefined,
      href: `/internal-audits/${row.internalAuditId}#workpaper`,
    };
  });
}
