import { canReadCorrectiveAction } from "@/lib/corrective-action-rules";
import { ACTIVE_USER } from "@/lib/active-user";
import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { canManageOrganizationRisks, canReadOrganizationRisks, getOrganizationRisks } from "@/lib/risks";
import { canReadInternalAudits } from "@/lib/internal-audit-rules";
import { OrganizationRiskList, type OrganizationRisk } from "@/components/OrganizationRiskList";
import { accessState } from "@/components/access/access-state";

/**
 * The Organization Risks (PRD 0001 F-IA.7, #157): Risks that belong to no System, opened by an
 * Internal Auditor's Nonconformity on an Organization-level Check-up and linked to it. A Risk Owner
 * and an Admin see and manage them (status, mitigation plan, owner); the Internal Auditor reads them.
 * Nobody else sees the page, and the Business Risk Owner's scoped views never list these Risks.
 */
export default async function OrganizationRisksPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "organization-risks", state: "no-user" });
  }

  if (!canReadOrganizationRisks(user)) {
    return accessState({ page: "organization-risks", state: "role", user, path: "/risks/organization" });
  }

  const canManage = canManageOrganizationRisks(user);
  const [rows, owners] = await Promise.all([
    getOrganizationRisks(),
    canManage
      ? // A Risk owner can be any User, whatever their role (#322).
      prisma.user.findMany({ where: ACTIVE_USER, select: { id: true, name: true }, orderBy: { name: "asc" } })
      : Promise.resolve([]),
  ]);
  const canOpenCorrectiveAction = canReadCorrectiveAction(user);
  const risks: OrganizationRisk[] = rows.map((risk) => ({
    id: risk.id,
    title: risk.title,
    description: risk.description,
    severity: risk.severity,
    likelihood: risk.likelihood,
    status: risk.status,
    source: risk.source,
    mitigationPlan: risk.mitigationPlan,
    ownerId: risk.ownerId,
    owner: risk.owner && { id: risk.owner.id, name: risk.owner.name },
    controlAssessment: null,
    // The Corrective Action's id only reaches the roles that may read it.
    checkUp: risk.checkUp && { id: risk.checkUp.id, correctiveAction: canOpenCorrectiveAction ? risk.checkUp.correctiveAction : null },
    controlCode: risk.checkUp?.control.code ?? null,
    createdAt: risk.createdAt.toISOString(),
    deadline: risk.deadline?.toISOString() ?? null,
    milestones: risk.milestones.map((m) => ({ id: m.id, title: m.title, plannedDate: m.plannedDate.toISOString(), completedDate: m.completedDate?.toISOString() ?? null })),
  }));

  return (
    <OrganizationRiskList
      // Keyed on the acting user, so switching user starts from a clean state.
      key={user.id}
      initialRisks={risks}
      canManage={canManage}
      canOpenCheckUp={canReadInternalAudits(user)}
      canOpenCorrectiveAction={canOpenCorrectiveAction}
      owners={owners}
      today={new Date().toISOString().slice(0, 10)}
    />
  );
}
