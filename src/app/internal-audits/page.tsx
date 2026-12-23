import { getActingUser } from "@/lib/acting-user";
import { canReadControlPacks, canReadInternalAudits, canWriteInternalAudits } from "@/lib/internal-audit-rules";
import { ROLES_ALLOWED_TO_READ_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { loadInternalAuditList } from "@/lib/internal-audit-list";
import { AuditsCommandCenter } from "./AuditsCommandCenter";
import { accessState } from "@/components/access/access-state";

/**
 * The Internal Audits list, design proposal A "Command center" (#398, PRD 0001 F-IA.1): a ring of the Check-ups in
 * the launched audits, stat cards that filter, and a lane of cards per status. Read by the Internal Auditor, Admin,
 * Compliance Manager and Risk Owner; only an Internal Auditor can start a new one. Everything is read here in one
 * snapshot (`loadInternalAuditList`) and passed down; nothing is fetched on mount.
 */
export default async function InternalAuditsPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "internal-audits", state: "no-user" });
  }

  if (!canReadInternalAudits(user)) {
    return accessState({ page: "internal-audits", state: "role", user, path: "/internal-audits" });
  }

  const list = await loadInternalAuditList();

  return <AuditsCommandCenter key={user.id} list={list} canWrite={canWriteInternalAudits(user)} canReadPacks={canReadControlPacks(user)} canReadAuditPlans={ROLES_ALLOWED_TO_READ_AUDIT_PLANS.includes(user.role)} />;
}
