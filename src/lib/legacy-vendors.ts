import { Prisma, type OnboardingStatus, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { closedRefusalText } from "@/lib/system-closed";
import { findLikelyMatches, matchKind, normalizeVendorName, type VendorMatchKind } from "@/lib/vendor-rules";
import { createVendorIn, describeLinkChange, lockVendorForLink, linkRefusal, type VendorMatch, type VendorView } from "@/lib/vendors";

/**
 * Linking the legacy vendor rows (#562, #358). Since #561 a System links to a shared Vendor; every System that predates it
 * still has only the free-text `vendor`, `vendorWebsiteUrl` and `vendorTrustUrl` of #357. Such a System, with no linked Vendor
 * and a legacy name set, is an *unresolved legacy row*. This module groups them for review (the pre-check script and the admin
 * page share it) and links them, singly or by group, to an existing active Vendor or a new one. The legacy strings are never
 * touched.
 */

export type LegacySystem = { id: string; name: string; status: OnboardingStatus; closed?: boolean; vendor: string; vendorWebsiteUrl: string | null; vendorTrustUrl: string | null };

/** The most common spelling of the legacy name in a group, with how many Systems use it. */
export type LegacySpelling = { name: string; count: number };

export type LegacyGroup = {
  /** The normalized legacy name every System in the group shares; the group's identity. */
  key: string;
  /** The spelling shown for the group: the most common one. */
  name: string;
  spellings: LegacySpelling[];
  systems: LegacySystem[];
  /** Distinct website and trust URLs among the group's Systems (equal once case and a trailing slash are ignored). */
  websiteUrls: string[];
  trustUrls: string[];
  websiteConflict: boolean;
  trustConflict: boolean;
  /** Other groups whose name looks like this one's (a close spelling, or one inside the other): possibly the same supplier. */
  similarGroups: { key: string; name: string; match: VendorMatchKind }[];
  /** Existing Vendors, retired ones included and flagged, whose name resembles the group's. */
  likelyVendors: VendorMatch[];
};

/** `systemCount` is every unresolved System; `linkableCount` leaves out those whose evaluation is closed (read-only, ADR 0015). */
export type LegacyReport = { groups: LegacyGroup[]; systemCount: number; linkableCount: number };

type VendorLite = { id: string; name: string; websiteUrl: string | null; retired: boolean };

/** The grouping key: the normalized name, or the lower-cased trimmed name when normalizing leaves nothing (a name of punctuation only). */
export function legacyGroupKey(name: string): string {
  return normalizeVendorName(name) || name.trim().toLowerCase();
}

/** Capital letters in a name: on a count tie the spelling with more is shown, so "Atlassian" wins over "atlassian". */
const upperCount = (name: string) => (name.match(/\p{Lu}/gu) ?? []).length;

/** A URL compared for conflicts: scheme and host lower-cased, an empty path's trailing slash dropped; path and query keep their case. */
function urlKey(url: string): string {
  const raw = url.trim();
  try {
    const parsed = new URL(raw);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${path}${parsed.search}${parsed.hash}`;
  } catch {
    return raw;
  }
}

function distinctUrls(values: (string | null)[]): string[] {
  const seen = new Map<string, string>();
  for (const value of values) {
    if (value === null || value.trim() === "") continue;
    const key = urlKey(value);
    if (!seen.has(key)) seen.set(key, value.trim());
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Groups unresolved legacy Systems by normalized vendor name. Pure: callers pass the Systems and the existing Vendors. Groups come
 * largest first, then by name; Systems in a group by name.
 */
export function groupLegacySystems(systems: LegacySystem[], vendors: VendorLite[]): LegacyReport {
  const byKey = new Map<string, LegacySystem[]>();
  for (const system of systems) {
    if (system.vendor.trim() === "") continue;
    const key = legacyGroupKey(system.vendor);
    byKey.set(key, [...(byKey.get(key) ?? []), system]);
  }
  const groups: LegacyGroup[] = [...byKey.entries()].map(([key, members]) => {
    const counts = new Map<string, number>();
    for (const member of members) counts.set(member.vendor.trim(), (counts.get(member.vendor.trim()) ?? 0) + 1);
    const spellings = [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || upperCount(b.name) - upperCount(a.name) || a.name.localeCompare(b.name));
    const websiteUrls = distinctUrls(members.map((member) => member.vendorWebsiteUrl));
    const trustUrls = distinctUrls(members.map((member) => member.vendorTrustUrl));
    const name = spellings[0].name;
    return {
      key,
      name,
      spellings,
      systems: [...members].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
      websiteUrls,
      trustUrls,
      websiteConflict: websiteUrls.length > 1,
      trustConflict: trustUrls.length > 1,
      similarGroups: [],
      likelyVendors: findLikelyMatches(name, vendors).map((vendor) => ({ id: vendor.id, name: vendor.name, websiteUrl: vendor.websiteUrl, retired: vendor.retired, match: vendor.match })),
    };
  });
  for (const group of groups) {
    for (const other of groups) {
      if (other === group) continue;
      const kind = matchKind(group.name, other.name);
      if (kind) group.similarGroups.push({ key: other.key, name: other.name, match: kind });
    }
    group.similarGroups.sort((a, b) => a.name.localeCompare(b.name));
  }
  groups.sort((a, b) => b.systems.length - a.systems.length || a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
  const all = groups.flatMap((group) => group.systems);
  return { groups, systemCount: all.length, linkableCount: all.filter((system) => !system.closed).length };
}

const LEGACY_WHERE = { vendorId: null, vendor: { not: null } } satisfies Prisma.SystemWhereInput;

/** The report of every unresolved legacy row, read in one snapshot. Admins and Compliance Managers see every System, so nothing is filtered. */
export async function loadLegacyReport(): Promise<LegacyReport> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.system.findMany({
      where: LEGACY_WHERE,
      select: { id: true, name: true, status: true, evaluationClosedAt: true, vendor: true, vendorWebsiteUrl: true, vendorTrustUrl: true },
    });
    const vendors = await tx.vendor.findMany({ select: { id: true, name: true, websiteUrl: true, retiredAt: true } });
    return groupLegacySystems(
      rows.flatMap(({ evaluationClosedAt, ...row }) => (row.vendor === null ? [] : [{ ...row, vendor: row.vendor, closed: evaluationClosedAt !== null }])),
      vendors.map((vendor) => ({ id: vendor.id, name: vendor.name, websiteUrl: vendor.websiteUrl, retired: vendor.retiredAt !== null })),
    );
  }, READ_SNAPSHOT);
}

// ---- Linking ----

type Actor = { id: string; role: UserRole };

export type LegacyLinkTarget =
  | { vendorId: string }
  | { create: { name: string; websiteUrl?: string | null; trustUrl?: string | null; createAnyway?: boolean } };

export type LegacyLinkResult =
  | { status: 200; vendor: VendorView | { id: string; name: string }; linked: number }
  | { status: 201; vendor: VendorView; linked: number }
  | { status: 400 | 404 | 409; error: string; matches?: VendorMatch[] };

/**
 * Links the given Systems to one Vendor, all or none. Lock order is the Vendor first (a share lock for an existing one), then the
 * Systems in id order, as a System edit takes them. The whole request is refused, writing nothing, if a System is missing, is
 * already linked or has no legacy vendor to resolve, or if the Vendor is missing or retired. A new Vendor goes through the same
 * likely-match check as `POST /api/vendors`: without `createAnyway` a name that resembles an existing Vendor is a 409 with the
 * matches. One VENDOR_LINK_CHANGED event per System, in the same transaction. The legacy strings stay as they are. The caller has
 * checked the role (`canCurateVendors`).
 */
export async function linkLegacySystems(actor: Actor, systemIds: string[], target: LegacyLinkTarget): Promise<LegacyLinkResult> {
  const ids = [...new Set(systemIds)].sort();
  return prisma.$transaction(async (tx) => {
    let existing: { id: string; name: string } | null = null;
    if ("vendorId" in target) {
      const locked = await lockVendorForLink(tx, target.vendorId);
      const refusal = linkRefusal(locked);
      if (refusal) return { status: locked ? 400 : 404, error: refusal };
      existing = locked;
    }

    await tx.$queryRaw`SELECT "id" FROM "System" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
    const rows = await tx.system.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, status: true, evaluationClosedAt: true, vendorId: true, vendor: true } });
    if (rows.length !== ids.length) return { status: 404, error: "A selected System doesn't exist" };
    const linked = rows.find((row) => row.vendorId !== null);
    if (linked) return { status: 409, error: `"${linked.name}" is already linked to a Vendor` };
    const closed = rows.find((row) => row.evaluationClosedAt !== null);
    if (closed) return { status: 409, error: `"${closed.name}": ${closedRefusalText(closed.status)}` };
    const bare = rows.find((row) => row.vendor === null || row.vendor.trim() === "");
    if (bare) return { status: 409, error: `"${bare.name}" has no legacy vendor to link` };

    let vendor: VendorView | { id: string; name: string };
    let created = false;
    if (existing) {
      vendor = existing;
    } else {
      const input = (target as { create: Extract<LegacyLinkTarget, { create: unknown }>["create"] }).create;
      const result = await createVendorIn(tx, actor, input);
      if (result.status === 409) return { status: 409, error: result.error, matches: result.matches };
      vendor = result.vendor;
      created = true;
    }

    await tx.system.updateMany({ where: { id: { in: ids }, vendorId: null }, data: { vendorId: vendor.id } });
    await tx.changeEvent.createMany({ data: rows.map((row) => ({ systemId: row.id, action: "VENDOR_LINK_CHANGED" as const, detail: describeLinkChange(null, vendor.name), actorId: actor.id })) });
    return created ? { status: 201, vendor: vendor as VendorView, linked: ids.length } : { status: 200, vendor, linked: ids.length };
  }, { timeout: 30_000, maxWait: 10_000 });
}
