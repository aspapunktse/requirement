import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { TaskRow } from "@/lib/task-row";
import { acknowledgementChain, coveringAcknowledgement, versionLabel } from "@/lib/organization-policy-rules";

/**
 * The "My tasks" rows of Organization Policy versions to acknowledge (#612, slice 3 of #552), derived on every read, never stored
 * (the rule is in `organization-policy-acknowledgements.ts`): one row per policy the User reads whose current version none of their
 * acknowledgements covers. It goes the moment they acknowledge, and for a deactivated User, a role no longer among the readers or a
 * policy with nothing current there is none. Nothing here reaches a System, Control status or score.
 */
export async function getPolicyAcknowledgementTasks(user: { id: string; role: UserRole }, now = new Date()): Promise<TaskRow[]> {
  return prisma.$transaction(async (tx) => {
    const self = await tx.user.findUnique({ where: { id: user.id }, select: { role: true, deactivatedAt: true } });
    if (!self || self.deactivatedAt) return [];
    const policies = await tx.organizationPolicy.findMany({
      where: { OR: [{ audience: "ALL_USERS" }, { audience: "ROLES", audienceRoles: { has: self.role } }], versions: { some: { state: "APPROVED" } } },
      select: {
        id: true,
        title: true,
        versions: { select: { id: true, state: true, revision: true, versionMajor: true, versionMinor: true, publishedOn: true, approvedAt: true } },
      },
    });
    const candidates = policies.map((policy) => ({ policy, chain: acknowledgementChain(policy.versions, now) })).filter((p) => p.chain.length > 0);
    if (candidates.length === 0) return [];
    const acks = await tx.organizationPolicyAcknowledgement.findMany({
      where: { userId: user.id, versionId: { in: candidates.flatMap((p) => p.chain.map((v) => v.id)) } },
      select: { versionId: true },
    });
    const rows: TaskRow[] = [];
    for (const { policy, chain } of candidates) {
      if (coveringAcknowledgement(chain, acks)) continue;
      const current = chain[0];
      const label = versionLabel(current.versionMajor!, current.versionMinor!);
      rows.push({
        id: `${current.id}:policy-acknowledgement`,
        kind: "Policy acknowledgement",
        title: policy.title,
        subtitle: `Read version ${label} and acknowledge it`,
        tone: "accent",
        status: "To acknowledge",
        updatedAt: current.approvedAt ?? undefined,
        href: `/organization/policies/${policy.id}`,
      });
    }
    return rows.sort((a, b) => a.title.localeCompare(b.title) || (a.id < b.id ? -1 : 1));
  }, READ_SNAPSHOT);
}
