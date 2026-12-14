import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/components/ui/TaskTable";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { canManageVendorReviews, isOverdue, utcToday } from "@/lib/vendor-review-rules";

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
