import type { FrameworkStatus, Prisma, UserRole } from "@prisma/client";
import { frameworkLabel } from "@/lib/framework-label";
import { visibleOrOwnedFrameworksWhere } from "@/lib/frameworks";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { loadVersionImpact, type VersionImpact } from "@/lib/regulatory-change-impact";
import type { OwnerTab } from "@/lib/regulatory-change-register-rules";
import { canRecordRegulatoryChange, listReadableChanges, type RegulatoryChangeListItem } from "@/lib/regulatory-changes";
import { canBeControlOwner } from "@/lib/system-permissions";

/**
 * What the Regulatory Change pages read (#632): the register, and the Framework Owner view. Read-only, one snapshot each. Changes come
 * through `listReadableChanges` and Frameworks through `visibleOrOwnedFrameworksWhere`, so no rule of its own decides what is seen.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;

/**
 * The Framework Owner view is for Compliance Managers and Admins (every Framework they can see), and for a User who owns a non-base
 * Framework (only those). A strictly read-only role can't write a change even as the recorded owner, so it isn't offered the view.
 */
async function ownerViewScope(tx: Db, user: Actor): Promise<Prisma.FrameworkWhereInput | null> {
  if (user.role === "COMPLIANCE_MANAGER" || user.role === "ADMIN") return visibleOrOwnedFrameworksWhere(user);
  if (!canBeControlOwner(user)) return null;
  const owned = { isBase: false, ownerId: user.id };
  return (await tx.framework.count({ where: owned })) > 0 ? owned : null;
}

export type RegisterData = {
  items: RegulatoryChangeListItem[];
  canCreate: boolean;
  canOpenFrameworkView: boolean;
  /** Framework Owner names of the listed Frameworks the viewer can see. */
  frameworkOwners: Record<string, string>;
};

export async function loadRegister(user: Actor, now = new Date()): Promise<RegisterData> {
  return prisma.$transaction(async (tx) => {
    const items = await listReadableChanges(tx, user, now);
    const frameworks = await tx.framework.findMany({
      where: { AND: [{ id: { in: [...new Set(items.map((item) => item.frameworkId))] } }, visibleOrOwnedFrameworksWhere(user)] },
      select: { id: true, owner: { select: { name: true } } },
    });
    return {
      items,
      canCreate: await canRecordRegulatoryChange(tx, user),
      canOpenFrameworkView: (await ownerViewScope(tx, user)) !== null,
      frameworkOwners: Object.fromEntries(frameworks.flatMap((framework) => (framework.owner ? [[framework.id, framework.owner.name]] : []))),
    };
  }, READ_SNAPSHOT);
}

export type FrameworkCard = { id: string; label: string; status: FrameworkStatus; ownerName: string | null; mine: boolean };

export type FrameworkViewData = {
  cards: FrameworkCard[];
  /** The readable changes of the Frameworks on the cards. */
  items: RegulatoryChangeListItem[];
  picked: FrameworkCard | null;
  /** The visible Drafts that supersede the picked Framework. */
  drafts: { id: string; label: string }[];
  draftId: string | null;
  /** The picked Draft compared with the picked Framework; null without a Draft, or away from the Version diff tab. */
  diff: VersionImpact | null;
  /** The open changes that link the picked Draft. */
  explainedBy: { id: string; title: string }[];
};

/**
 * The Framework Owner view, or null when the viewer isn't offered it. A Framework or Draft asked for that isn't among those on offer is
 * ignored. A Draft gets a card of its own only when the Framework it supersedes has none, or changes are recorded against it.
 */
export async function loadFrameworkView(
  user: Actor,
  query: { framework: string | null; draft: string | null; tab: OwnerTab },
  now = new Date(),
): Promise<FrameworkViewData | null> {
  return prisma.$transaction(async (tx) => {
    const scope = await ownerViewScope(tx, user);
    if (!scope) return null;
    const frameworks = await tx.framework.findMany({
      where: scope,
      select: { id: true, name: true, version: true, status: true, isBase: true, ownerId: true, supersedesId: true, owner: { select: { name: true } } },
      orderBy: [{ name: "asc" }, { version: "asc" }, { id: "asc" }],
    });
    const inScope = new Set(frameworks.map((framework) => framework.id));
    const items = (await listReadableChanges(tx, user, now)).filter((item) => inScope.has(item.frameworkId));
    const withChanges = new Set(items.map((item) => item.frameworkId));
    const shown = frameworks.filter(
      (framework) => framework.status !== "DRAFT" || withChanges.has(framework.id) || !framework.supersedesId || !inScope.has(framework.supersedesId),
    );
    const cards: FrameworkCard[] = shown
      .map((framework) => ({
        id: framework.id,
        label: frameworkLabel(framework),
        status: framework.status,
        ownerName: framework.owner?.name ?? null,
        mine: framework.ownerId === user.id,
      }))
      .sort((a, b) => Number(b.mine) - Number(a.mine));
    const picked = cards.find((card) => card.id === query.framework) ?? cards[0] ?? null;
    if (!picked) return { cards, items, picked, drafts: [], draftId: null, diff: null, explainedBy: [] };

    const versionSelect = { id: true, name: true, version: true, isBase: true } satisfies Prisma.FrameworkSelect;
    const draftRows = await tx.framework.findMany({
      where: { supersedesId: picked.id, status: "DRAFT", ...visibleOrOwnedFrameworksWhere(user) },
      select: versionSelect,
      orderBy: [{ name: "asc" }, { version: "asc" }, { id: "asc" }],
    });
    const draft = draftRows.find((row) => row.id === query.draft) ?? draftRows[0] ?? null;
    let diff: VersionImpact | null = null;
    let explainedBy: { id: string; title: string }[] = [];
    if (draft && query.tab === "diff") {
      const current = shown.find((framework) => framework.id === picked.id)!;
      diff = await loadVersionImpact(tx, user, current, draft);
      const openIds = items.filter((item) => item.frameworkId === picked.id && item.closedAt === null).map((item) => item.id);
      explainedBy = await tx.regulatoryChange.findMany({
        where: { id: { in: openIds }, answeringFrameworkId: draft.id },
        select: { id: true, title: true },
        orderBy: [{ title: "asc" }, { id: "asc" }],
      });
    }
    return { cards, items, picked, drafts: draftRows.map((row) => ({ id: row.id, label: frameworkLabel(row) })), draftId: draft?.id ?? null, diff, explainedBy };
  }, READ_SNAPSHOT);
}
