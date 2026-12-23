import { getActingUser } from "@/lib/acting-user";
import { loadPlannerData } from "@/lib/audit-planner";
import { canWriteInternalAudits } from "@/lib/internal-audit-rules";
import { listSystemFilterOptions } from "@/lib/internal-audits";
import { AuditPlanner } from "../planner/AuditPlanner";
import { accessState } from "@/components/access/access-state";

export default async function NewInternalAuditPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "internal-audit-new", state: "no-user" });
  }

  if (!canWriteInternalAudits(user)) {
    return accessState({ page: "internal-audit-new", state: "role", user, path: "/internal-audits/new" });
  }

  const [data, filterOptions] = await Promise.all([loadPlannerData(), listSystemFilterOptions()]);

  return <AuditPlanner data={data} filterOptions={filterOptions} />;
}
