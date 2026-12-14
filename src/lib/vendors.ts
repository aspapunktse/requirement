import type { OnboardingStatus, Prisma, UserRole } from "@prisma/client";
import { logChangeEvent } from "@/lib/change-events";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { loadVendorContracts, type VendorContractRow } from "@/lib/vendor-contracts";
import {
  findLikelyMatches,
  movesWithDuplicate,
  normalizeVendorName,
  type VendorMatchKind,
} from "@/lib/vendor-rules";

/**
 * The shared Vendor record (#561, #358): reading the register and a profile, creating a Vendor, curating it, and checking a
 * Vendor before a System links to it. Every write and its history (a VendorChange row, and a VENDOR_CHANGED Change Event on
 * each linked System) commit in one transaction, every query on `tx`. Every read that mentions Systems goes through
 * `visibleSystemsWhere`, so a System the viewer can't see never shows up by name, status, level or in a count.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;

/** A Vendor as the register, the picker and the profile show it. */
export type VendorView = {
  id: string;
  name: string;
  websiteUrl: string | null;
  trustUrl: string | null;
  retired: boolean;
  retiredAt: string | null;
  retiredReason: string | null;
  retiredByName: string | null;
};

const VENDOR_SELECT = {
  id: true,
  name: true,
  websiteUrl: true,
  trustUrl: true,
  retiredAt: true,
  retiredReason: true,
  retiredBy: { select: { name: true } },
} satisfies Prisma.VendorSelect;

type VendorRow = Prisma.VendorGetPayload<{ select: typeof VENDOR_SELECT }>;

export function toVendorView(row: VendorRow): VendorView {
  return {
    id: row.id,
    name: row.name,
    websiteUrl: row.websiteUrl,
    trustUrl: row.trustUrl,
    retired: row.retiredAt !== null,
    retiredAt: row.retiredAt?.toISOString() ?? null,
    retiredReason: row.retiredReason,
    retiredByName: row.retiredBy?.name ?? null,
  };
}

// ---- Reading ----

export type VendorListItem = VendorView & {
  /** The linked Systems the viewer can see. A System the viewer can't see is not counted. */
  systemCount: number;
};

export type VendorListFilter = { status?: "active" | "retired" | "all"; q?: string };

/**
 * The register: every Vendor, name order, with the number of linked Systems the viewer can see. `q` matches the Vendor's name
 * ignoring case, spaces and punctuation; it never searches System names, so a hidden System can't be found through it.
 */
