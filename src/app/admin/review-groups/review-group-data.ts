import { ACTIVE_USER } from "@/lib/active-user";
import { systemsWithFrameworkInScope } from "@/lib/effective-framework-scope";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { reviewGroupInclude } from "@/lib/review-groups";

/**
 * Everything the Review Groups register shows, read in one RepeatableRead snapshot. "Systems in scope" counts Systems of any
 * status with the Framework in their effective scope (declared or through a Compliance Boundary), which is what a member of
 * the group sees; a group's figure counts each System once however many of its Frameworks it has.
 */
export async function loadReviewGroupRegister() {
  return prisma.$transaction(async (tx) => {
    const groups = await tx.reviewGroup.findMany({ orderBy: { name: "asc" }, include: reviewGroupInclude });
    // An Internal Auditor can't be a member, so they are not offered.
    const users = await tx.user.findMany({
      where: { role: { not: "INTERNAL_AUDITOR" }, ...ACTIVE_USER },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
    // The base Framework can't be tied.
    const frameworks = await tx.framework.findMany({
      where: { isBase: false },
      select: { id: true, name: true, version: true, reviewGroupId: true },
      orderBy: [{ name: "asc" }, { version: "asc" }],
    });
    const systemsByGroup: Record<string, number> = {};
    for (const group of groups) {
      systemsByGroup[group.id] = group.frameworks.length === 0 ? 0 : await tx.system.count({ where: systemsWithFrameworkInScope({ reviewGroupId: group.id }) });
    }
    const systemsByFramework: Record<string, number> = {};
    for (const framework of frameworks) {
      systemsByFramework[framework.id] = await tx.system.count({ where: systemsWithFrameworkInScope({ id: framework.id }) });
    }
    return { groups, users, frameworks, systemsByGroup, systemsByFramework };
  }, READ_SNAPSHOT);
}

export type ReviewGroupRegisterData = Awaited<ReturnType<typeof loadReviewGroupRegister>>;
