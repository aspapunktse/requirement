import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { listAuditPlans } from "@/lib/audit-plans";
import { PLAN_STATUS_LABEL, ROLES_ALLOWED_TO_READ_AUDIT_PLANS, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { AuditPlanCreateForm } from "@/components/AuditPlanCreateForm";

/**
 * The Audit Plans (#638, slice 1 of #555): one row per year and revision, and a form that starts the plan of a year. Internal Auditors and
 * Admins only. The full UI, to the proposal the product owner picks on #637, is #640.
 */
export default async function AuditPlansPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  if (!ROLES_ALLOWED_TO_READ_AUDIT_PLANS.includes(user.role)) return <p className="p-6 text-rg-muted">The Audit Plan is for Internal Auditors and Admins.</p>;

  const plans = await listAuditPlans();
  return (
    <div className="flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-xl">Audit Plans</h1>
      <p className="text-sm text-rg-muted">An Internal Auditor drafts the plan of a year and submits it; an Admin approves it or sends it back with a reason. An approved plan can only change through a new revision.</p>
      {plans.length === 0 ? (
        <p className="text-sm text-rg-muted">There is no Audit Plan yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th>Year</th>
              <th>Revision</th>
              <th>Status</th>
              <th>Entries</th>
              <th>Audits</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => (
              <tr key={plan.id}>
                <td>
                  <Link className="underline" href={`/audit-plans/${plan.id}`}>
                    {plan.year}
                  </Link>
                </td>
                <td>{plan.revision}</td>
                <td>{PLAN_STATUS_LABEL[plan.status]}</td>
                <td>{plan.entryCount}</td>
                <td>{plan.capacity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS.includes(user.role) && <AuditPlanCreateForm defaultYear={new Date().getUTCFullYear() + 1} />}
    </div>
  );
}
