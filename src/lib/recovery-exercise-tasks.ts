import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { EXERCISE_RESULT_LABELS } from "@/lib/business-service-recovery-rules";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of Recovery Exercises (#651, slice 2 of #558), derived on every read from the exercises' state, never stored or
 * closed by hand, so a row goes the moment the exercise is decided or resubmitted:
 *
 * - "Awaiting sign-off": for a Risk Owner or an Admin who could sign it off, so not the service's owner and not whoever recorded it.
 * - "Returned": for the service's owner (and whoever recorded it, an Admin), who edits and resubmits it.
 *
 * Nothing here reaches a System, Control status, score, gate or ATO.
 */
export async function getRecoveryExerciseTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  const signer = user.role === "RISK_OWNER" || user.role === "ADMIN";
  return prisma.$transaction(async (tx) => {
    const [toSign, returned] = await Promise.all([
      signer
        ? tx.recoveryExercise.findMany({
            where: { status: "SUBMITTED", recordedById: { not: user.id }, service: { ownerId: { not: user.id } } },
            select: { id: true, date: true, result: true, createdAt: true, serviceId: true, service: { select: { name: true } } },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          })
        : [],
      tx.recoveryExercise.findMany({
        where: { status: "RETURNED", OR: [{ recordedById: user.id }, { service: { ownerId: user.id } }] },
        select: { id: true, date: true, result: true, decidedAt: true, createdAt: true, serviceId: true, service: { select: { name: true } } },
        orderBy: [{ decidedAt: "asc" }, { id: "asc" }],
      }),
    ]);
    const rows: TaskRow[] = [];
    for (const exercise of toSign) {
      rows.push({
        id: `${exercise.id}:exercise-signoff`,
        kind: "Recovery exercise",
        title: exercise.service.name,
        subtitle: `${EXERCISE_RESULT_LABELS[exercise.result]} exercise of ${exercise.date.toISOString().slice(0, 10)}: sign it off or return it`,
        tone: "warn",
        status: "Awaiting sign-off",
        updatedAt: exercise.createdAt,
        href: `/systems/business-services/${exercise.serviceId}#exercises`,
      });
    }
    for (const exercise of returned) {
      rows.push({
        id: `${exercise.id}:exercise-returned`,
        kind: "Recovery exercise",
        title: exercise.service.name,
        subtitle: `${EXERCISE_RESULT_LABELS[exercise.result]} exercise of ${exercise.date.toISOString().slice(0, 10)} was returned: fix it and resubmit`,
        tone: "warn",
        status: "Returned",
        updatedAt: exercise.decidedAt ?? exercise.createdAt,
        href: `/systems/business-services/${exercise.serviceId}#exercises`,
      });
    }
    return rows;
  }, READ_SNAPSHOT);
}