export async function listVendors(user: Actor, filter: VendorListFilter = {}): Promise<VendorListItem[]> {
  const status = filter.status ?? "all";
  const needle = filter.q ? normalizeVendorName(filter.q) : "";
  return prisma.$transaction(async (tx) => {
    const rows = await tx.vendor.findMany({
      where: status === "active" ? { retiredAt: null } : status === "retired" ? { retiredAt: { not: null } } : {},
      select: VENDOR_SELECT,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const wanted = needle ? rows.filter((row) => normalizeVendorName(row.name).includes(needle)) : rows;
    const visible = await visibleSystemsWhere(user, tx);
    const counts = await tx.system.groupBy({
      by: ["vendorId"],
      where: { AND: [visible, { vendorId: { in: wanted.map((row) => row.id) } }] },
      _count: { _all: true },
    });
    const byVendor = new Map(counts.map((count) => [count.vendorId, count._count._all]));
    return wanted.map((row) => ({ ...toVendorView(row), systemCount: byVendor.get(row.id) ?? 0 }));
  }, READ_SNAPSHOT);
}

export type VendorHistoryItem = { id: string; kind: "CREATED" | "EDITED" | "RETIRED" | "REACTIVATED"; detail: string; who: string; at: string };

export type VendorProfile = {
  vendor: VendorView;
  createdAt: string;
  createdByName: string | null;
  /** The linked Systems the viewer can see, by name, with what a register row shows. */
  systems: { id: string; name: string; status: OnboardingStatus; sensitivityLevel: number | null; sensitivityLabel: string | null; movesWithDuplicate: boolean }[];
  /** Counts over `systems` only. */
  systemCount: number;
  statusCounts: Partial<Record<OnboardingStatus, number>>;
  /** Contract dates of the same visible Systems (#567). */
  contracts: VendorContractRow[];
  history: VendorHistoryItem[];
};

/**
 * One Vendor's basic profile, or null when there is none. Read in one snapshot. The Systems, their count and the status counts
 * are of the Systems the viewer can already see; the history names no System.
 */
export async function getVendorProfile(user: Actor, id: string): Promise<VendorProfile | null> {
  return prisma.$transaction(async (tx) => {
    const vendor = await tx.vendor.findUnique({ where: { id }, select: { ...VENDOR_SELECT, createdAt: true, createdBy: { select: { name: true } } } });
    if (!vendor) return null;
    const visible = await visibleSystemsWhere(user, tx);
    const systems = await tx.system.findMany({
      where: { AND: [visible, { vendorId: id }] },
      select: { id: true, name: true, status: true, sensitivityLevel: true, sensitivity: { select: { label: true } }, evaluationClosedAt: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const changes = await tx.vendorChange.findMany({ where: { vendorId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200 });
    const actors = await tx.user.findMany({ where: { id: { in: [...new Set(changes.map((change) => change.actorId))] } }, select: { id: true, name: true } });
    const names = new Map(actors.map((actor) => [actor.id, actor.name]));
    const statusCounts: Partial<Record<OnboardingStatus, number>> = {};
    for (const system of systems) statusCounts[system.status] = (statusCounts[system.status] ?? 0) + 1;
    return {
      vendor: toVendorView(vendor),
      createdAt: vendor.createdAt.toISOString(),
      createdByName: vendor.createdBy?.name ?? null,
      systems: systems.map((system) => ({
        id: system.id,
        name: system.name,
        status: system.status,
        sensitivityLevel: system.sensitivityLevel,
        sensitivityLabel: system.sensitivity?.label ?? null,
        movesWithDuplicate: movesWithDuplicate(system),
      })),
      systemCount: systems.length,
      statusCounts,
      contracts: await loadVendorContracts(tx, user, id),
      history: changes.map((change) => ({
        id: change.id,
        kind: change.kind,
        detail: change.detail,
        who: names.get(change.actorId) ?? "Unknown user",
        at: change.createdAt.toISOString(),
      })),
    };
  }, READ_SNAPSHOT);
}

// ---- Linking a System ----

export const VENDOR_NOT_FOUND = "That Vendor doesn't exist";
export const VENDOR_RETIRED = "That Vendor is retired and can't be linked to a System";

/** A Vendor row locked `FOR SHARE`: a retire can't commit between the check and the link that depends on it. */
export type LockedVendor = { id: string; name: string; retired: boolean };

/**
 * Reads a Vendor under a share lock, for a transaction that is about to link a System to it. A retire (`FOR UPDATE`) waits for the
 * link to commit, so it then finds the new link and records its event; a link started after the retire sees it retired. Take this
 * lock before the System's row lock (the order a Vendor edit takes them in), so the two never wait on each other.
 */
export async function lockVendorForLink(tx: Db, vendorId: string): Promise<LockedVendor | null> {
  const rows = await tx.$queryRaw<{ id: string; name: string; retiredAt: Date | null }[]>`SELECT "id", "name", "retiredAt" FROM "Vendor" WHERE "id" = ${vendorId} FOR SHARE`;
  const row = rows[0];
  return row ? { id: row.id, name: row.name, retired: row.retiredAt !== null } : null;
}

/** The refusal for a Vendor a System may not newly link to, or null when it is there and active. */
export function linkRefusal(vendor: LockedVendor | null): string | null {
  if (!vendor) return VENDOR_NOT_FOUND;
  return vendor.retired ? VENDOR_RETIRED : null;
}

/** The Change Event detail of a link change: `Vendor changed from none to "Acme"`. */
export function describeLinkChange(from: string | null, to: string | null): string {
  const shown = (name: string | null) => (name === null ? "none" : `"${name}"`);
  return `Vendor changed from ${shown(from)} to ${shown(to)}`;
}

// ---- Creating ----

export type VendorMatch = { id: string; name: string; websiteUrl: string | null; retired: boolean; match: VendorMatchKind };

export type CreateVendorResult =
  | { status: 201; vendor: VendorView }
  | { status: 409; error: string; matches: VendorMatch[] };

export const LIKELY_MATCH_MESSAGE = "A Vendor with a similar name already exists: pick it, or create a distinct Vendor anyway";

/**
 * Creates a Vendor inside the caller's transaction. Unless `createAnyway`, a name that resembles an existing Vendor (same once
 * case, spaces and legal form are ignored, a close spelling, or one inside the other) is refused with those matches and nothing
 * is written. The caller has already checked the role.
 */
export async function createVendorIn(
  tx: Db,
  actor: Actor,
  input: { name: string; websiteUrl?: string | null; trustUrl?: string | null; createAnyway?: boolean },
): Promise<CreateVendorResult> {
  if (!input.createAnyway) {
    const existing = await tx.vendor.findMany({ select: { id: true, name: true, websiteUrl: true, retiredAt: true } });
    const matches = findLikelyMatches(
      input.name,
      existing.map((row) => ({ id: row.id, name: row.name, websiteUrl: row.websiteUrl, retired: row.retiredAt !== null })),
    );
    if (matches.length > 0) return { status: 409, error: LIKELY_MATCH_MESSAGE, matches: matches.slice(0, 10) };
  }
  const created = await tx.vendor.create({
    data: { name: input.name, websiteUrl: input.websiteUrl ?? null, trustUrl: input.trustUrl ?? null, createdById: actor.id },
    select: VENDOR_SELECT,
  });
  await tx.vendorChange.create({ data: { vendorId: created.id, kind: "CREATED", detail: `Created the Vendor "${created.name}"`, actorId: actor.id } });
  return { status: 201, vendor: toVendorView(created) };
}

/** Creates a Vendor in its own transaction; see `createVendorIn`. */
export async function createVendor(
  actor: Actor,
  input: { name: string; websiteUrl?: string | null; trustUrl?: string | null; createAnyway?: boolean },
): Promise<CreateVendorResult> {
  return prisma.$transaction((tx) => createVendorIn(tx, actor, input));
}

// ---- Curating ----

export type CurateVendorResult = { status: 200; vendor: VendorView; changed: boolean } | { status: 404 } | { status: 409; error: string };

const SHOWN_MAX = 120;
const shown = (value: string | null) => (value === null ? "Not set" : `"${value.length > SHOWN_MAX ? `${value.slice(0, SHOWN_MAX)}…` : value}"`);

/** Locks the Vendor row and returns its current values; the lock is what serialises two curators and a link. */
async function lockVendor(tx: Db, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Vendor" WHERE "id" = ${id} FOR UPDATE`;
  if (rows.length === 0) return null;
  return tx.vendor.findUnique({ where: { id }, select: VENDOR_SELECT });
}

/** One VENDOR_CHANGED Change Event on every System linked now, whoever can see it: the timeline of each shows the shared change. */
async function recordOnLinkedSystems(tx: Db, vendorId: string, detail: string, actorId: string) {
  const linked = await tx.system.findMany({ where: { vendorId }, select: { id: true } });
  if (linked.length === 0) return;
  await tx.changeEvent.createMany({ data: linked.map((system) => ({ systemId: system.id, action: "VENDOR_CHANGED" as const, detail, actorId })) });
}

/**
 * Edits a Vendor's shared name and URLs (Admin or Compliance Manager; the route checks). A field that doesn't change is
 * ignored, and an edit that changes nothing writes nothing. A change writes a VendorChange row and a VENDOR_CHANGED event on
 * every linked System, in the same transaction, and shows live wherever the Vendor's name or URLs are read.
 */
export async function editVendor(
  actor: Actor,
  id: string,
  changes: { name?: string; websiteUrl?: string | null; trustUrl?: string | null },
): Promise<CurateVendorResult> {
  return prisma.$transaction(async (tx) => {
    const before = await lockVendor(tx, id);
    if (!before) return { status: 404 };
    const data: { name?: string; websiteUrl?: string | null; trustUrl?: string | null } = {};
    const parts: string[] = [];
    const diff = (key: "name" | "websiteUrl" | "trustUrl", label: string) => {
      const next = changes[key];
      if (next === undefined || next === before[key]) return;
      data[key] = next as never;
      parts.push(`${label}: ${shown(before[key])} → ${shown(next as string | null)}`);
    };
    diff("name", "Name");
    diff("websiteUrl", "Website");
    diff("trustUrl", "Trust or security page");
    if (parts.length === 0) return { status: 200, vendor: toVendorView(before), changed: false };

    const updated = await tx.vendor.update({ where: { id }, data, select: VENDOR_SELECT });
    const detail = parts.join("; ");
    await tx.vendorChange.create({ data: { vendorId: id, kind: "EDITED", detail, actorId: actor.id } });
    await recordOnLinkedSystems(tx, id, `Vendor "${before.name}" edited. ${detail}`, actor.id);
    return { status: 200, vendor: toVendorView(updated), changed: true };
  });
}

/**
 * Retires or reactivates a Vendor, with a reason (Admin or Compliance Manager; the route checks). A retired Vendor drops out of
 * selection and is refused for new links; Systems already linked keep the link. Asking for the status it already has is a 409
 * and writes nothing. Reactivating clears the retirement fields; every reason stays in the history.
 */
export async function setVendorStatus(actor: Actor, id: string, status: "RETIRED" | "ACTIVE", reason: string): Promise<CurateVendorResult> {
  return prisma.$transaction(async (tx) => {
    const before = await lockVendor(tx, id);
    if (!before) return { status: 404 };
    const retire = status === "RETIRED";
    if (retire === (before.retiredAt !== null)) {
      return { status: 409, error: retire ? "The Vendor is already retired" : "The Vendor is already active" };
    }
    const updated = await tx.vendor.update({
      where: { id },
      data: retire
        ? { retiredAt: new Date(), retiredById: actor.id, retiredReason: reason }
        : { retiredAt: null, retiredById: null, retiredReason: null },
      select: VENDOR_SELECT,
    });
    const detail = `${retire ? "Retired" : "Reactivated"}: ${reason}`;
    await tx.vendorChange.create({ data: { vendorId: id, kind: retire ? "RETIRED" : "REACTIVATED", detail, actorId: actor.id } });
    await recordOnLinkedSystems(tx, id, `Vendor "${before.name}" ${retire ? "retired" : "reactivated"}. Reason: ${reason}`, actor.id);
    return { status: 200, vendor: toVendorView(updated), changed: true };
  });
}

// ---- Merging a duplicate (#563) ----

export type DuplicateSystem = { id: string; name: string };

export type MarkDuplicateResult =
  | {
      status: 200;
      vendor: VendorView;
      target: { id: string; name: string };
      /** How many Systems moved to the kept Vendor, whoever can see them; `moved` names only those the actor can see. */
      movedCount: number;
      moved: DuplicateSystem[];
      /** How many Systems stayed on the duplicate (`movesWithDuplicate` is false for them); `stayed` names only those the actor can see. */
      stayedCount: number;
      stayed: DuplicateSystem[];
    }
  | { status: 404; error: string }
  | { status: 409; error: string };

export const DUPLICATE_SAME_VENDOR = "A Vendor can't be a duplicate of itself";

/**
 * Marks a Vendor as a duplicate of another (Admin or Compliance Manager; the route checks): the Systems of the duplicate whose
 * evaluation is open (`movesWithDuplicate`) are relinked to the active kept Vendor, and the duplicate is retired with the reason, in one
 * transaction. Systems it leaves behind keep their link. Refused with nothing written: the duplicate or the target is missing (404),
 * the target is the duplicate itself or retired, or the duplicate is already retired (409). Locks: both Vendor rows first in id order
 * (the duplicate `FOR UPDATE`, the target `FOR SHARE`), then the duplicate's System rows in id order, the order a System edit takes them
 * in. Each moved System gets a VENDOR_LINK_CHANGED event; the retirement writes a VendorChange and a VENDOR_CHANGED event on every
 * System still linked, as `setVendorStatus` does. Every query uses `tx`.
 */
export async function markVendorDuplicate(
  actor: Actor,
  duplicateId: string,
  targetId: string,
  reason: string,
): Promise<MarkDuplicateResult> {
  if (duplicateId === targetId) return { status: 409, error: DUPLICATE_SAME_VENDOR };
  return prisma.$transaction(async (tx) => {
    const lockDuplicate = () => lockVendor(tx, duplicateId);
    const lockTarget = () => lockVendorForLink(tx, targetId);
    let duplicate: Awaited<ReturnType<typeof lockVendor>>;
    let target: LockedVendor | null;
    if (duplicateId < targetId) {
      duplicate = await lockDuplicate();
      target = await lockTarget();
    } else {
      target = await lockTarget();
      duplicate = await lockDuplicate();
    }
    if (!duplicate) return { status: 404, error: "Vendor not found" };
    const refusal = linkRefusal(target);
    if (refusal || !target) return { status: refusal === VENDOR_NOT_FOUND ? 404 : 409, error: refusal ?? VENDOR_NOT_FOUND };
    if (duplicate.retiredAt !== null) return { status: 409, error: "The Vendor is already retired" };

    await tx.$queryRaw`SELECT "id" FROM "System" WHERE "vendorId" = ${duplicateId} ORDER BY "id" FOR UPDATE`;
    const linked = await tx.system.findMany({ where: { vendorId: duplicateId }, select: { id: true, name: true, evaluationClosedAt: true } });
    const moving = linked.filter(movesWithDuplicate);
    const staying = linked.filter((system) => !movesWithDuplicate(system));

    if (moving.length > 0) {
      await tx.system.updateMany({ where: { id: { in: moving.map((system) => system.id) } }, data: { vendorId: targetId } });
      for (const system of moving) {
        await logChangeEvent(system.id, "VENDOR_LINK_CHANGED", describeLinkChange(duplicate.name, target.name), actor.id, tx);
      }
    }

    const updated = await tx.vendor.update({
      where: { id: duplicateId },
      data: { retiredAt: new Date(), retiredById: actor.id, retiredReason: reason },
      select: VENDOR_SELECT,
    });
    await tx.vendorChange.create({
      data: { vendorId: duplicateId, kind: "RETIRED", detail: `Retired as a duplicate of "${target.name}" (${moving.length} moved, ${staying.length} stayed): ${reason}`, actorId: actor.id },
    });
    await recordOnLinkedSystems(tx, duplicateId, `Vendor "${duplicate.name}" retired as a duplicate of "${target.name}". Reason: ${reason}`, actor.id);

    const visible = await tx.system.findMany({
      where: { AND: [await visibleSystemsWhere(actor, tx), { id: { in: linked.map((system) => system.id) } }] },
      select: { id: true },
    });
    const canSee = new Set(visible.map((system) => system.id));
    const named = (list: typeof linked) => list.filter((system) => canSee.has(system.id)).map((system) => ({ id: system.id, name: system.name }));
    return {
      status: 200,
      vendor: toVendorView(updated),
      target: { id: target.id, name: target.name },
      movedCount: moving.length,
      moved: named(moving),
      stayedCount: staying.length,
      stayed: named(staying),
    };
  });
}
