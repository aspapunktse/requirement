import type { Prisma, UserRole } from "@prisma/client";
import { readAppSettings } from "@/lib/app-settings";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { SAFEGUARD_LABELS, type ActivityCreateInput, type ActivityUpdateInput, type TransferInput, type TransferSafeguardValue } from "@/lib/processing-activity-rules";

/**
 * The Processing Activity record (#646): who may read and edit it, reading it, creating and changing it. Every write and its history
 * row commit in one transaction, every query on `tx`. A Processing Activity changes no Control Assessment, score, gate or ATO.
 *
 * - **Edit:** the activity's owner, members of the Privacy Review Group (an App Setting, by the group's id) and Admins.
 * - **Read:** those, plus the owner of any linked System. Anyone else gets "not found", exactly as for an id that doesn't exist.
 * - A reader sees the linked Systems they can see (`visibleSystemsWhere`) and a count of the rest, never their names. History is
 *   shown to editors only.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;

export type ActivityAccess = { isAdmin: boolean; isPrivacyMember: boolean };

/** The Privacy Review Group's id; null while unset or after that group was deleted. */
export async function readPrivacyReviewGroupId(tx: Db): Promise<string | null> {
  const setting = (await readAppSettings(tx)).find((entry) => entry.key === "privacy.reviewGroup");
  return typeof setting?.value === "string" && setting.value !== "" ? setting.value : null;
}

export async function loadActivityAccess(tx: Db, user: Actor): Promise<ActivityAccess> {
  const groupId = await readPrivacyReviewGroupId(tx);
  const isPrivacyMember = groupId
    ? (await tx.reviewGroup.count({ where: { id: groupId, members: { some: { id: user.id } } } })) > 0
    : false;
  return { isAdmin: user.role === "ADMIN", isPrivacyMember };
}

export const canEditActivity = (access: ActivityAccess, user: Actor, ownerId: string) => access.isAdmin || access.isPrivacyMember || ownerId === user.id;

export type ProcessingActivityView = {
  id: string;
  name: string;
  purpose: string;
  owner: { id: string; name: string; deactivated: boolean };
  categoriesOfPeople: string;
  retention: string;
  recipients: string;
  /** The linked Systems the viewer can see. */
  systems: { id: string; name: string }[];
  /** How many linked Systems the viewer can't see; they are counted, never named. */
  hiddenSystemCount: number;
  informationTypes: { id: string; name: string }[];
  vendors: { id: string; name: string; retired: boolean }[];
  transfers: { id: string; country: string; safeguard: TransferSafeguardValue; vendorId: string | null; vendorName: string | null; note: string | null }[];
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  /** Newest first; null for a reader who can't edit. */
  history: { id: string; kind: "CREATED" | "EDITED"; detail: string; actorName: string | null; createdAt: string }[] | null;
};

export type ProcessingActivityListItem = {
  id: string;
  name: string;
  ownerName: string;
  systemCount: number;
  canEdit: boolean;
  updatedAt: string;
};

const ACTIVITY_INCLUDE = {
  owner: { select: { id: true, name: true, deactivatedAt: true } },
  systems: { select: { systemId: true, system: { select: { id: true, name: true, ownerId: true } } } },
  informationTypes: { select: { informationType: { select: { id: true, name: true } } } },
  vendors: { select: { vendor: { select: { id: true, name: true, retiredAt: true } } } },
  transfers: { orderBy: { position: "asc" }, include: { vendor: { select: { name: true } } } },
} satisfies Prisma.ProcessingActivityInclude;

type ActivityRow = Prisma.ProcessingActivityGetPayload<{ include: typeof ACTIVITY_INCLUDE }>;

/** Reads: the owner, an Admin, a Privacy Review Group member, or the owner of a linked System. */
function canReadActivity(access: ActivityAccess, user: Actor, row: ActivityRow) {
  return canEditActivity(access, user, row.ownerId) || row.systems.some((link) => link.system.ownerId === user.id);
}

