import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { canWriteInternalAudits } from "@/lib/internal-audit-rules";
import { SYSTEM_RISK_WHERE } from "@/lib/risks";
import { OWNER_REQUIRED_RISK_STATUSES } from "@/lib/risk-analysis";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { daysSince } from "./home-pictures";
import { taskAction } from "./role-view";
import type { HomeTask } from "@/components/home-types";

/**
 * The two tasks only the new Home lists (#721), so today's Home and `roleView` stay as they are:
 * a Risk Facilitator's open Risks without an owner (one row, with the count) and an Internal Auditor's
 * draft Internal Audits. Every Internal Auditor may edit any draft (product-owner decision 2026-10-13),
 * so each draft is listed, whoever created it.
 */
export async function caseDeskExtraTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<HomeTask[]> {
  if (user.role === "RISK_FACILITATOR") return ownerlessRiskTasks(user);
  if (canWriteInternalAudits(user)) return draftAuditTasks(user, now);
  return [];
}

/**
 * The open and accepted Risks without a Risk owner that `user` can assign one to: System Risks on visible Systems, less the two
 * cases the Risk PATCH route refuses, a closed System (`refuseIfSystemClosed`) and a System the user owns (`canAssignRiskOwner`,
 * which holds for a Risk Facilitator, the only role this row is for). Exported for the tests.
 */
export async function ownerlessRiskWhere(user: { id: string; role: UserRole }, db: Prisma.TransactionClient = prisma): Promise<Prisma.RiskWhereInput> {
  return {
    ...SYSTEM_RISK_WHERE,
    system: { AND: [await visibleSystemsWhere(user, db), { evaluationClosedAt: null, ownerId: { not: user.id } }] },
    status: { in: [...OWNER_REQUIRED_RISK_STATUSES] },
    ownerId: null,
  };
}

async function ownerlessRiskTasks(user: { id: string; role: UserRole }): Promise<HomeTask[]> {
  const count = await prisma.$transaction(async (tx) => tx.risk.count({ where: await ownerlessRiskWhere(user, tx) }), READ_SNAPSHOT);
  if (count === 0) return [];
  return [
    {
      id: "risks-without-owner",
      kind: "Risk",
      title: count === 1 ? "1 Risk has no owner" : `${count} Risks have no owner`,
      subtitle: "Open and accepted Risks need a Risk owner",
      tone: "warn",
      status: "No owner",
      // The register has no owner filter.
      href: "/risks",
      lane: "you",
      days: null,
      action: "Open register",
    },
  ];
}

async function draftAuditTasks(user: { id: string; role: UserRole }, now: Date): Promise<HomeTask[]> {
  const drafts = await prisma.$transaction(
    (tx) =>
      tx.internalAudit.findMany({
        where: { status: "DRAFT" },
        orderBy: { updatedAt: "asc" },
        select: { id: true, title: true, updatedAt: true, createdById: true, createdBy: { select: { name: true } } },
      }),
    READ_SNAPSHOT,
  );
  return drafts.map((audit) => ({
    // The id `roleView` gives the user's own draft, which this row replaces.
    id: `${audit.id}:audit`,
    kind: "Audit",
    title: audit.title,
    subtitle: audit.createdById === user.id ? "Created by you" : `Created by ${audit.createdBy.name}`,
    tone: "neutral",
    status: "Draft",
    href: `/internal-audits/${audit.id}`,
    lane: "you",
    days: daysSince(audit.updatedAt, now),
    action: taskAction({ kind: "Audit", status: "Draft" }, user.role),
  }));
}
