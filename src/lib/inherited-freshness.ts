import { prisma } from "@/lib/prisma";
import { inheritanceSourcesFor, isInheritanceSource, isSharedSource, resolveEffectiveStatus } from "@/lib/effective-status";
import { loadOrganizationStatuses, loadProviderSources, toOwnAssessment } from "@/lib/effective-status-data";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { effectiveExpiry } from "@/lib/evidence";
import { renewalIsOverdue } from "@/lib/evidence-renewal-rules";
import { utcToday } from "@/lib/vendor-review-rules";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import type { Prisma, UserRole } from "@prisma/client";

/**
 * The Evidence freshness of fully inherited Controls on a System page (#579, slice 4 of #548).
 *
 * When a System's coverage of a Control is fully inherited (the Organization's implementation, or a Provider's Full Offering that
 * gives credit), Evidence renewal is requested from that source, not from the dependent. The dependent's Controls tab shows only
 * a summary of how fresh the source's Evidence is, and it applies the SOURCE RECORD's own permissions:
 *
 * - the Organization's Evidence is readable by every signed-in User (the Organization Controls page is), so its summary shows;
 * - a Provider's Evidence is readable only by someone who can open the Provider System (`visibleSystemsWhere`); for anyone else
 *   the row says only that it is inherited and who from (the name every dependent already gets), with no freshness, no dates,
 *   no counts and no renewal state, so restricted Evidence never shows here.
 *
 * The summary is derived from dates and the source's request state alone: never a title, link, note or document. Shared coverage
 * is not listed (the dependent's own half, and its own request, stay visible on its own card).
 */

export const EXPIRING_SOON_DAYS = 30;

export type EvidenceFreshness = "CURRENT" | "EXPIRING" | "EXPIRED" | "NONE";
export const FRESHNESS_LABEL: Record<EvidenceFreshness, string> = { CURRENT: "Current", EXPIRING: "Expiring soon", EXPIRED: "Expired", NONE: "No Evidence" };

export type InheritedFreshness = {
  controlId: string;
  source: { kind: "ORGANIZATION" | "PROVIDER"; name: string };
  /** False when the viewer can't open the Provider: nothing below is filled in then. */
  readable: boolean;
  freshness: EvidenceFreshness | null;
  evidenceCount: number | null;
  /** The earliest effective expiry among the source's Evidence (YYYY-MM-DD), or null. */
  earliestExpiry: string | null;
  /** The source's own open renewal request, when it has one (state is Open, Awaiting review, Returned or Paused). */
  renewal: { state: string; dueDate: string; overdue: boolean } | null;
};

/** Pure: the freshness of a source's Evidence at `now` from each item's dates. */
export function freshnessOf(
  items: { collectedAt: Date; expiresAt: Date | null }[],
  validityMonths: number | null,
  now: Date,
): { freshness: EvidenceFreshness; earliestExpiry: Date | null } {
  if (items.length === 0) return { freshness: "NONE", earliestExpiry: null };
  const expiries = items.map((item) => effectiveExpiry(item, validityMonths));
  const dated = expiries.filter((expiry): expiry is Date => expiry !== null).sort((a, b) => a.getTime() - b.getTime());
  const earliestExpiry = dated[0] ?? null;
  // The source is as fresh as its freshest Evidence: Expired only when every item has expired.
  const live = expiries.filter((expiry) => expiry === null || expiry.getTime() > now.getTime());
  if (live.length === 0) return { freshness: "EXPIRED", earliestExpiry };
  const freshest = live.includes(null) ? null : Math.max(...live.map((expiry) => expiry!.getTime()));
  return { freshness: freshest !== null && freshest <= addDaysUtc(now, EXPIRING_SOON_DAYS).getTime() ? "EXPIRING" : "CURRENT", earliestExpiry };
}

