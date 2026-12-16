import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/components/ui/TaskTable";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { NON_FINAL_REQUEST } from "@/lib/evidence-renewal-schedule";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { utcToday } from "@/lib/vendor-review-rules";
import { canManageEvidenceRenewal, renewalIsOverdue, renewalProblems, type RenewalProblem } from "@/lib/evidence-renewal-rules";

/**
 * The "My tasks" rows of Evidence renewal setup (#576, slice 1 of #548), for every Compliance Manager and nobody else. Derived on
 * every read from the enabled setups, never stored or closed by hand, so each goes when someone fixes the cause:
 *
 * - "Evidence renewal needs an owner": the target has no owner (an Organization Control with no Control Owner) or its owner is
 *   deactivated. Nobody can do the owner's work until a new owner is named, so the Compliance Managers are told.
 * - "Reassign Evidence renewal reviewer": the reviewer is deactivated, no longer a Compliance Manager, or is the target's owner.
 *   A Compliance Manager names a new one with a reason on the target's Renewal card.
 *
 * One more kind comes with the schedule (#577), for the owner whoever they are:
 *
 * - "Evidence renewal due", for the current owner of a target (the System's owner, or the Control's Control Owner) with an open
 *   request: it shows from the day the request opens (30 calendar days before its due date) with the ORIGINAL due date, flagged
 *   Overdue once the date has passed, and goes when the request is accepted or ended or the owner changes. Not for a closed System.
 *   It links to the target's Renewal card.
 *
 * Submission and review (#578) add two more, still with the ORIGINAL due date (Overdue stays derived from it):
 *
 * - "Evidence renewal returned", for the owner, when the reviewer returned the submission: resubmit. While a submission is
 *   Awaiting review the owner has no row.
 * - "Evidence renewal awaiting review", for the setup's named reviewer: a submission waits for their decision. Not while the
 *   reviewer is unavailable or is the owner (the reassignment row says that); it goes when decided or when the request ends.
 *
 * A disabled setup and a target on a closed System make no row. A System the user can't see makes none either (a Compliance
 * Manager sees them all). Two set-based reads, one per target kind, in one snapshot.
 */
