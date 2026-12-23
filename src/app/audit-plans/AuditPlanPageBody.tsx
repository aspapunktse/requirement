import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { readOrganizationName } from "@/lib/app-settings";
import { listAuditPlans, listLinkableAudits, loadAuditPlan } from "@/lib/audit-plans";
import { ROLES_ALLOWED_TO_READ_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { getAuditPlanTasks } from "@/lib/audit-plan-tasks";
import { getWorkpaperTasks } from "@/lib/workpaper-tasks";
import { listPackLog } from "@/lib/audit-pack";
import { loadWorkpapersForAudits } from "@/lib/workpapers";
import { AuditPlanning, type PlanTask } from "./AuditPlanning";
import type { AuditPlanChoices } from "./plan-actions";
import { accessState } from "@/components/access/access-state";

/**
 * The Audit Plan page (#640): the plan `planId` or, without one, the newest plan (the open revision of the latest year, else its approved
 * one). Internal Auditors and Admins only. Workpapers are read for Internal Auditors only; an Admin's page never touches them.
 */
export async function AuditPlanPageBody({ planId }: { planId: string | null }) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "audit-plan", state: "no-user" });
  if (!ROLES_ALLOWED_TO_READ_AUDIT_PLANS.includes(user.role)) return accessState({ page: "audit-plan", state: "role", user, path: planId ? `/audit-plans/${planId}` : "/audit-plans" });
  const role = user.role as "INTERNAL_AUDITOR" | "ADMIN";

  const plans = await listAuditPlans();
  const chosen = planId ?? plans[0]?.id ?? null;
  const plan = chosen ? await loadAuditPlan(chosen) : null;
  if (planId && !plan) return accessState({ page: "audit-plan", state: "missing", user, path: `/audit-plans/${planId}`, thing: "Audit Plan", back: { href: "/audit-plans", label: "Audit Plans" } });

  const auditor = role === "INTERNAL_AUDITOR";
  const editing = auditor && plan !== null && (plan.status === "DRAFT" || plan.status === "RETURNED");
  const approved = auditor && plan?.status === "APPROVED";
  const [systems, boundaries, controls, audits, workpapers, planTasks, workpaperTasks, packLog, organizationName] = await Promise.all([
    editing ? prisma.system.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    editing ? prisma.complianceBoundary.findMany({ where: { retiredAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    editing || approved ? prisma.control.findMany({ select: { id: true, code: true, title: true, applicability: true }, orderBy: { code: "asc" } }) : [],
    approved && plan ? listLinkableAudits(plan.id) : [],
    auditor && plan ? loadWorkpapersForAudits(plan.entries.flatMap((entry) => (entry.internalAudit ? [entry.internalAudit.id] : []))) : [],
    getAuditPlanTasks(user),
    getWorkpaperTasks(user),
    auditor && plan ? listPackLog(plan.year) : [],
    readOrganizationName(prisma),
  ]);
  const choices: AuditPlanChoices = {
    systems: systems.map((s) => ({ value: s.id, label: s.name })),
    boundaries: boundaries.map((b) => ({ value: b.id, label: b.name })),
    organizationControls: controls.filter((c) => c.applicability !== "PER_SYSTEM").map((c) => ({ value: c.id, label: `${c.code} ${c.title}` })),
    controls: controls.map((c) => ({ value: c.id, label: `${c.code} ${c.title}` })),
    audits: audits.map((a) => ({ value: a.id, label: a.title })),
  };
  const tasks: PlanTask[] = [...planTasks, ...workpaperTasks].map(({ id, kind, title, subtitle, status, href }) => ({ id, kind, title, subtitle, status, href }));
  const now = new Date();

  return (
    <AuditPlanning
      key={plan?.id ?? "none"}
      plan={plan}
      plans={plans}
      role={role}
      userId={user.id}
      userName={user.name}
      choices={choices}
      workpapers={workpapers}
      tasks={tasks}
      packLog={packLog}
      organizationName={organizationName}
      today={now.toISOString().slice(0, 10)}
      defaultYear={now.getUTCFullYear() + 1}
    />
  );
}
