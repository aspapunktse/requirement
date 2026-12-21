import { Prisma, type AiUseCaseHistoryKind, type UserRole } from "@prisma/client";
import { readAppSettings } from "@/lib/app-settings";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { RISK_TIER_LABELS, type ReviewStatusValue, type RiskTierValue, type UseCaseCreateInput, type UseCaseUpdateInput } from "@/lib/ai-use-case-rules";

/**
 * The AI Use Case record (#654, slice 1 of #559; working name): who may read and edit it, reading it, creating and changing it. Every
 * write and its history row commit in one transaction, every query on `tx`. An AI Use Case changes no Control Assessment, score, staged
 * gate, ATO or Change Review.
 *
 * - **Read:** whoever can see the use case's System (`visibleSystemsWhere`). Anyone else gets "not found", exactly as for an id that
 *   doesn't exist, whatever their part in the use case.
 * - **Edit:** a reader who is the use case's owner, the System's owner, a member of the AI Review Group (an App Setting, by the group's id)
 *   or an Admin. Any other reader gets 403.
 * - **Create:** the same, except the owner of the use case-to-be: a User who sees the System and is its owner, an AI Review Group member or
 *   an Admin. The owner they name may be any active User.
 * - **Information Types:** must exist and be declared by the System. One already linked stays even if the System stops declaring it.
 * - History is shown to editors only. The review status is PENDING_REVIEW for every use case in this slice; slice 2 (#655) decides it.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;

/** The AI Review Group's id; null while unset or after that group was deleted (the setting then reads as unset). */
export async function readAiReviewGroupId(tx: Db): Promise<string | null> {
  const setting = (await readAppSettings(tx)).find((entry) => entry.key === "ai.reviewGroup");
  return typeof setting?.value === "string" && setting.value !== "" ? setting.value : null;
}

/** Is `userId` a member of the AI Review Group? False while no group is chosen. Slice 2 (#655) decides with this. */
export async function isAiReviewGroupMember(userId: string, tx: Db): Promise<boolean> {
  const groupId = await readAiReviewGroupId(tx);
  return groupId ? (await tx.reviewGroup.count({ where: { id: groupId, members: { some: { id: userId } } } })) > 0 : false;
}

export type AiAccess = { isAdmin: boolean; isGroupMember: boolean; /** An AI Review Group is chosen (and still exists). */ groupSet: boolean; groupName: string | null };

export async function loadAiAccess(tx: Db, user: Actor): Promise<AiAccess> {
  const groupId = await readAiReviewGroupId(tx);
  const group = groupId ? await tx.reviewGroup.findUnique({ where: { id: groupId }, select: { name: true, members: { where: { id: user.id }, select: { id: true } } } }) : null;
  return { isAdmin: user.role === "ADMIN", isGroupMember: (group?.members.length ?? 0) > 0, groupSet: group !== null, groupName: group?.name ?? null };
}

export const canEditUseCase = (access: AiAccess, user: Actor, ownerId: string, systemOwnerId: string) =>
  access.isAdmin || access.isGroupMember || ownerId === user.id || systemOwnerId === user.id;

export type UseCaseView = {
  id: string;
  name: string;
  system: { id: string; name: string };
  owner: { id: string; name: string; deactivated: boolean };
  intendedUse: string;
  modelReference: string;
  dataCategories: string[];
  informationTypes: { id: string; name: string }[];
  humanOversight: string;
  riskTier: RiskTierValue;
  reviewStatus: ReviewStatusValue;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  /** An AI Review Group is chosen; false means no one can decide yet. */
  groupSet: boolean;
  /** Newest first; null for a reader who can't edit. */
  history: { id: string; kind: AiUseCaseHistoryKind; detail: string; actorName: string | null; createdAt: string }[] | null;
};

export type UseCaseListItem = {
  id: string;
  name: string;
  systemId: string;
  systemName: string;
  ownerName: string;
  riskTier: RiskTierValue;
  reviewStatus: ReviewStatusValue;
  canEdit: boolean;
  updatedAt: string;
};

export type UseCaseRegister = { items: UseCaseListItem[]; groupSet: boolean; groupName: string | null; isGroupMember: boolean };

const USE_CASE_INCLUDE = {
  system: { select: { id: true, name: true, ownerId: true } },
  owner: { select: { id: true, name: true, deactivatedAt: true } },
  informationTypes: { include: { informationType: { select: { id: true, name: true } } } },
} satisfies Prisma.AiUseCaseInclude;

