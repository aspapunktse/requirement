import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/components/ui/TaskTable";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { canManageVendorReviews, isEscalationRecipient, isOverdue, utcToday } from "@/lib/vendor-review-rules";

/**
 * The "My tasks" rows of Vendor reviews (#568). Two kinds, each one set-based read (no query per Vendor):
 *
 * - "Vendor review due", for the named relationship owner of an open review: it shows from the day the review opens (30 calendar
 *   days before its due date), with its due date and an Overdue flag once the date has passed. It goes when the review is
 *   completed or ended or the owner changes. Keyed on the review's owner alone, whatever the User's role.
 * - "Reassign Vendor review", for every Compliance Manager: one per Vendor whose running schedule has an unavailable person (the
 *   owner is deactivated, or the reviewer is deactivated or no longer a Compliance Manager). Derived, so it goes when someone
 *   reassigns; nothing is stored or closed by hand.
 *
 * Three more kinds come with the decision (#570), each from one read:
 *
 * - "Vendor review to decide", for the reviewer (a Compliance Manager) of an open review that is submitted and not returned. It goes
 *   when the review is decided or returned.
 * - "Escalated Vendor review", for the Admin or Compliance Manager an escalation names: the Vendor, the due date and the rationale,
 *   until they acknowledge it.
 * - "Vendor follow-up", for the owner of a follow-up action not yet done, whoever they are: the action, the Vendor name and the due
 *   date only, linking to the follow-up page, which shows nothing of the review to someone who can't see it.
 *
 * "Vendor review due" links to the review page (#569) and shows "Returned for updates" once the reviewer has sent the review back; "Reassign Vendor review" links to the Vendor page, where the review programme shows to exactly these people.
 */
