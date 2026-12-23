import { getActingUser } from "@/lib/acting-user";
import { loadPlannerData, plannerInitialFrom } from "@/lib/audit-planner";
import { canWriteInternalAudits, internalAuditEditRefusal } from "@/lib/internal-audit-rules";
import { getInternalAudit, listSystemFilterOptions } from "@/lib/internal-audits";
import { AuditPlanner } from "../../planner/AuditPlanner";
import { accessState } from "@/components/access/access-state";

export default async function EditInternalAuditPage({ params }: PageProps<"/internal-audits/[id]/edit">) {
  const { id } = await params;
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "internal-audit-edit", state: "no-user" });
  }

  if (!canWriteInternalAudits(user)) {
    return accessState({ page: "internal-audit-edit", state: "role", user, path: `/internal-audits/${id}/edit` });
  }

  const audit = await getInternalAudit(id);

  if (!audit) {
    return accessState({ page: "internal-audit-edit", state: "missing", user, path: `/internal-audits/${id}/edit`, thing: "Internal Audit", back: { href: "/internal-audits", label: "Internal Audits" } });
  }

  const refusal = internalAuditEditRefusal(audit.status);
  if (refusal) {
    return accessState({ page: "internal-audit-edit", state: "closed", user, path: `/internal-audits/${id}/edit`, title: "This Internal Audit can no longer be edited", text: `${refusal}.`, askRoles: "nobody", back: { href: `/internal-audits/${id}`, label: "The Internal Audit" } });
  }

  const [data, filterOptions] = await Promise.all([loadPlannerData(), listSystemFilterOptions()]);

  return <AuditPlanner data={data} filterOptions={filterOptions} initial={plannerInitialFrom(audit)} />;
}
