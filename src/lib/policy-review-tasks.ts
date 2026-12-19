import type { UserRole } from "@prisma/client";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import { currentOf, scheduleOf } from "@/lib/organization-policies";
import { dayOf } from "@/lib/organization-policy-rules";
import { formatDay } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of the owner's review of an Organization Policy (#613, slice 4 of #552; the #548 evidence-renewal pattern),
 * derived on every read from the policies, their versions and completed reviews (`reviewSchedule`), never stored or closed by hand, so
 * a row goes the moment the review is completed:
 *
 * - "Policy review", for the policy's owner, from 30 days before the next review date ("Review due") and, once the date has passed,
 *   flagged "Overdue", staying open until the review is completed. Not while a REVISE review of the current version has a new version
 *   under way, and not for a policy with no version in force.
 * - "Policy without an owner", for every Compliance Manager, for each policy whose owner is deactivated: nobody owns its review, and
 *   a Compliance Manager (or an Admin) can complete it from the policy page. It shows whether or not the review is due, because a
 *   policy that nobody owns needs a new owner before then. It goes when someone edits the policy to give it an active owner.
 *
 * Nothing here reaches a System, Control status or score.
 */
export async function getPolicyReviewTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  const managesOwnerless = user.role === "COMPLIANCE_MANAGER";
  return prisma.$transaction(async (tx) => {
    const policies = await tx.organizationPolicy.findMany({
      where: { OR: [{ ownerId: user.id }, ...(managesOwnerless ? [{ owner: { deactivatedAt: { not: null } } }] : [])] },
      select: {
        id: true,
        title: true,
        ownerId: true,
        cadenceMonths: true,
        updatedAt: true,
        owner: { select: { name: true, deactivatedAt: true } },
        versions: { select: { id: true, state: true, revision: true, publishedOn: true, versionMajor: true, versionMinor: true } },
        reviews: { select: { versionId: true, outcome: true, completedAt: true } },
      },
      orderBy: [{ title: "asc" }, { id: "asc" }],
    });
    const rows: TaskRow[] = [];
    for (const policy of policies) {
      const href = `/organization/policies/${policy.id}`;
      const ownerDeactivated = policy.owner.deactivatedAt !== null;
      if (ownerDeactivated) {
        if (managesOwnerless) {
          rows.push({
            id: `${policy.id}:policy-no-owner`,
            kind: "Policy",
            title: policy.title,
            subtitle: `The owner ${policy.owner.name} ${DEACTIVATED_MARK}: name a new owner, or complete the review yourself when it is due`,
            tone: "warn",
            status: "Policy without an owner",
            updatedAt: policy.owner.deactivatedAt ?? policy.updatedAt,
            href,
          });
        }
        continue;
      }
      if (policy.ownerId !== user.id || !currentOf(policy.versions, now)) continue;
      const schedule = scheduleOf(policy, now);
      if (schedule.state !== "DUE" && schedule.state !== "OVERDUE") continue;
      const overdue = schedule.state === "OVERDUE";
      rows.push({
        id: `${policy.id}:policy-review`,
        kind: "Policy review",
        title: policy.title,
        subtitle: `You are the owner · review due ${formatDay(`${dayOf(schedule.nextOn!)}T00:00:00.000Z`)}${overdue ? " · Overdue" : ""}`,
        tone: overdue ? "danger" : "warn",
        status: overdue ? "Overdue" : "Review due",
        updatedAt: schedule.opensOn!,
        href,
      });
    }
    return rows;
  }, READ_SNAPSHOT);
}