export async function getVendorReviewTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  const today = utcToday(now);
  return prisma.$transaction(async (tx) => {
    const due = await tx.vendorReview.findMany({
      where: { ownerId: user.id, state: "OPEN", vendor: { critical: true } },
      select: { id: true, dueDate: true, openedAt: true, returnedAt: true, vendor: { select: { id: true, name: true } } },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    });
    const rows: TaskRow[] = due.map((review) => {
      const overdue = isOverdue(review.dueDate, today);
      return {
        id: `${review.id}:vendor-review-due`,
        kind: "Vendor review",
        title: review.vendor.name,
        subtitle: `You are the relationship owner · due ${formatDay(review.dueDate.toISOString())}`,
        tone: overdue ? "danger" : "warn",
        status: review.returnedAt ? "Returned for updates" : overdue ? "Overdue" : "Due",
        updatedAt: review.openedAt,
        href: `/vendors/${review.vendor.id}/reviews/${review.id}`,
      };
    });

    if (user.role === "COMPLIANCE_MANAGER") {
      const toDecide = await tx.vendorReview.findMany({
        where: { reviewerId: user.id, state: "OPEN", submittedAt: { not: null } },
        select: { id: true, dueDate: true, submittedAt: true, vendor: { select: { id: true, name: true } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      });
      for (const review of toDecide) {
        rows.push({
          id: `${review.id}:vendor-review-decide`,
          kind: "Vendor review",
          title: review.vendor.name,
          subtitle: `Submitted for your decision · due ${formatDay(review.dueDate.toISOString())}`,
          tone: isOverdue(review.dueDate, today) ? "danger" : "warn",
          status: "Vendor review to decide",
          updatedAt: review.submittedAt ?? undefined,
          href: `/vendors/${review.vendor.id}/reviews/${review.id}`,
        });
      }
    }

    if (isEscalationRecipient({ role: user.role, deactivatedAt: null })) {
      const escalated = await tx.vendorReview.findMany({
        where: { escalatedToId: user.id, decision: "ESCALATED", escalationAcknowledgedAt: null },
        select: { id: true, dueDate: true, decidedAt: true, decisionRationale: true, vendor: { select: { id: true, name: true } } },
        orderBy: [{ decidedAt: "asc" }, { id: "asc" }],
      });
      for (const review of escalated) {
        const rationale = review.decisionRationale ?? "";
        rows.push({
          id: `${review.id}:vendor-review-escalated`,
          kind: "Vendor review",
          title: review.vendor.name,
          subtitle: `Escalated · due ${formatDay(review.dueDate.toISOString())} · ${rationale.length > 240 ? `${rationale.slice(0, 240)}…` : rationale}`,
          tone: "danger",
          status: "Escalated Vendor review",
          updatedAt: review.decidedAt ?? undefined,
          href: `/vendors/${review.vendor.id}/reviews/${review.id}`,
        });
      }
    }

    const followUps = await tx.vendorReviewFollowUp.findMany({
      where: { ownerId: user.id, doneAt: null },
      select: { id: true, title: true, dueDate: true, createdAt: true, vendor: { select: { id: true, name: true } } },
      orderBy: [{ dueDate: "asc" }, { id: "asc" }],
    });
    for (const followUp of followUps) {
      const overdue = isOverdue(followUp.dueDate, today);
      rows.push({
        id: `${followUp.id}:vendor-follow-up`,
        kind: "Vendor follow-up",
        title: followUp.title,
        subtitle: `${followUp.vendor.name} · due ${formatDay(followUp.dueDate.toISOString())}`,
        tone: overdue ? "danger" : "warn",
        status: overdue ? "Overdue" : "Follow-up due",
        updatedAt: followUp.createdAt,
        href: `/vendors/${followUp.vendor.id}/follow-ups/${followUp.id}`,
      });
    }

    if (user.role === "COMPLIANCE_MANAGER") {
      // An escalation whose recipient is no longer an active Admin or Compliance Manager: any Compliance Manager can acknowledge it.
      const orphaned = await tx.vendorReview.findMany({
        where: {
          decision: "ESCALATED",
          escalationAcknowledgedAt: null,
          escalatedTo: { OR: [{ deactivatedAt: { not: null } }, { role: { notIn: ["ADMIN", "COMPLIANCE_MANAGER"] } }] },
        },
        select: { id: true, dueDate: true, decidedAt: true, decisionRationale: true, vendor: { select: { id: true, name: true } } },
        orderBy: [{ decidedAt: "asc" }, { id: "asc" }],
      });
      for (const review of orphaned) {
        const rationale = review.decisionRationale ?? "";
        rows.push({
          id: `${review.id}:vendor-review-escalation-orphaned`,
          kind: "Vendor review",
          title: review.vendor.name,
          subtitle: `Its recipient is unavailable · due ${formatDay(review.dueDate.toISOString())} · ${rationale.length > 240 ? `${rationale.slice(0, 240)}…` : rationale}`,
          tone: "danger",
          status: "Escalation needs a new recipient",
          updatedAt: review.decidedAt ?? undefined,
          href: `/vendors/${review.vendor.id}/reviews/${review.id}`,
        });
      }
      // A follow-up not done whose owner is deactivated: Compliance Managers can still mark it done.
      const ownerless = await tx.vendorReviewFollowUp.findMany({
        where: { doneAt: null, owner: { deactivatedAt: { not: null } } },
        select: { id: true, title: true, dueDate: true, createdAt: true, vendor: { select: { id: true, name: true } } },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      });
      for (const followUp of ownerless) {
        rows.push({
          id: `${followUp.id}:vendor-follow-up-ownerless`,
          kind: "Vendor follow-up",
          title: followUp.title,
          subtitle: `${followUp.vendor.name} · due ${formatDay(followUp.dueDate.toISOString())}`,
          tone: "danger",
          status: "Vendor follow-up without an owner",
          updatedAt: followUp.createdAt,
          href: `/vendors/${followUp.vendor.id}/follow-ups/${followUp.id}`,
        });
      }
    }

    if (canManageVendorReviews(user)) {
      const unavailable = await tx.vendorReviewProgramme.findMany({
        where: {
          stoppedAt: null,
          vendor: { critical: true, retiredAt: null },
          OR: [{ owner: { deactivatedAt: { not: null } } }, { reviewer: { deactivatedAt: { not: null } } }, { reviewer: { role: { not: "COMPLIANCE_MANAGER" } } }],
        },
        select: {
          vendorId: true,
          updatedAt: true,
          vendor: { select: { name: true } },
          owner: { select: { name: true, deactivatedAt: true } },
          reviewer: { select: { name: true, role: true, deactivatedAt: true } },
        },
        orderBy: [{ updatedAt: "desc" }, { vendorId: "asc" }],
      });
      for (const programme of unavailable) {
        const who: string[] = [];
        if (programme.owner.deactivatedAt) who.push(`the relationship owner ${programme.owner.name} ${DEACTIVATED_MARK}`);
        if (programme.reviewer.deactivatedAt) who.push(`the reviewer ${programme.reviewer.name} ${DEACTIVATED_MARK}`);
        else if (programme.reviewer.role !== "COMPLIANCE_MANAGER") who.push(`the reviewer ${programme.reviewer.name} is no longer a Compliance Manager`);
        rows.push({
          id: `${programme.vendorId}:vendor-review-reassign`,
          kind: "Vendor review",
          title: programme.vendor.name,
          subtitle: `Unavailable: ${who.join(" and ")}`,
          tone: "warn",
          status: "Reassign Vendor review",
          updatedAt: programme.updatedAt,
          href: `/vendors/${programme.vendorId}`,
        });
      }
    }
    return rows;
  }, READ_SNAPSHOT);
}