type UseCaseRow = Prisma.AiUseCaseGetPayload<{ include: typeof USE_CASE_INCLUDE }>;

/** Can the viewer see this System? The use case reads by the System's visibility. */
const canSeeSystem = async (tx: Db, user: Actor, systemId: string) => (await tx.system.count({ where: { AND: [{ id: systemId }, await visibleSystemsWhere(user, tx)] } })) > 0;

async function toView(tx: Db, user: Actor, access: AiAccess, row: UseCaseRow): Promise<UseCaseView> {
  const canEdit = canEditUseCase(access, user, row.ownerId, row.system.ownerId);
  const history = canEdit ? await tx.aiUseCaseHistory.findMany({ where: { useCaseId: row.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }) : null;
  const actors = history ? await tx.user.findMany({ where: { id: { in: [...new Set(history.map((entry) => entry.actorId))] } }, select: { id: true, name: true } }) : [];
  const actorName = new Map(actors.map((actor) => [actor.id, actor.name]));
  return {
    id: row.id,
    name: row.name,
    system: { id: row.system.id, name: row.system.name },
    owner: { id: row.owner.id, name: row.owner.name, deactivated: row.owner.deactivatedAt !== null },
    intendedUse: row.intendedUse,
    modelReference: row.modelReference,
    dataCategories: row.dataCategories,
    informationTypes: row.informationTypes.map((link) => link.informationType).sort((a, b) => a.name.localeCompare(b.name)),
    humanOversight: row.humanOversight,
    riskTier: row.riskTier,
    reviewStatus: row.reviewStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canEdit,
    groupSet: access.groupSet,
    history: history
      ? history.map((entry) => ({ id: entry.id, kind: entry.kind, detail: entry.detail, actorName: actorName.get(entry.actorId) ?? null, createdAt: entry.createdAt.toISOString() }))
      : null,
  };
}

/**
 * The use cases the viewer may read (those on a System they can see), by System then name; with `systemId`, only that System's, and an
 * unseen System reads as having none. Also whether an AI Review Group is chosen and whether the viewer is in it.
 */
export async function loadUseCaseRegister(user: Actor, systemId?: string): Promise<UseCaseRegister> {
  return prisma.$transaction(async (tx) => {
    const access = await loadAiAccess(tx, user);
    const rows = await tx.aiUseCase.findMany({
      where: { AND: [{ system: await visibleSystemsWhere(user, tx) }, systemId ? { systemId } : {}] },
      include: USE_CASE_INCLUDE,
      orderBy: [{ system: { name: "asc" } }, { name: "asc" }, { id: "asc" }],
    });
    return {
      groupSet: access.groupSet,
      groupName: access.groupName,
      isGroupMember: access.isGroupMember,
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        systemId: row.system.id,
        systemName: row.system.name,
        ownerName: row.owner.name,
        riskTier: row.riskTier,
        reviewStatus: row.reviewStatus,
        canEdit: canEditUseCase(access, user, row.ownerId, row.system.ownerId),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }, READ_SNAPSHOT);
}

/** One use case the viewer may read, or null when it doesn't exist or its System can't be seen (the two look the same). */
export async function readAiUseCase(tx: Db, user: Actor, id: string): Promise<UseCaseView | null> {
  const row = await tx.aiUseCase.findUnique({ where: { id }, include: USE_CASE_INCLUDE });
  if (!row || !(await canSeeSystem(tx, user, row.systemId))) return null;
  return toView(tx, user, await loadAiAccess(tx, user), row);
}

export async function readAiUseCaseFor(user: Actor, id: string) {
  return prisma.$transaction((tx) => readAiUseCase(tx, user, id), READ_SNAPSHOT);
}

/** What the forms offer: the Systems the viewer can see (each with the Information Types it declares) and active Users. */
export type UseCaseChoices = {
  systems: { id: string; name: string; informationTypes: { id: string; name: string }[] }[];
  users: { id: string; name: string }[];
};

export async function loadUseCaseChoices(user: Actor): Promise<UseCaseChoices> {
  return prisma.$transaction(async (tx) => {
    const [systems, users] = await Promise.all([
      tx.system.findMany({
        where: await visibleSystemsWhere(user, tx),
        select: { id: true, name: true, informationTypes: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
        orderBy: { name: "asc" },
      }),
      tx.user.findMany({ where: { deactivatedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return { systems, users };
  }, READ_SNAPSHOT);
}

export type UseCaseWriteResult = { ok: true; useCase: UseCaseView; changed: boolean } | { ok: false; status: 400 | 403 | 404; error: string };

const refuse = (status: 400 | 403 | 404, error: string) => ({ ok: false as const, status, error });
const NOT_FOUND = "AI Use Case not found";

async function checkOwner(tx: Db, ownerId: string): Promise<string | null> {
  const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { deactivatedAt: true } });
  return !owner || owner.deactivatedAt !== null ? "The owner must be an active User" : null;
}

/** Information Types newly linked must exist and be declared by the System. Ones in `keep` (already linked) are not checked again. */
async function checkInformationTypes(tx: Db, systemId: string, ids: string[], keep: Set<string>): Promise<string | null> {
  const fresh = ids.filter((id) => !keep.has(id));
  if (fresh.length === 0) return null;
  const existing = await tx.informationType.count({ where: { id: { in: fresh } } });
  if (existing !== fresh.length) return "A linked Information Type does not exist";
  const declared = await tx.informationType.count({ where: { id: { in: fresh }, systems: { some: { id: systemId } } } });
  return declared === fresh.length ? null : "A linked Information Type must be declared by the System";
}

const joinNames = (names: string[]) => names.join(", ");
const listChange = (label: string, added: string[], removed: string[]) =>
  `${label}: ${[added.length ? `added ${joinNames(added)}` : "", removed.length ? `removed ${joinNames(removed)}` : ""].filter(Boolean).join("; ")}`;

/**
 * Creates a use case and its CREATED history row. The System must be one the creator can see (a hidden one reads as missing, 400); the
 * creator must be its owner, an AI Review Group member or an Admin (403 otherwise). Nothing is written when anything is refused.
 */
export async function createAiUseCase(user: Actor, input: UseCaseCreateInput): Promise<UseCaseWriteResult> {
  return prisma.$transaction(async (tx) => {
    const system = await tx.system.findFirst({ where: { AND: [{ id: input.systemId }, await visibleSystemsWhere(user, tx)] }, select: { id: true, ownerId: true } });
    if (!system) return refuse(400, "The System does not exist");
    const access = await loadAiAccess(tx, user);
    if (!access.isAdmin && !access.isGroupMember && system.ownerId !== user.id) return refuse(403, "Only the System's owner, an AI Review Group member or an Admin can add an AI Use Case");
    const ownerProblem = await checkOwner(tx, input.ownerId);
    if (ownerProblem) return refuse(400, ownerProblem);
    const typeProblem = await checkInformationTypes(tx, system.id, input.informationTypeIds, new Set());
    if (typeProblem) return refuse(400, typeProblem);

    const created = await tx.aiUseCase.create({
      data: {
        name: input.name,
        systemId: system.id,
        ownerId: input.ownerId,
        intendedUse: input.intendedUse,
        modelReference: input.modelReference,
        dataCategories: input.dataCategories,
        humanOversight: input.humanOversight,
        riskTier: input.riskTier,
        reviewStatus: "PENDING_REVIEW",
        createdById: user.id,
        informationTypes: { create: input.informationTypeIds.map((informationTypeId) => ({ informationTypeId })) },
      },
      select: { id: true },
    });
    await tx.aiUseCaseHistory.create({ data: { useCaseId: created.id, kind: "CREATED", detail: `Created "${input.name}" as ${RISK_TIER_LABELS[input.riskTier]} risk`, actorId: user.id } });
    const row = await tx.aiUseCase.findUniqueOrThrow({ where: { id: created.id }, include: USE_CASE_INCLUDE });
    return { ok: true as const, changed: true, useCase: await toView(tx, user, access, row) };
  });
}

/**
 * Changes a use case: the fields sent, and a list sent replaces the stored list. The row is locked first, so two edits can't interleave.
 * Anyone who can't see its System gets 404 and a reader who may not edit gets 403, with nothing written for either. One history row says
 * what changed; changing nothing writes none and returns `changed: false`.
 */
export async function updateAiUseCase(user: Actor, id: string, input: UseCaseUpdateInput): Promise<UseCaseWriteResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "AiUseCase" WHERE "id" = ${id} FOR UPDATE`;
    if (locked.length === 0) return refuse(404, NOT_FOUND);
    const row = await tx.aiUseCase.findUniqueOrThrow({ where: { id }, include: USE_CASE_INCLUDE });
    if (!(await canSeeSystem(tx, user, row.systemId))) return refuse(404, NOT_FOUND);
    const access = await loadAiAccess(tx, user);
    if (!canEditUseCase(access, user, row.ownerId, row.system.ownerId)) return refuse(403, "Only the owner, the System's owner, an AI Review Group member or an Admin can change an AI Use Case");

    const ownerChanges = input.ownerId !== undefined && input.ownerId !== row.ownerId;
    if (ownerChanges) {
      const ownerProblem = await checkOwner(tx, input.ownerId!);
      if (ownerProblem) return refuse(400, ownerProblem);
    }
    const current = new Set(row.informationTypes.map((link) => link.informationTypeId));
    if (input.informationTypeIds) {
      const typeProblem = await checkInformationTypes(tx, row.systemId, input.informationTypeIds, current);
      if (typeProblem) return refuse(400, typeProblem);
    }

    const changes: string[] = [];
    const data: Prisma.AiUseCaseUpdateInput = {};
    if (input.name !== undefined && input.name !== row.name) {
      data.name = input.name;
      changes.push(`Name changed from "${row.name}" to "${input.name}"`);
    }
    if (ownerChanges) {
      const next = await tx.user.findUniqueOrThrow({ where: { id: input.ownerId! }, select: { name: true } });
      data.owner = { connect: { id: input.ownerId! } };
      changes.push(`Owner changed from ${row.owner.name} to ${next.name}`);
    }
    if (input.intendedUse !== undefined && input.intendedUse !== row.intendedUse) {
      data.intendedUse = input.intendedUse;
      changes.push("Intended use changed");
    }
    if (input.modelReference !== undefined && input.modelReference !== row.modelReference) {
      data.modelReference = input.modelReference;
      changes.push(`Model reference changed from "${row.modelReference}" to "${input.modelReference}"`);
    }
    if (input.humanOversight !== undefined && input.humanOversight !== row.humanOversight) {
      data.humanOversight = input.humanOversight;
      changes.push("Human oversight changed");
    }
    if (input.riskTier !== undefined && input.riskTier !== row.riskTier) {
      data.riskTier = input.riskTier;
      changes.push(`Risk tier changed from ${RISK_TIER_LABELS[row.riskTier]} to ${RISK_TIER_LABELS[input.riskTier]}`);
    }
    if (input.dataCategories) {
      const before = new Set(row.dataCategories.map((entry) => entry.toLowerCase()));
      const after = new Set(input.dataCategories.map((entry) => entry.toLowerCase()));
      const added = input.dataCategories.filter((entry) => !before.has(entry.toLowerCase()));
      const removed = row.dataCategories.filter((entry) => !after.has(entry.toLowerCase()));
      // A change of case only is a change too: the stored labels are replaced as sent.
      const same = input.dataCategories.length === row.dataCategories.length && input.dataCategories.every((entry, index) => entry === row.dataCategories[index]);
      if (!same) {
        data.dataCategories = { set: input.dataCategories };
        changes.push(added.length === 0 && removed.length === 0 ? "Data categories reordered or renamed" : listChange("Data categories", added, removed));
      }
    }
    if (input.informationTypeIds) {
      const wanted = new Set(input.informationTypeIds);
      const removedIds = [...current].filter((typeId) => !wanted.has(typeId));
      const addedIds = input.informationTypeIds.filter((typeId) => !current.has(typeId));
      if (removedIds.length > 0 || addedIds.length > 0) {
        const nameOf = async (ids: string[]) => (await tx.informationType.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: "asc" } })).map((type) => type.name);
        await tx.aiUseCaseInformationType.deleteMany({ where: { useCaseId: id, informationTypeId: { in: removedIds } } });
        await tx.aiUseCaseInformationType.createMany({ data: addedIds.map((informationTypeId) => ({ useCaseId: id, informationTypeId })) });
        changes.push(listChange("Information Types", await nameOf(addedIds), await nameOf(removedIds)));
      }
    }

    if (changes.length === 0) return { ok: true as const, changed: false, useCase: await toView(tx, user, access, row) };
    await tx.aiUseCase.update({ where: { id }, data: Object.keys(data).length > 0 ? data : { updatedAt: new Date() } });
    await tx.aiUseCaseHistory.create({ data: { useCaseId: id, kind: "EDITED", detail: changes.join("; "), actorId: user.id } });
    const fresh = await tx.aiUseCase.findUniqueOrThrow({ where: { id }, include: USE_CASE_INCLUDE });
    return { ok: true as const, changed: true, useCase: await toView(tx, user, access, fresh) };
  });
}
