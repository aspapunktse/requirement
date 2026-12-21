import { Prisma, type BusinessServiceHistoryKind, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import {
  completeDependenciesProblem,
  type ImpactInput,
  type ImpactLevelValue,
  type RecoveryRoleValue,
  type ServiceCreateInput,
  type ServiceUpdateInput,
  type TierValue,
} from "@/lib/business-service-rules";

/**
 * The Business Service record (#650, slice 1 of #558; working name): who may read and edit it, reading it, creating and changing it.
 * Every write and its history row commit in one transaction, every query on `tx`. A Business Service changes no Control Inheritance,
 * Control Assessment, score, staged gate, ATO or Change Review (ADR 0008): recovery dependencies are not inheritance.
 *
 * - **Edit:** the service's owner, Risk Owners (role RISK_OWNER) and Admins.
 * - **Read:** those, plus the owner of a System the service depends on (read only). Anyone else gets "not found", exactly as for an id
 *   that doesn't exist.
 * - A reader sees the System dependencies they can see (`visibleSystemsWhere`) and a count of the rest, never their names. History is
 *   shown to editors only and records System changes as counts, never names.
 * - **Primary System:** the System dependency whose role is PRIMARY. At most one (a partial unique index backs it); with any dependency
 *   the set has exactly one, checked on every write that sends Systems. Deleting a System removes its dependency row, so a service can
 *   end up with none: it then reads "no primary System" until an editor picks one.
 */

export type Actor = { id: string; role: UserRole };
export type Db = Prisma.TransactionClient;

export const canEditService = (user: Actor, ownerId: string) => user.role === "ADMIN" || user.role === "RISK_OWNER" || ownerId === user.id;

export type DependencyView = { role: RecoveryRoleValue; recoveryTimeHours: number; recoveryPointMinutes: number };
export type SystemDependencyView = DependencyView & { systemId: string; name: string; primary: boolean };
export type VendorDependencyView = DependencyView & { vendorId: string; name: string; retired: boolean };

export type BusinessServiceView = {
  id: string;
  name: string;
  summary: string;
  owner: { id: string; name: string; deactivated: boolean };
  recoveryTimeHours: number;
  recoveryPointMinutes: number;
  tier: TierValue;
  maxOutageHours: number;
  impact: { financial: ImpactLevelValue; legal: ImpactLevelValue; safety: ImpactLevelValue; reputation: ImpactLevelValue; note: string; assessedAt: string; assessedByName: string | null };
  /** The System dependencies the viewer can see. */
  systems: SystemDependencyView[];
  /** How many System dependencies the viewer can't see; they are counted, never named. */
  hiddenSystemCount: number;
  vendors: VendorDependencyView[];
  /** The primary System when the viewer can see it. */
  primarySystem: { id: string; name: string } | null;
  /** The service has a primary System, whether or not the viewer can see it. False means "no primary System" until an editor picks one. */
  hasPrimary: boolean;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  /** Newest first; null for a reader who can't edit. */
  history: { id: string; kind: BusinessServiceHistoryKind; detail: string; actorName: string | null; createdAt: string }[] | null;
};

export type BusinessServiceListItem = {
  id: string;
  name: string;
  ownerName: string;
  tier: TierValue;
  recoveryTimeHours: number;
  recoveryPointMinutes: number;
  /** The visible System dependencies, and how many the viewer can't see. */
  systemCount: number;
  hiddenSystemCount: number;
  vendorCount: number;
  primarySystemName: string | null;
  hasPrimary: boolean;
  canEdit: boolean;
  updatedAt: string;
};

export const SERVICE_INCLUDE = {
  owner: { select: { id: true, name: true, deactivatedAt: true } },
  systems: { include: { system: { select: { id: true, name: true, ownerId: true } } } },
  vendors: { include: { vendor: { select: { id: true, name: true, retiredAt: true } } } },
} satisfies Prisma.BusinessServiceInclude;

export type ServiceRow = Prisma.BusinessServiceGetPayload<{ include: typeof SERVICE_INCLUDE }>;

/** Reads: an editor, or the owner of a System the service depends on. */
export const canReadService = (user: Actor, row: ServiceRow) => canEditService(user, row.ownerId) || row.systems.some((link) => link.system.ownerId === user.id);

/** Which services a viewer may read (`canReadService` as a `where`). The list filters with this one rule. */
export function readableWhere(user: Actor): Prisma.BusinessServiceWhereInput {
  return user.role === "ADMIN" || user.role === "RISK_OWNER" ? {} : { OR: [{ ownerId: user.id }, { systems: { some: { system: { ownerId: user.id } } } }] };
}

export const visibleSystemIds = async (tx: Db, user: Actor, ids: string[]) =>
  new Set(ids.length === 0 ? [] : (await tx.system.findMany({ where: { AND: [await visibleSystemsWhere(user, tx), { id: { in: ids } }] }, select: { id: true } })).map((system) => system.id));

async function toView(tx: Db, user: Actor, row: ServiceRow): Promise<BusinessServiceView> {
  const canEdit = canEditService(user, row.ownerId);
  const visible = await visibleSystemIds(tx, user, row.systems.map((link) => link.systemId));
  const shown = row.systems.filter((link) => visible.has(link.systemId));
  const history = canEdit ? await tx.businessServiceHistory.findMany({ where: { serviceId: row.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }) : null;
  const actorIds = [...new Set([row.impactAssessedById, ...(history ?? []).map((entry) => entry.actorId)])];
  const actors = await tx.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const actorName = new Map(actors.map((actor) => [actor.id, actor.name]));
  const primary = row.systems.find((link) => link.role === "PRIMARY");
  return {
    id: row.id,
    name: row.name,
    summary: row.summary,
    owner: { id: row.owner.id, name: row.owner.name, deactivated: row.owner.deactivatedAt !== null },
    recoveryTimeHours: row.recoveryTimeHours,
    recoveryPointMinutes: row.recoveryPointMinutes,
    tier: row.tier,
    maxOutageHours: row.maxOutageHours,
    impact: {
      financial: row.financialImpact,
      legal: row.legalImpact,
      safety: row.safetyImpact,
      reputation: row.reputationImpact,
      note: row.impactNote,
      assessedAt: row.impactAssessedAt.toISOString(),
      assessedByName: actorName.get(row.impactAssessedById) ?? null,
    },
    systems: shown
      .map((link) => ({ systemId: link.systemId, name: link.system.name, role: link.role, recoveryTimeHours: link.recoveryTimeHours, recoveryPointMinutes: link.recoveryPointMinutes, primary: link.role === "PRIMARY" }))
      .sort((a, b) => Number(b.primary) - Number(a.primary) || a.name.localeCompare(b.name)),
    hiddenSystemCount: row.systems.length - shown.length,
    vendors: row.vendors
      .map((link) => ({ vendorId: link.vendorId, name: link.vendor.name, retired: link.vendor.retiredAt !== null, role: link.role, recoveryTimeHours: link.recoveryTimeHours, recoveryPointMinutes: link.recoveryPointMinutes }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    primarySystem: primary && visible.has(primary.systemId) ? { id: primary.system.id, name: primary.system.name } : null,
    hasPrimary: primary !== undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canEdit,
    history: history
      ? history.map((entry) => ({ id: entry.id, kind: entry.kind, detail: entry.detail, actorName: actorName.get(entry.actorId) ?? null, createdAt: entry.createdAt.toISOString() }))
      : null,
  };
}

/** The services the viewer may read, by name. A System the viewer can't see is counted in `hiddenSystemCount` and never named. */
export async function listBusinessServices(user: Actor): Promise<BusinessServiceListItem[]> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.businessService.findMany({ where: readableWhere(user), include: SERVICE_INCLUDE, orderBy: [{ name: "asc" }, { id: "asc" }] });
    const visible = await visibleSystemIds(tx, user, [...new Set(rows.flatMap((row) => row.systems.map((link) => link.systemId)))]);
    return rows.map((row) => {
      const shown = row.systems.filter((link) => visible.has(link.systemId));
      const primary = row.systems.find((link) => link.role === "PRIMARY");
      return {
        id: row.id,
        name: row.name,
        ownerName: row.owner.name,
        tier: row.tier,
        recoveryTimeHours: row.recoveryTimeHours,
        recoveryPointMinutes: row.recoveryPointMinutes,
        systemCount: shown.length,
        hiddenSystemCount: row.systems.length - shown.length,
        vendorCount: row.vendors.length,
        primarySystemName: primary && visible.has(primary.systemId) ? primary.system.name : null,
        hasPrimary: primary !== undefined,
        canEdit: canEditService(user, row.ownerId),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }, READ_SNAPSHOT);
}

/** One service the viewer may read, or null when it doesn't exist or the viewer may not read it (the two look the same). */
export async function readBusinessService(tx: Db, user: Actor, id: string): Promise<BusinessServiceView | null> {
  const row = await tx.businessService.findUnique({ where: { id }, include: SERVICE_INCLUDE });
  return row && canReadService(user, row) ? toView(tx, user, row) : null;
}

export async function readBusinessServiceFor(user: Actor, id: string) {
  return prisma.$transaction((tx) => readBusinessService(tx, user, id), READ_SNAPSHOT);
}

/** What the create and edit form offers: the Systems the viewer can see, active Vendors, active Users. */
export type ServiceChoices = { systems: { id: string; name: string }[]; vendors: { id: string; name: string }[]; users: { id: string; name: string }[] };

export async function loadServiceChoices(user: Actor): Promise<ServiceChoices> {
  return prisma.$transaction(async (tx) => {
    const [systems, vendors, users] = await Promise.all([
      tx.system.findMany({ where: await visibleSystemsWhere(user, tx), select: { id: true, name: true }, orderBy: { name: "asc" } }),
      tx.vendor.findMany({ where: { retiredAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      tx.user.findMany({ where: { deactivatedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return { systems, vendors, users };
  }, READ_SNAPSHOT);
}

export type ServiceWriteResult =
  | { ok: true; service: BusinessServiceView; changed: boolean; canRead: boolean }
  | { ok: false; status: 400 | 403 | 404; error: string };

const refuse = (status: 400 | 403 | 404, error: string) => ({ ok: false as const, status, error });
const NOT_FOUND = "Business Service not found";

async function checkOwner(tx: Db, ownerId: string): Promise<string | null> {
  const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { deactivatedAt: true } });
  return !owner || owner.deactivatedAt !== null ? "The owner must be an active User" : null;
}

/** The ids of Systems the editor may newly link: they must exist and be visible to the editor (a hidden System looks like a missing one). */
async function checkNewSystems(tx: Db, user: Actor, ids: string[]): Promise<string | null> {
  if (ids.length === 0) return null;
  return (await visibleSystemIds(tx, user, ids)).size === ids.length ? null : "A dependency System does not exist";
}

/** A new Vendor link must exist and be active; one already linked (`keep`) stays even if retired. */
async function checkNewVendors(tx: Db, ids: string[], keep: Set<string>): Promise<string | null> {
  const fresh = ids.filter((id) => !keep.has(id));
  if (fresh.length === 0) return null;
  const vendors = await tx.vendor.findMany({ where: { id: { in: fresh } }, select: { name: true, retiredAt: true } });
  if (vendors.length !== fresh.length) return "A dependency Vendor does not exist";
  const retired = vendors.find((vendor) => vendor.retiredAt !== null);
  return retired ? `${retired.name} is retired and can't be newly linked to a Business Service` : null;
}

const impactData = (impact: ImpactInput) => ({
  financialImpact: impact.financial,
  legalImpact: impact.legal,
  safetyImpact: impact.safety,
  reputationImpact: impact.reputation,
  impactNote: impact.note,
});

/**
 * Creates a service and its CREATED history row. Anyone signed in may create one they own; only an Admin or a Risk Owner may name
 * someone else as owner. Linked Systems (visible to the creator) and Vendors (active) must exist; nothing is written when one is invalid.
 */
export async function createBusinessService(user: Actor, input: ServiceCreateInput): Promise<ServiceWriteResult> {
  return prisma.$transaction(async (tx) => {
    if (input.ownerId !== user.id && user.role !== "ADMIN" && user.role !== "RISK_OWNER") return refuse(403, "Only an Admin or a Risk Owner can name someone else as the owner");
    const ownerProblem = await checkOwner(tx, input.ownerId);
    if (ownerProblem) return refuse(400, ownerProblem);
    const systemProblem = await checkNewSystems(tx, user, input.systems.map((entry) => entry.systemId));
    if (systemProblem) return refuse(400, systemProblem);
    const vendorProblem = await checkNewVendors(tx, input.vendors.map((entry) => entry.vendorId), new Set());
    if (vendorProblem) return refuse(400, vendorProblem);

    const created = await tx.businessService.create({
      data: {
        name: input.name,
        summary: input.summary,
        ownerId: input.ownerId,
        recoveryTimeHours: input.recoveryTimeHours,
        recoveryPointMinutes: input.recoveryPointMinutes,
        tier: input.tier,
        maxOutageHours: input.maxOutageHours,
        ...impactData(input.impact),
        impactAssessedById: user.id,
        createdById: user.id,
        systems: { create: input.systems.map((entry) => ({ systemId: entry.systemId, role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes })) },
        vendors: { create: input.vendors.map((entry) => ({ vendorId: entry.vendorId, role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes })) },
      },
      select: { id: true },
    });
    await tx.businessServiceHistory.create({ data: { serviceId: created.id, kind: "CREATED", detail: `Created "${input.name}"`, actorId: user.id } });
    const row = await tx.businessService.findUniqueOrThrow({ where: { id: created.id }, include: SERVICE_INCLUDE });
    return { ok: true as const, changed: true, canRead: true, service: await toView(tx, user, row) };
  });
}

type Target = { role: string; recoveryTimeHours: number; recoveryPointMinutes: number };
const sameTarget = (a: Target, b: Target) => a.role === b.role && a.recoveryTimeHours === b.recoveryTimeHours && a.recoveryPointMinutes === b.recoveryPointMinutes;
const countText = (parts: [number, string][]) => parts.filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(", ");
const names = (list: string[]) => list.join(", ");

/**
 * Changes a service: the fields sent, and a dependency list sent replaces the stored list, except dependencies on Systems the editor
 * can't see, which stay. The row is locked first, so two edits can't interleave. A reader who may not edit gets 403, anyone who may
 * not read it gets 404, and nothing is written for either. One history row says what changed (Systems only as counts); changing
 * nothing writes none.
 */
export async function updateBusinessService(user: Actor, id: string, input: ServiceUpdateInput): Promise<ServiceWriteResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BusinessService" WHERE "id" = ${id} FOR UPDATE`;
    if (locked.length === 0) return refuse(404, NOT_FOUND);
    const row = await tx.businessService.findUniqueOrThrow({ where: { id }, include: SERVICE_INCLUDE });
    if (!canReadService(user, row)) return refuse(404, NOT_FOUND);
    if (!canEditService(user, row.ownerId)) return refuse(403, "Only the owner, a Risk Owner or an Admin can change a Business Service");

    const ownerChanges = input.ownerId !== undefined && input.ownerId !== row.ownerId;
    if (ownerChanges) {
      const ownerProblem = await checkOwner(tx, input.ownerId!);
      if (ownerProblem) return refuse(400, ownerProblem);
    }

    const visible = await visibleSystemIds(tx, user, row.systems.map((link) => link.systemId));
    const currentSystems = new Map(row.systems.map((link) => [link.systemId, link]));
    const currentVendors = new Map(row.vendors.map((link) => [link.vendorId, link]));

    if (input.systems) {
      // A System the editor can't see is never touched: not changed, not removed, not named. Sending its id is refused like a missing one.
      const hiddenCurrent = input.systems.find((entry) => currentSystems.has(entry.systemId) && !visible.has(entry.systemId));
      if (hiddenCurrent) return refuse(400, "A dependency System does not exist");
      const systemProblem = await checkNewSystems(tx, user, input.systems.filter((entry) => !currentSystems.has(entry.systemId)).map((entry) => entry.systemId));
      if (systemProblem) return refuse(400, systemProblem);
      const finalRoles = [...row.systems.filter((link) => !visible.has(link.systemId)).map((link) => link.role), ...input.systems.map((entry) => entry.role)];
      const finalVendorCount = input.vendors ? input.vendors.length : row.vendors.length;
      const problem = completeDependenciesProblem(finalRoles, finalVendorCount);
      if (problem) return refuse(400, problem);
    }
    if (input.vendors) {
      const vendorProblem = await checkNewVendors(tx, input.vendors.map((entry) => entry.vendorId), new Set(currentVendors.keys()));
      if (vendorProblem) return refuse(400, vendorProblem);
    }
    if (input.vendors && !input.systems) {
      // Vendors sent alone: the stored System rows (read on `tx` above) decide whether the resulting set is complete.
      const storedRoles = row.systems.map((link) => link.role);
      const addsVendor = input.vendors.some((entry) => !currentVendors.has(entry.vendorId));
      if (storedRoles.length > 0 && !storedRoles.includes("PRIMARY")) {
        // A cascade deleted the primary: removing or editing Vendors is fine, adding one is not until a primary is picked.
        if (addsVendor) return refuse(400, "Pick a primary System first: this service has no primary System, so no Vendor can be added");
      } else {
        const problem = completeDependenciesProblem(storedRoles, input.vendors.length);
        if (problem) return refuse(400, storedRoles.length === 0 ? "Add a System and pick a primary System before adding a Vendor" : problem);
      }
    }

    const changes: string[] = [];
    const data: Prisma.BusinessServiceUpdateInput = {};
    if (input.name !== undefined && input.name !== row.name) {
      data.name = input.name;
      changes.push(`Name changed from "${row.name}" to "${input.name}"`);
    }
    if (input.summary !== undefined && input.summary !== row.summary) {
      data.summary = input.summary;
      changes.push("Summary changed");
    }
    if (ownerChanges) {
      const next = await tx.user.findUniqueOrThrow({ where: { id: input.ownerId! }, select: { name: true } });
      data.owner = { connect: { id: input.ownerId! } };
      changes.push(`Owner changed from ${row.owner.name} to ${next.name}`);
    }
    if (input.recoveryTimeHours !== undefined && input.recoveryTimeHours !== row.recoveryTimeHours) {
      data.recoveryTimeHours = input.recoveryTimeHours;
      changes.push(`Recovery time target changed from ${row.recoveryTimeHours} to ${input.recoveryTimeHours} hours`);
    }
    if (input.recoveryPointMinutes !== undefined && input.recoveryPointMinutes !== row.recoveryPointMinutes) {
      data.recoveryPointMinutes = input.recoveryPointMinutes;
      changes.push(`Recovery point target changed from ${row.recoveryPointMinutes} to ${input.recoveryPointMinutes} minutes`);
    }
    if (input.tier !== undefined && input.tier !== row.tier) {
      data.tier = input.tier;
      changes.push(`Tier changed from ${row.tier} to ${input.tier}`);
    }
    const impactChanged =
      (input.maxOutageHours !== undefined && input.maxOutageHours !== row.maxOutageHours) ||
      (input.impact !== undefined &&
        (input.impact.financial !== row.financialImpact || input.impact.legal !== row.legalImpact || input.impact.safety !== row.safetyImpact || input.impact.reputation !== row.reputationImpact || input.impact.note !== row.impactNote));
    if (input.maxOutageHours !== undefined) data.maxOutageHours = input.maxOutageHours;
    if (input.impact) Object.assign(data, impactData(input.impact));
    if (impactChanged) {
      data.impactAssessedAt = new Date();
      data.impactAssessedById = user.id;
      changes.push("Impact assessment changed");
    }

    if (input.systems) {
      const hiddenIds = new Set(row.systems.filter((link) => !visible.has(link.systemId)).map((link) => link.systemId));
      const wanted = new Map(input.systems.map((entry) => [entry.systemId, entry]));
      const removed = row.systems.filter((link) => !hiddenIds.has(link.systemId) && !wanted.has(link.systemId));
      const added = input.systems.filter((entry) => !currentSystems.has(entry.systemId));
      const retargeted = input.systems.filter((entry) => {
        const link = currentSystems.get(entry.systemId);
        return link !== undefined && !sameTarget(link, entry);
      });
      const oldPrimary = row.systems.find((link) => link.role === "PRIMARY" && !hiddenIds.has(link.systemId))?.systemId ?? null;
      const newPrimary = input.systems.find((entry) => entry.role === "PRIMARY")?.systemId ?? null;
      if (removed.length > 0 || added.length > 0 || retargeted.length > 0) {
        // Rows that stop being primary go first, so the one-primary index is never violated on the way.
        await tx.businessServiceSystem.deleteMany({ where: { serviceId: id, systemId: { in: removed.map((link) => link.systemId) } } });
        for (const entry of retargeted) {
          if (entry.role !== "PRIMARY") await tx.businessServiceSystem.update({ where: { serviceId_systemId: { serviceId: id, systemId: entry.systemId } }, data: { role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes } });
        }
        for (const entry of retargeted) {
          if (entry.role === "PRIMARY") await tx.businessServiceSystem.update({ where: { serviceId_systemId: { serviceId: id, systemId: entry.systemId } }, data: { role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes } });
        }
        await tx.businessServiceSystem.createMany({ data: added.map((entry) => ({ serviceId: id, systemId: entry.systemId, role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes })) });
        // History is shown to every editor, who may not see every System, so it carries counts, never System names.
        changes.push(`Systems: ${countText([[added.length, "added"], [removed.length, "removed"], [retargeted.length, "changed"]])}`);
        if (oldPrimary !== newPrimary) changes.push("Primary System changed");
      }
    }
    if (input.vendors) {
      const wanted = new Map(input.vendors.map((entry) => [entry.vendorId, entry]));
      const removed = row.vendors.filter((link) => !wanted.has(link.vendorId));
      const added = input.vendors.filter((entry) => !currentVendors.has(entry.vendorId));
      const retargeted = input.vendors.filter((entry) => {
        const link = currentVendors.get(entry.vendorId);
        return link !== undefined && !sameTarget(link, entry);
      });
      if (removed.length > 0 || added.length > 0 || retargeted.length > 0) {
        await tx.businessServiceVendor.deleteMany({ where: { serviceId: id, vendorId: { in: removed.map((link) => link.vendorId) } } });
        for (const entry of retargeted) {
          await tx.businessServiceVendor.update({ where: { serviceId_vendorId: { serviceId: id, vendorId: entry.vendorId } }, data: { role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes } });
        }
        await tx.businessServiceVendor.createMany({ data: added.map((entry) => ({ serviceId: id, vendorId: entry.vendorId, role: entry.role, recoveryTimeHours: entry.recoveryTimeHours, recoveryPointMinutes: entry.recoveryPointMinutes })) });
        const addedNames = (await tx.vendor.findMany({ where: { id: { in: added.map((entry) => entry.vendorId) } }, select: { name: true } })).map((vendor) => vendor.name);
        const changedNames = (await tx.vendor.findMany({ where: { id: { in: retargeted.map((entry) => entry.vendorId) } }, select: { name: true } })).map((vendor) => vendor.name);
        changes.push(
          `Vendors: ${[addedNames.length ? `added ${names(addedNames)}` : "", removed.length ? `removed ${names(removed.map((link) => link.vendor.name))}` : "", changedNames.length ? `changed ${names(changedNames)}` : ""].filter(Boolean).join("; ")}`,
        );
      }
    }

    if (changes.length === 0) return { ok: true as const, changed: false, canRead: true, service: await toView(tx, user, row) };
    await tx.businessService.update({ where: { id }, data: Object.keys(data).length > 0 ? data : { updatedAt: new Date() } });
    await tx.businessServiceHistory.create({ data: { serviceId: id, kind: "EDITED", detail: changes.join("; "), actorId: user.id } });
    const fresh = await tx.businessService.findUniqueOrThrow({ where: { id }, include: SERVICE_INCLUDE });
    // The editor may have just handed the service over: the view is built for what they may now do.
    return { ok: true as const, changed: true, canRead: canReadService(user, fresh), service: await toView(tx, user, fresh) };
  });
}
