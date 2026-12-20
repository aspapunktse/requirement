import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of the Audit Plan (#638): an Admin sees each plan awaiting approval, an Internal Auditor each plan sent back. Derived on
 * every read, never stored, so a row goes the moment the plan is decided or submitted again. Nobody else has one: a draft is the auditors'
 * own work and not a task, and the plan is not shown to any other role.
 */
export async function getAuditPlanTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  if (user.role !== "ADMIN" && user.role !== "INTERNAL_AUDITOR") return [];
  const admin = user.role === "ADMIN";
  const plans = await prisma.auditPlan.findMany({
    where: { status: admin ? "SUBMITTED" : "RETURNED" },
    select: { id: true, year: true, revision: true, submittedAt: true, returnedAt: true, returnReason: true, submittedBy: { select: { name: true } }, _count: { select: { entries: true } } },
    orderBy: [{ year: "asc" }, { revision: "asc" }],
  });
  return plans.map((plan) => {
    const when = admin ? plan.submittedAt : plan.returnedAt;
    return {
      id: `${plan.id}:audit-plan`,
      kind: "Audit Plan",
      title: `Audit Plan ${plan.year}, revision ${plan.revision}`,
      subtitle: admin
        ? `Awaiting your approval · ${plan._count.entries} ${plan._count.entries === 1 ? "entry" : "entries"}${plan.submittedBy ? ` · submitted by ${plan.submittedBy.name}` : ""}`
        : `Sent back: ${plan.returnReason ?? "no reason recorded"}`,
      tone: "warn" as const,
      status: admin ? "Awaiting approval" : "Sent back",
      updatedAt: when ?? undefined,
      href: `/audit-plans/${plan.id}`,
    };
  });
}