function addDaysUtc(date: Date, days: number) {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

/**
 * The inherited-freshness summaries of one System's fully inherited Controls, for `viewer`, by Control id. It reads several tables
 * (statuses, Provider visibility, Evidence, renewal state), so it does all its reads in one RepeatableRead snapshot, on `tx`.
 */
export function loadInheritedFreshness(viewer: { id: string; role: UserRole }, systemId: string, now = new Date()): Promise<InheritedFreshness[]> {
  return prisma.$transaction((tx) => readInheritedFreshness(tx, viewer, systemId, now), READ_SNAPSHOT);
}

async function readInheritedFreshness(tx: Prisma.TransactionClient, viewer: { id: string; role: UserRole }, systemId: string, now: Date): Promise<InheritedFreshness[]> {
  const assessments = await tx.controlAssessment.findMany({
    where: { systemId },
    select: { status: true, assessedById: true, control: { select: { id: true, applicability: true, evidenceValidityMonths: true } } },
  });
  if (assessments.length === 0) return [];
  const controlIds = assessments.map((row) => row.control.id);
  const [organizationStatuses, providerSources] = await Promise.all([loadOrganizationStatuses(controlIds, tx), loadProviderSources([systemId], controlIds, tx)]);

  type Full = { controlId: string; validityMonths: number | null; source: { kind: "ORGANIZATION" } | { kind: "PROVIDER"; id: string; name: string } };
  const full: Full[] = [];
  for (const row of assessments) {
    const effective = resolveEffectiveStatus(
      toOwnAssessment(row),
      inheritanceSourcesFor(row.control, organizationStatuses.get(row.control.id), providerSources.get(systemId)?.get(row.control.id)),
    );
    if (!isInheritanceSource(effective.source) || isSharedSource(effective.source)) continue;
    const source = effective.source;
    full.push({
      controlId: row.control.id,
      validityMonths: row.control.evidenceValidityMonths,
      source: source.kind === "ORGANIZATION" ? { kind: "ORGANIZATION" } : { kind: "PROVIDER", id: source.provider.id, name: source.provider.name },
    });
  }
  if (full.length === 0) return [];

  const providerIds = [...new Set(full.flatMap((entry) => (entry.source.kind === "PROVIDER" ? [entry.source.id] : [])))];
  const visible = new Set(
    providerIds.length === 0 ? [] : (await tx.system.findMany({ where: { id: { in: providerIds }, ...(await visibleSystemsWhere(viewer, tx)) }, select: { id: true } })).map((row) => row.id),
  );

  const orgControlIds = full.filter((entry) => entry.source.kind === "ORGANIZATION").map((entry) => entry.controlId);
  const readableProviderPairs = full.filter((entry) => entry.source.kind === "PROVIDER" && visible.has(entry.source.id));
  const [orgRows, providerRows] = await Promise.all([
    orgControlIds.length === 0
      ? []
      : tx.organizationControlImplementation.findMany({
          where: { controlId: { in: orgControlIds } },
          select: {
            controlId: true,
            evidenceItems: { select: { collectedAt: true, expiresAt: true } },
            renewalSetup: { select: { enabled: true, requests: { where: { state: { notIn: ["ACCEPTED", "ENDED"] } }, select: { state: true, dueDate: true } } } },
          },
        }),
    readableProviderPairs.length === 0
      ? []
      : tx.controlAssessment.findMany({
          where: { OR: readableProviderPairs.map((entry) => ({ systemId: (entry.source as { id: string }).id, controlId: entry.controlId })) },
          select: {
            systemId: true,
            controlId: true,
            evidenceItems: { select: { collectedAt: true, expiresAt: true } },
            renewalSetup: { select: { enabled: true, requests: { where: { state: { notIn: ["ACCEPTED", "ENDED"] } }, select: { state: true, dueDate: true } } } },
          },
        }),
  ]);
  const orgByControl = new Map(orgRows.map((row) => [row.controlId, row]));
  const providerByPair = new Map(providerRows.map((row) => [`${row.systemId}:${row.controlId}`, row]));
  const today = utcToday(now);

  return full.map((entry): InheritedFreshness => {
    const source = { kind: entry.source.kind, name: entry.source.kind === "ORGANIZATION" ? "the Organization" : entry.source.name };
    const record = entry.source.kind === "ORGANIZATION" ? orgByControl.get(entry.controlId) : visible.has(entry.source.id) ? providerByPair.get(`${entry.source.id}:${entry.controlId}`) : undefined;
    const readable = entry.source.kind === "ORGANIZATION" || visible.has(entry.source.id);
    if (!readable) return { controlId: entry.controlId, source, readable: false, freshness: null, evidenceCount: null, earliestExpiry: null, renewal: null };
    const items = record?.evidenceItems ?? [];
    const { freshness, earliestExpiry } = freshnessOf(items, entry.validityMonths, now);
    const request = record?.renewalSetup?.enabled ? record.renewalSetup.requests[0] : undefined;
    return {
      controlId: entry.controlId,
      source,
      readable: true,
      freshness,
      evidenceCount: items.length,
      earliestExpiry: earliestExpiry ? earliestExpiry.toISOString().slice(0, 10) : null,
      renewal: request
        ? { state: request.state, dueDate: request.dueDate.toISOString().slice(0, 10), overdue: request.state !== "PAUSED" && renewalIsOverdue(request.dueDate, today) }
        : null,
    };
  });
}