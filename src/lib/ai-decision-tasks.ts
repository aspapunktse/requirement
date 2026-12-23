import type { UserRole } from "@prisma/client";
import { loadAiAccess } from "@/lib/ai-use-cases";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import type { TaskRow } from "@/lib/task-row";

/**
 * The "My tasks" rows of AI use case reviews (#655): one for each use case pending review that the user may decide, so a member of the
 * AI Review Group who can see its System and owns neither it nor the System. Derived on every read, so a row goes when the use case is
 * decided and comes back when a change re-opens it.
 */
export async function getAiDecisionTasks(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  return prisma.$transaction(async (tx) => {
    const access = await loadAiAccess(tx, user);
    if (!access.groupSet || !access.isGroupMember) return [];
    const useCases = await tx.aiUseCase.findMany({
      where: {
        reviewStatus: "PENDING_REVIEW",
        ownerId: { not: user.id },
        system: { AND: [await visibleSystemsWhere(user, tx), { ownerId: { not: user.id } }] },
      },
      select: { id: true, name: true, updatedAt: true, system: { select: { name: true } } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return useCases.map((useCase): TaskRow => ({
      id: `${useCase.id}:ai-review`,
      kind: "AI use case review",
      title: useCase.name,
      subtitle: `Approve or reject it: ${useCase.system.name}`,
      tone: "warn",
      status: "Pending review",
      updatedAt: useCase.updatedAt,
      href: `/systems/ai-use-cases/${useCase.id}`,
    }));
  }, READ_SNAPSHOT);
}
