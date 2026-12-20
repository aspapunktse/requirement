import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { loadAuditPlan } from "@/lib/audit-plans";
import { ROLES_ALLOWED_TO_READ_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { AuditPlanEditor, type AuditPlanChoices } from "@/components/AuditPlanEditor";

/** One Audit Plan revision (#638): the ranked entries with their score parts and the actions the acting role has. Internal Auditors and Admins only. */
export default async function AuditPlanPage({ params }: PageProps<"/audit-plans/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  if (user.role !== "INTERNAL_AUDITOR" && user.role !== "ADMIN") return <p className="p-6 text-rg-muted">The Audit Plan is for Internal Auditors and Admins.</p>;

  const plan = await loadAuditPlan(id);
  if (!plan) return <p className="p-6 text-rg-muted">Audit Plan not found.</p>;

  const auditor = user.role === "INTERNAL_AUDITOR";
  const editing = auditor && (plan.status === "DRAFT" || plan.status === "RETURNED");
  const approved = auditor && plan.status === "APPROVED";
  const [systems, boundaries, controls, audits] = await Promise.all([
    editing ? prisma.system.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    editing ? prisma.complianceBoundary.findMany({ where: { retiredAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    editing || approved ? prisma.control.findMany({ select: { id: true, code: true, title: true, applicability: true }, orderBy: { code: "asc" } }) : [],
    approved ? prisma.internalAudit.findMany({ select: { id: true, title: true }, orderBy: { createdAt: "desc" }, take: 200 }) : [],
  ]);
  const choices: AuditPlanChoices = {
    systems: systems.map((s) => ({ value: s.id, label: s.name })),
    boundaries: boundaries.map((b) => ({ value: b.id, label: b.name })),
    organizationControls: controls.filter((c) => c.applicability !== "PER_SYSTEM").map((c) => ({ value: c.id, label: `${c.code} ${c.title}` })),
    controls: controls.map((c) => ({ value: c.id, label: `${c.code} ${c.title}` })),
    audits: audits.map((a) => ({ value: a.id, label: a.title })),
  };

  return (
    <div className="flex max-w-4xl flex-col gap-4 p-6">
      <h1 className="text-xl">
        Audit Plan {plan.year}, revision {plan.revision}
      </h1>
      <p className="text-sm">
        <Link href="/audit-plans" className="underline">
          All Audit Plans
        </Link>
      </p>
      {ROLES_ALLOWED_TO_READ_AUDIT_PLANS.includes(user.role) && <AuditPlanEditor key={`${plan.id}:${plan.status}`} plan={plan} role={user.role} choices={choices} />}
    </div>
  );
}