export async function getEvidenceRenewalTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  const today = utcToday(now);
  return prisma.$transaction(async (tx) => {
    const systemWhere = await visibleSystemsWhere(user, tx);
    const rows: TaskRow[] = [];

    const open = { state: NON_FINAL_REQUEST };
    const [systemDue, organizationDue] = await Promise.all([
      tx.evidenceRenewalRequest.findMany({
        where: { ...open, setup: { enabled: true, controlAssessment: { system: { ...systemWhere, ownerId: user.id, evaluationClosedAt: null } } } },
        select: { id: true, state: true, dueDate: true, openedAt: true, setup: { select: { controlAssessment: { select: { control: { select: { code: true } }, system: { select: { id: true, name: true } } } } } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      }),
      tx.evidenceRenewalRequest.findMany({
        where: { ...open, setup: { enabled: true, implementation: { control: { ownerId: user.id } } } },
        select: { id: true, state: true, dueDate: true, openedAt: true, setup: { select: { implementation: { select: { control: { select: { id: true, code: true } } } } } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      }),
    ]);
    // What the named reviewer has to decide: Awaiting review requests of the setups they are the reviewer of.
    const awaitingWhere = { state: "AWAITING_REVIEW" as const, setup: { enabled: true, reviewerId: user.id } };
    const [systemAwaiting, organizationAwaiting] = canManageEvidenceRenewal(user)
      ? await Promise.all([
          tx.evidenceRenewalRequest.findMany({
            where: { ...awaitingWhere, setup: { ...awaitingWhere.setup, controlAssessment: { system: { ...systemWhere, evaluationClosedAt: null } } } },
            select: {
              id: true,
              dueDate: true,
              openedAt: true,
              setup: { select: { reviewer: { select: { id: true, role: true, deactivatedAt: true } }, controlAssessment: { select: { control: { select: { code: true } }, system: { select: { id: true, name: true, owner: { select: { id: true, deactivatedAt: true } } } } } } } },
            },
            orderBy: [{ dueDate: "asc" }, { id: "asc" }],
          }),
          tx.evidenceRenewalRequest.findMany({
            where: { ...awaitingWhere, setup: { ...awaitingWhere.setup, implementation: { isNot: null } } },
            select: {
              id: true,
              dueDate: true,
              openedAt: true,
              setup: { select: { reviewer: { select: { id: true, role: true, deactivatedAt: true } }, implementation: { select: { control: { select: { id: true, code: true, owner: { select: { id: true, deactivatedAt: true } } } } } } } },
            },
            orderBy: [{ dueDate: "asc" }, { id: "asc" }],
          }),
        ])
      : [[], []];
    const due = (request: { id: string; state: string; dueDate: Date; openedAt: Date }, title: string, href: string) => {
      // While a submission waits for review the owner has nothing to do: the reviewer's row carries the due date then. A paused
      // request (#579) is not the owner's work either: the target can't take renewal until it resumes.
      if (request.state === "AWAITING_REVIEW" || request.state === "PAUSED") return;
      const overdue = renewalIsOverdue(request.dueDate, today);
      const returned = request.state === "RETURNED";
      rows.push({
        id: `${request.id}:evidence-renewal-${returned ? "returned" : "due"}`,
        kind: "Evidence renewal",
        title,
        subtitle: `You are the owner · ${returned ? "returned, resubmit · " : ""}due ${formatDay(request.dueDate.toISOString())}${overdue ? " · Overdue" : ""}`,
        tone: overdue ? "danger" : "warn",
        status: returned ? "Evidence renewal returned" : "Evidence renewal due",
        updatedAt: request.openedAt,
        href,
      });
    };
    const awaiting = (
      request: { id: string; dueDate: Date; openedAt: Date; setup: { reviewer: { id: string; role: UserRole; deactivatedAt: Date | null } } },
      owner: { id: string; deactivatedAt: Date | null } | null,
      title: string,
      href: string,
    ) => {
      // Review can't proceed while the reviewer is unavailable or is the owner: the reassignment row says so.
      if (renewalProblems(owner, request.setup.reviewer).some((problem) => problem !== "OWNER_MISSING")) return;
      const overdue = renewalIsOverdue(request.dueDate, today);
      rows.push({
        id: `${request.id}:evidence-renewal-awaiting`,
        kind: "Evidence renewal",
        title,
        subtitle: `You are the reviewer · due ${formatDay(request.dueDate.toISOString())}${overdue ? " · Overdue" : ""}`,
        tone: overdue ? "danger" : "warn",
        status: "Evidence renewal awaiting review",
        updatedAt: request.openedAt,
        href,
      });
    };
    for (const request of systemDue) {
      const assessment = request.setup.controlAssessment;
      if (assessment) due(request, `${assessment.control.code} · ${assessment.system.name}`, `/systems/${assessment.system.id}#controls/${encodeURIComponent(assessment.control.code)}`);
    }
    for (const request of organizationDue) {
      const control = request.setup.implementation?.control;
      if (control) due(request, `${control.code} · Organization`, `/organization/controls#control-${control.id}/renewal`);
    }
    for (const request of systemAwaiting) {
      const assessment = request.setup.controlAssessment;
      if (assessment) awaiting(request, assessment.system.owner, `${assessment.control.code} · ${assessment.system.name}`, `/systems/${assessment.system.id}#controls/${encodeURIComponent(assessment.control.code)}`);
    }
    for (const request of organizationAwaiting) {
      const control = request.setup.implementation?.control;
      if (control) awaiting(request, control.owner, `${control.code} · Organization`, `/organization/controls#control-${control.id}/renewal`);
    }

    if (!canManageEvidenceRenewal(user)) return rows;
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