async function toView(tx: Db, user: Actor, access: ActivityAccess, row: ActivityRow): Promise<ProcessingActivityView> {
  const canEdit = canEditActivity(access, user, row.ownerId);
  const visible = await tx.system.findMany({ where: { AND: [await visibleSystemsWhere(user, tx), { id: { in: row.systems.map((link) => link.systemId) } }] }, select: { id: true } });
  const visibleIds = new Set(visible.map((system) => system.id));
  const shown = row.systems.filter((link) => visibleIds.has(link.systemId)).map((link) => ({ id: link.system.id, name: link.system.name }));
  const history = canEdit
    ? await tx.processingActivityHistory.findMany({ where: { activityId: row.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] })
    : null;
  const actors = history ? await tx.user.findMany({ where: { id: { in: [...new Set(history.map((entry) => entry.actorId))] } }, select: { id: true, name: true } }) : [];
  const actorName = new Map(actors.map((actor) => [actor.id, actor.name]));
  return {
    id: row.id,
    name: row.name,
    purpose: row.purpose,
    owner: { id: row.owner.id, name: row.owner.name, deactivated: row.owner.deactivatedAt !== null },
    categoriesOfPeople: row.categoriesOfPeople,
    retention: row.retention,
    recipients: row.recipients,
    systems: shown.sort((a, b) => a.name.localeCompare(b.name)),
    hiddenSystemCount: row.systems.length - shown.length,
    informationTypes: row.informationTypes.map((link) => link.informationType).sort((a, b) => a.name.localeCompare(b.name)),
    vendors: row.vendors
      .map((link) => ({ id: link.vendor.id, name: link.vendor.name, retired: link.vendor.retiredAt !== null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    transfers: row.transfers.map((transfer) => ({
      id: transfer.id,
      country: transfer.country,
      safeguard: transfer.safeguard,
      vendorId: transfer.vendorId,
      vendorName: transfer.vendor?.name ?? null,
      note: transfer.note,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canEdit,
    history: history
      ? history.map((entry) => ({ id: entry.id, kind: entry.kind, detail: entry.detail, actorName: actorName.get(entry.actorId) ?? null, createdAt: entry.createdAt.toISOString() }))
      : null,
  };
}

/** The activities the viewer may read, by name. Systems the viewer can't see are counted out of `systemCount`. */
export async function listProcessingActivities(user: Actor): Promise<ProcessingActivityListItem[]> {
  return prisma.$transaction(async (tx) => {
    const access = await loadActivityAccess(tx, user);
    const everything = access.isAdmin || access.isPrivacyMember;
    const rows = await tx.processingActivity.findMany({
      where: everything ? {} : { OR: [{ ownerId: user.id }, { systems: { some: { system: { ownerId: user.id } } } }] },
      include: ACTIVITY_INCLUDE,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const visible = new Set(
      (await tx.system.findMany({ where: { AND: [await visibleSystemsWhere(user, tx), { processingActivities: { some: { activityId: { in: rows.map((row) => row.id) } } } }] }, select: { id: true } })).map((system) => system.id),
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      ownerName: row.owner.name,
      systemCount: row.systems.filter((link) => visible.has(link.systemId)).length,
      canEdit: canEditActivity(access, user, row.ownerId),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }, READ_SNAPSHOT);
}

/** One activity for a viewer, or null when it doesn't exist or they may not read it (the two look the same). */
export async function readProcessingActivity(tx: Db, user: Actor, id: string): Promise<ProcessingActivityView | null> {
  const row = await tx.processingActivity.findUnique({ where: { id }, include: ACTIVITY_INCLUDE });
  if (!row) return null;
  const access = await loadActivityAccess(tx, user);
  return canReadActivity(access, user, row) ? toView(tx, user, access, row) : null;
}

export async function readProcessingActivityFor(user: Actor, id: string) {
  return prisma.$transaction((tx) => readProcessingActivity(tx, user, id), READ_SNAPSHOT);
}

/** What the create and edit form offers: the Systems the viewer can see, every Information Type, active Vendors, active Users. */
export type ActivityChoices = {
  systems: { id: string; name: string }[];
  informationTypes: { id: string; name: string }[];
  vendors: { id: string; name: string }[];
  users: { id: string; name: string }[];
};

export async function loadActivityChoices(user: Actor): Promise<ActivityChoices> {
  return prisma.$transaction(async (tx) => {
    const [systems, informationTypes, vendors, users] = await Promise.all([
      tx.system.findMany({ where: await visibleSystemsWhere(user, tx), select: { id: true, name: true }, orderBy: { name: "asc" } }),
      tx.informationType.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
      tx.vendor.findMany({ where: { retiredAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      tx.user.findMany({ where: { deactivatedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return { systems, informationTypes, vendors, users };
  }, READ_SNAPSHOT);
}

export type ActivityWriteResult =
  | { ok: true; activity: ProcessingActivityView; changed: boolean }
  | { ok: false; status: 400 | 403 | 404; error: string };

const refuse = (status: 400 | 403 | 404, error: string) => ({ ok: false as const, status, error });
const NOT_FOUND = "Processing Activity not found";

/** The names for a set of ids, in the order of `ids`; a missing one fails the whole check. */
async function allExist<T extends { id: string }>(found: Promise<T[]>, ids: string[]): Promise<T[] | null> {
  const rows = await found;
  return rows.length === ids.length ? rows : null;
}

/** Checks the ids a request links. A retired Vendor is refused unless it is already on the activity (`keep`). */
async function checkLinks(
  tx: Db,
  input: { systemIds?: string[]; informationTypeIds?: string[]; vendorIds?: string[]; transfers?: TransferInput[] },
  keepVendorIds: Set<string>,
): Promise<string | null> {
  if (input.systemIds && !(await allExist(tx.system.findMany({ where: { id: { in: input.systemIds } }, select: { id: true } }), input.systemIds))) return "A linked System does not exist";
  if (input.informationTypeIds && !(await allExist(tx.informationType.findMany({ where: { id: { in: input.informationTypeIds } }, select: { id: true } }), input.informationTypeIds)))
    return "A linked Information Type does not exist";
  const vendorIds = [...new Set([...(input.vendorIds ?? []), ...(input.transfers ?? []).flatMap((transfer) => (transfer.vendorId ? [transfer.vendorId] : []))])];
  if (vendorIds.length > 0) {
    const vendors = await tx.vendor.findMany({ where: { id: { in: vendorIds } }, select: { id: true, name: true, retiredAt: true } });
    if (vendors.length !== vendorIds.length) return "A linked Vendor does not exist";
    const retired = vendors.find((vendor) => vendor.retiredAt !== null && !keepVendorIds.has(vendor.id));
    if (retired) return `${retired.name} is retired and can't be linked to a Processing Activity`;
  }
  return null;
}

async function checkOwner(tx: Db, ownerId: string): Promise<string | null> {
  const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { deactivatedAt: true } });
  return !owner || owner.deactivatedAt !== null ? "The owner must be an active User" : null;
}

const joinNames = (names: string[]) => names.join(", ");

/**
 * Creates an activity and its CREATED history row. Anyone signed in may create one they own; only an Admin or a Privacy Review
 * Group member may name someone else as owner. The activity's links and transfers are checked first: nothing is written when one is invalid.
 */
export async function createProcessingActivity(user: Actor, input: ActivityCreateInput): Promise<ActivityWriteResult> {
  return prisma.$transaction(async (tx) => {
    const access = await loadActivityAccess(tx, user);
    if (input.ownerId !== user.id && !access.isAdmin && !access.isPrivacyMember) {
      return refuse(403, "Only an Admin or a Privacy Review Group member can name someone else as the owner");
    }
    const ownerProblem = await checkOwner(tx, input.ownerId);
    if (ownerProblem) return refuse(400, ownerProblem);
    const linkProblem = await checkLinks(tx, input, new Set());
    if (linkProblem) return refuse(400, linkProblem);

    const created = await tx.processingActivity.create({
      data: {
        name: input.name,
        purpose: input.purpose,
        ownerId: input.ownerId,
        categoriesOfPeople: input.categoriesOfPeople,
        retention: input.retention,
        recipients: input.recipients,
        createdById: user.id,
        systems: { create: input.systemIds.map((systemId) => ({ systemId })) },
        informationTypes: { create: input.informationTypeIds.map((informationTypeId) => ({ informationTypeId })) },
        vendors: { create: input.vendorIds.map((vendorId) => ({ vendorId })) },
        transfers: { create: input.transfers.map((transfer, position) => ({ position, country: transfer.country, safeguard: transfer.safeguard, vendorId: transfer.vendorId ?? null, note: transfer.note })) },
      },
      select: { id: true },
    });
    await tx.processingActivityHistory.create({ data: { activityId: created.id, kind: "CREATED", detail: `Created "${input.name}"`, actorId: user.id } });
    const row = await tx.processingActivity.findUniqueOrThrow({ where: { id: created.id }, include: ACTIVITY_INCLUDE });
    return { ok: true as const, changed: true, activity: await toView(tx, user, access, row) };
  });
}

const transferText = (transfer: { country: string; safeguard: TransferSafeguardValue; vendorName?: string | null }) =>
  `${transfer.country} (${SAFEGUARD_LABELS[transfer.safeguard]}${transfer.vendorName ? `, ${transfer.vendorName}` : ""})`;

/**
 * Changes an activity: the fields sent, and the lists sent replace the stored lists, except links to Systems the editor can't see,
 * which stay. A reader who may not edit gets 403, anyone who may not read it gets 404, and nothing is written for either. One history
 * row says what changed; changing nothing writes none. The row is locked first, so two edits can't interleave.
 */
export async function updateProcessingActivity(user: Actor, id: string, input: ActivityUpdateInput): Promise<ActivityWriteResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ProcessingActivity" WHERE "id" = ${id} FOR UPDATE`;
    if (locked.length === 0) return refuse(404, NOT_FOUND);
    const row = await tx.processingActivity.findUniqueOrThrow({ where: { id }, include: ACTIVITY_INCLUDE });
    const access = await loadActivityAccess(tx, user);
    if (!canReadActivity(access, user, row)) return refuse(404, NOT_FOUND);
    if (!canEditActivity(access, user, row.ownerId)) return refuse(403, "Only the owner, the Privacy Review Group or an Admin can change a Processing Activity");

    const ownerChanges = input.ownerId !== undefined && input.ownerId !== row.ownerId;
    if (ownerChanges) {
      const ownerProblem = await checkOwner(tx, input.ownerId!);
      if (ownerProblem) return refuse(400, ownerProblem);
    }
    const keepVendors = new Set([...row.vendors.map((link) => link.vendor.id), ...row.transfers.flatMap((transfer) => (transfer.vendorId ? [transfer.vendorId] : []))]);
    const linkProblem = await checkLinks(tx, input, keepVendors);
    if (linkProblem) return refuse(400, linkProblem);

    const changes: string[] = [];
    const data: Prisma.ProcessingActivityUpdateInput = {};
    const scalar = (field: "name" | "purpose" | "categoriesOfPeople" | "retention" | "recipients", label: string, quote: boolean) => {
      const next = input[field];
      if (next === undefined || next === row[field]) return;
      data[field] = next;
      changes.push(quote ? `${label} changed from "${row[field]}" to "${next}"` : `${label} changed`);
    };
    scalar("name", "Name", true);
    scalar("purpose", "Purpose", false);
    scalar("categoriesOfPeople", "Categories of people", false);
    scalar("retention", "Retention", false);
    scalar("recipients", "Recipients", false);
    if (ownerChanges) {
      const next = await tx.user.findUniqueOrThrow({ where: { id: input.ownerId! }, select: { name: true } });
      data.owner = { connect: { id: input.ownerId! } };
      changes.push(`Owner changed from ${row.owner.name} to ${next.name}`);
    }

    // Systems: the editor's list replaces the visible links; links to Systems they can't see stay.
    if (input.systemIds) {
      const visible = new Set(
        (await tx.system.findMany({ where: { AND: [await visibleSystemsWhere(user, tx), { id: { in: row.systems.map((link) => link.systemId) } }] }, select: { id: true } })).map((system) => system.id),
      );
      const current = new Map(row.systems.map((link) => [link.systemId, link.system.name]));
      const wanted = new Set(input.systemIds);
      const removed = [...current].filter(([systemId]) => visible.has(systemId) && !wanted.has(systemId));
      const addedIds = input.systemIds.filter((systemId) => !current.has(systemId));
      if (removed.length > 0 || addedIds.length > 0) {
        const added = await tx.system.findMany({ where: { id: { in: addedIds } }, select: { id: true, name: true } });
        await tx.processingActivitySystem.deleteMany({ where: { activityId: id, systemId: { in: removed.map(([systemId]) => systemId) } } });
        await tx.processingActivitySystem.createMany({ data: addedIds.map((systemId) => ({ activityId: id, systemId })) });
        // Names of Systems the editor couldn't see are never written: only the added and the visible removed ones are.
        changes.push(`Systems: ${[added.length ? `added ${joinNames(added.map((s) => s.name))}` : "", removed.length ? `removed ${joinNames(removed.map(([, name]) => name))}` : ""].filter(Boolean).join("; ")}`);
      }
    }
    if (input.informationTypeIds) {
      const current = new Map(row.informationTypes.map((link) => [link.informationType.id, link.informationType.name]));
      const wanted = new Set(input.informationTypeIds);
      const removed = [...current].filter(([typeId]) => !wanted.has(typeId));
      const addedIds = input.informationTypeIds.filter((typeId) => !current.has(typeId));
      if (removed.length > 0 || addedIds.length > 0) {
        const added = await tx.informationType.findMany({ where: { id: { in: addedIds } }, select: { name: true } });
        await tx.processingActivityInformationType.deleteMany({ where: { activityId: id, informationTypeId: { in: removed.map(([typeId]) => typeId) } } });
        await tx.processingActivityInformationType.createMany({ data: addedIds.map((informationTypeId) => ({ activityId: id, informationTypeId })) });
        changes.push(`Information Types: ${[added.length ? `added ${joinNames(added.map((t) => t.name))}` : "", removed.length ? `removed ${joinNames(removed.map(([, name]) => name))}` : ""].filter(Boolean).join("; ")}`);
      }
    }
    if (input.vendorIds) {
      const current = new Map(row.vendors.map((link) => [link.vendor.id, link.vendor.name]));
      const wanted = new Set(input.vendorIds);
      const removed = [...current].filter(([vendorId]) => !wanted.has(vendorId));
      const addedIds = input.vendorIds.filter((vendorId) => !current.has(vendorId));
      if (removed.length > 0 || addedIds.length > 0) {
        const added = await tx.vendor.findMany({ where: { id: { in: addedIds } }, select: { name: true } });
        await tx.processingActivityVendor.deleteMany({ where: { activityId: id, vendorId: { in: removed.map(([vendorId]) => vendorId) } } });
        await tx.processingActivityVendor.createMany({ data: addedIds.map((vendorId) => ({ activityId: id, vendorId })) });
        changes.push(`Vendors: ${[added.length ? `added ${joinNames(added.map((v) => v.name))}` : "", removed.length ? `removed ${joinNames(removed.map(([, name]) => name))}` : ""].filter(Boolean).join("; ")}`);
      }
    }
    if (input.transfers) {
      const key = (transfer: { country: string; safeguard: string; vendorId?: string | null; note?: string | null }) =>
        JSON.stringify([transfer.country, transfer.safeguard, transfer.vendorId ?? null, transfer.note ?? null]);
      const before = row.transfers.map(key);
      const after = input.transfers.map(key);
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        await tx.processingActivityTransfer.deleteMany({ where: { activityId: id } });
        await tx.processingActivityTransfer.createMany({
          data: input.transfers.map((transfer, position) => ({ activityId: id, position, country: transfer.country, safeguard: transfer.safeguard, vendorId: transfer.vendorId ?? null, note: transfer.note })),
        });
        const vendorNames = new Map((await tx.vendor.findMany({ where: { id: { in: input.transfers.flatMap((t) => (t.vendorId ? [t.vendorId] : [])) } }, select: { id: true, name: true } })).map((v) => [v.id, v.name]));
        changes.push(
          `Transfers changed: ${input.transfers.length === 0 ? "none" : joinNames(input.transfers.map((transfer) => transferText({ ...transfer, vendorName: transfer.vendorId ? vendorNames.get(transfer.vendorId) : null })))}`,
        );
      }
    }

    if (changes.length === 0) {
      return { ok: true as const, changed: false, activity: await toView(tx, user, access, row) };
    }
    if (Object.keys(data).length > 0) await tx.processingActivity.update({ where: { id }, data });
    else await tx.processingActivity.update({ where: { id }, data: { updatedAt: new Date() } });
    await tx.processingActivityHistory.create({ data: { activityId: id, kind: "EDITED", detail: changes.join("; "), actorId: user.id } });
    const fresh = await tx.processingActivity.findUniqueOrThrow({ where: { id }, include: ACTIVITY_INCLUDE });
    // The editor may have just handed the activity over: the view is built for what they may now do.
    return { ok: true as const, changed: true, activity: await toView(tx, user, access, fresh) };
  });
}
