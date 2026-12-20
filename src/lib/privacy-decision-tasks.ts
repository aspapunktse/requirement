import type { UserRole } from "@prisma/client";
import { loadActivityAccess } from "@/lib/processing-activities";
import { deriveProcessingState } from "@/lib/processing-activity-rules";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of privacy decisions (#647, slice 2 of #557): one row for each Processing Activity waiting on the user, for a
 * member of the Privacy Review Group who may decide it (so not one who owns a linked System). Derived on every read from the
 * decisions of the activity's current cycle, never stored or closed by hand, so a row goes the moment the step is decided and comes
 * back when a material change re-opens screening:
 *
 * - "Needs screening": no screening in the current cycle.
 * - "DPIA pending": screened as required, no DPIA decision yet.
 *
 * Nothing here reaches a System, Control status, score, gate or ATO.
 */
export async function getPrivacyDecisionTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  return prisma.$transaction(async (tx) => {
    const access = await loadActivityAccess(tx, user);
    if (!access.groupSet || !access.isPrivacyMember) return [];
    const activities = await tx.processingActivity.findMany({
      where: { systems: { none: { system: { ownerId: user.id } } } },
      select: {
        id: true,
        name: true,
        updatedAt: true,
        decisionCycle: true,
        decisions: { select: { cycle: true, step: true, outcome: true, decidedAt: true } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const rows: TaskRow[] = [];
    for (const activity of activities) {
      const current = activity.decisions.filter((decision) => decision.cycle === activity.decisionCycle);
      const state = deriveProcessingState(current);
      if (state !== "NEEDS_SCREENING" && state !== "DPIA_IN_PROGRESS") continue;
      const screening = state === "NEEDS_SCREENING";
      rows.push({
        id: `${activity.id}:${screening ? "privacy-screening" : "privacy-dpia"}`,
        kind: screening ? "Privacy screening" : "DPIA",
        title: activity.name,
        subtitle: screening ? "Screen it: is a DPIA required?" : "Screened as DPIA required: record the DPIA decision",
        tone: "warn",
        status: screening ? "Needs screening" : "DPIA pending",
        updatedAt: screening ? activity.updatedAt : current.find((decision) => decision.step === "SCREENING")?.decidedAt ?? activity.updatedAt,
        href: `/systems/processing-activities/${activity.id}`,
      });
    }
    return rows;
  }, READ_SNAPSHOT);
}
