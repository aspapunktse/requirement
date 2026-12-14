import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/components/ui/TaskTable";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canManageEvidenceRenewal, renewalProblems, type RenewalProblem } from "@/lib/evidence-renewal-rules";

/**
 * The "My tasks" rows of Evidence renewal setup (#576, slice 1 of #548), for every Compliance Manager and nobody else. Derived on
 * every read from the enabled setups, never stored or closed by hand, so each goes when someone fixes the cause:
 *
 * - "Evidence renewal needs an owner": the target has no owner (an Organization Control with no Control Owner) or its owner is
 *   deactivated. Nobody can do the owner's work until a new owner is named, so the Compliance Managers are told.
 * - "Reassign Evidence renewal reviewer": the reviewer is deactivated, no longer a Compliance Manager, or is the target's owner.
 *   A Compliance Manager names a new one with a reason on the target's Renewal card.
 *
 * A disabled setup and a target on a closed System make no row. A System the user can't see makes none either (a Compliance
 * Manager sees them all). Two set-based reads, one per target kind, in one snapshot.
 */
export async function getEvidenceRenewalTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  if (!canManageEvidenceRenewal(user)) return [];
  return prisma.$transaction(async (tx) => {
    const systemWhere = await visibleSystemsWhere(user, tx);
    const reviewerSelect = { id: true, name: true, role: true, deactivatedAt: true } as const;
    const [systemSetups, organizationSetups] = await Promise.all([
      tx.evidenceRenewalSetup.findMany({
        where: { enabled: true, controlAssessment: { system: { ...systemWhere, evaluationClosedAt: null } } },
        select: {
          updatedAt: true,
          reviewer: { select: reviewerSelect },
          controlAssessment: { select: { control: { select: { code: true } }, system: { select: { id: true, name: true, owner: { select: { id: true, name: true, deactivatedAt: true } } } } } },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      }),
      tx.evidenceRenewalSetup.findMany({
        where: { enabled: true, implementation: { isNot: null } },
        select: {
          updatedAt: true,
          reviewer: { select: reviewerSelect },
          implementation: { select: { control: { select: { id: true, code: true, owner: { select: { id: true, name: true, deactivatedAt: true } } } } } },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      }),
    ]);

    const rows: TaskRow[] = [];
    const add = (
      key: string,
      where: { title: string; href: string },
      setup: { updatedAt: Date; reviewer: { id: string; name: string; role: UserRole; deactivatedAt: Date | null } },
      owner: { id: string; name: string; deactivatedAt: Date | null } | null,
    ) => {
      const problems = renewalProblems(owner, setup.reviewer);
      const has = (problem: RenewalProblem) => problems.includes(problem);
      if (has("OWNER_MISSING")) {
        rows.push({
          id: `${key}:evidence-renewal-owner`,
          kind: "Evidence renewal",
          title: where.title,
          subtitle: owner ? `The owner ${owner.name} ${DEACTIVATED_MARK}: nobody can submit renewed Evidence` : "Nobody owns it: nobody can submit renewed Evidence",
          tone: "warn",
          status: "Evidence renewal needs an owner",
          updatedAt: setup.updatedAt,
          href: where.href,
        });
      }
      if (has("REVIEWER_UNAVAILABLE") || has("REVIEWER_IS_OWNER")) {
        const why = has("REVIEWER_UNAVAILABLE")
          ? setup.reviewer.deactivatedAt
            ? `the reviewer ${setup.reviewer.name} ${DEACTIVATED_MARK}`
            : `the reviewer ${setup.reviewer.name} is no longer a Compliance Manager`
          : `the reviewer ${setup.reviewer.name} is now also the owner`;
        rows.push({
          id: `${key}:evidence-renewal-reviewer`,
          kind: "Evidence renewal",
          title: where.title,
          subtitle: `Unavailable: ${why}`,
          tone: "warn",
          status: "Reassign Evidence renewal reviewer",
          updatedAt: setup.updatedAt,
          href: where.href,
        });
      }
    };

    for (const setup of systemSetups) {
      const assessment = setup.controlAssessment;
      if (!assessment) continue;
      add(
        `system:${assessment.system.id}:${assessment.control.code}`,
        { title: `${assessment.control.code} · ${assessment.system.name}`, href: `/systems/${assessment.system.id}#controls/${encodeURIComponent(assessment.control.code)}` },
        setup,
        assessment.system.owner,
      );
    }
    for (const setup of organizationSetups) {
      const control = setup.implementation?.control;
      if (!control) continue;
      add(`organization:${control.id}`, { title: `${control.code} · Organization`, href: `/organization/controls#control-${control.id}/renewal` }, setup, control.owner);
    }
    return rows;
  }, READ_SNAPSHOT);
}
