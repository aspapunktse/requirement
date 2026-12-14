import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logChangeEvent } from "@/lib/change-events";
import { canChangeSystemClassification } from "@/lib/system-classification-change";
import { describeLinkChange, linkRefusal, lockVendorForLink } from "@/lib/vendors";
import {
  DATA_LOCATION_LABELS,
  DATA_PROCESSING_AGREEMENT_LABELS,
  VENDOR_DETAILS_REQUIRED_MESSAGE,
  type DataLocationValue,
  type DataProcessingAgreementValue,
} from "@/lib/vendor-detail-labels";
import {
  VENDOR_DETAIL_KEYS,
  dayDate,
  dayString,
  optionalText,
  vendorDetailFields,
  vendorLinkField,
} from "@/lib/vendor-details";

export const NAME_MAX = 200;
export const DESCRIPTION_MAX = 2000;

/**
 * The body of `PATCH /api/systems/[id]/details` (#246, #357, #561). A field left out is left unchanged; a text,
 * URL or date that is empty after trimming (or null) is cleared. The details are the name and description, the
 * Vendor the System links to (`vendorId`, an active Vendor, or null to clear it) and the "About the system"
 * fields (service URL, product and plan, data location, data processing agreement, contract reference, renewal
 * date and notice period). The legacy vendor name and vendor URLs are no longer edited: a key for one is ignored.
 */
export const systemDetailsSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(NAME_MAX, `Name can be at most ${NAME_MAX} characters`)
      .optional(),
    description: optionalText(DESCRIPTION_MAX, "Description"),
    ...vendorLinkField,
    ...vendorDetailFields,
  })
  .refine((data) => data.name !== undefined || data.description !== undefined || data.vendorId !== undefined || VENDOR_DETAIL_KEYS.some((key) => data[key] !== undefined), {
    message: "Provide at least one detail to change",
  });

export type SystemDetailsChanges = z.infer<typeof systemDetailsSchema>;

/** The shared Vendor a System links to, as its details show it (live: edits to the Vendor show here). */
export type LinkedVendor = { id: string; name: string; websiteUrl: string | null; trustUrl: string | null; retired: boolean };

/**
 * A System's details as the API and the page show them: the renewal date as `YYYY-MM-DD`. `vendor`, `vendorWebsiteUrl` and
 * `vendorTrustUrl` are the legacy free-text values (#357), kept as they were and shown only while `linkedVendor` is null (an
 * unresolved legacy row, #561); they are no longer edited.
 */
export type SystemDetails = {
  name: string;
  description: string | null;
  vendor: string | null;
  vendorWebsiteUrl: string | null;
  vendorId: string | null;
  linkedVendor: LinkedVendor | null;
  serviceUrl: string | null;
  productPlan: string | null;
  vendorTrustUrl: string | null;
  dataLocation: DataLocationValue | null;
  dataProcessingAgreement: DataProcessingAgreementValue | null;
  contractReference: string | null;
  contractRenewalDate: string | null;
  noticePeriodMonths: number | null;
};

/** The details a save can change; the Vendor link is handled on its own (it needs the database and writes its own event). */
type DetailKey = Exclude<keyof SystemDetails, "vendor" | "vendorWebsiteUrl" | "vendorTrustUrl" | "vendorId" | "linkedVendor">;

const SHOWN_MAX = 120;

function shown(key: DetailKey, value: SystemDetails[DetailKey]) {
  if (value === null) return "Not set";
  if (key === "dataLocation") return DATA_LOCATION_LABELS[value as DataLocationValue];
  if (key === "dataProcessingAgreement") return DATA_PROCESSING_AGREEMENT_LABELS[value as DataProcessingAgreementValue];
  if (key === "noticePeriodMonths") return `${value} ${value === 1 ? "month" : "months"}`;
  const flat = String(value).replace(/\s+/g, " ");
  return `"${flat.length > SHOWN_MAX ? `${flat.slice(0, SHOWN_MAX)}…` : flat}"`;
}

const FIELDS: { key: DetailKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "description", label: "Description" },
  { key: "serviceUrl", label: "Service URL" },
  { key: "productPlan", label: "Product and plan" },
  { key: "dataLocation", label: "Data location" },
  { key: "dataProcessingAgreement", label: "Data processing agreement" },
  { key: "contractReference", label: "Contract reference" },
  { key: "contractRenewalDate", label: "Contract renewal date" },
  { key: "noticePeriodMonths", label: "Notice period" },
];

/**
 * What an edit changes, as the Change Event's detail: `Name: "Old" → "New"; Vendor: "Not set" → "Acme"`.
 * Long values are cut at 120 characters so the timeline stays readable. Null when nothing differs.
 */
export function describeDetailsChange(
  before: SystemDetails,
  changes: Omit<SystemDetailsChanges, "vendorId">,
): { data: Partial<Pick<SystemDetails, DetailKey>>; detail: string } | null {
  const data: Record<string, unknown> = {};
  const parts: string[] = [];
  for (const { key, label } of FIELDS) {
    const next = changes[key];
    if (next === undefined || next === before[key]) continue;
    data[key] = next;
    parts.push(`${label}: ${shown(key, before[key])} → ${shown(key, next)}`);
  }
  return parts.length === 0 ? null : { data: data as Partial<Pick<SystemDetails, DetailKey>>, detail: parts.join("; ") };
}

export type SaveDetailsResult =
  | { status: 200; system: SystemDetails & { id: string } }
  | { status: 400; error: string }
  | { status: 403 | 404 };

/** The Vendor columns a details read needs, so the linked Vendor shows under its live name and URLs. */
export const LINKED_VENDOR_SELECT = { select: { id: true, name: true, websiteUrl: true, trustUrl: true, retiredAt: true } } as const;

const DETAIL_SELECT = {
  name: true,
  description: true,
  vendor: true,
  vendorWebsiteUrl: true,
  vendorId: true,
  vendorRecord: LINKED_VENDOR_SELECT,
  serviceUrl: true,
  productPlan: true,
  vendorTrustUrl: true,
  dataLocation: true,
  dataProcessingAgreement: true,
  contractReference: true,
  contractRenewalDate: true,
  noticePeriodMonths: true,
} as const;

type DetailRow = Omit<SystemDetails, "contractRenewalDate" | "linkedVendor"> & {
  contractRenewalDate: Date | null;
  vendorRecord: { id: string; name: string; websiteUrl: string | null; trustUrl: string | null; retiredAt: Date | null } | null;
};

/** A System row's details with the renewal date as `YYYY-MM-DD`. */
export function toSystemDetails(row: DetailRow): SystemDetails {
  return {
    name: row.name,
    description: row.description,
    vendor: row.vendor,
    vendorWebsiteUrl: row.vendorWebsiteUrl,
    vendorId: row.vendorId,
    linkedVendor: row.vendorRecord
      ? { id: row.vendorRecord.id, name: row.vendorRecord.name, websiteUrl: row.vendorRecord.websiteUrl, trustUrl: row.vendorRecord.trustUrl, retired: row.vendorRecord.retiredAt !== null }
      : null,
    serviceUrl: row.serviceUrl,
    productPlan: row.productPlan,
    vendorTrustUrl: row.vendorTrustUrl,
    dataLocation: row.dataLocation,
    dataProcessingAgreement: row.dataProcessingAgreement,
    contractReference: row.contractReference,
    contractRenewalDate: dayString(row.contractRenewalDate),
    noticePeriodMonths: row.noticePeriodMonths,
  };
}

/**
 * Saves a System's details and its Change Events in one transaction. The System row is locked first
 * (`FOR UPDATE`), so overlapping saves run one after the other and each diffs against what the one before
 * wrote, and the owner is re-read under the lock: this is the authoritative permission check, since the
 * route's earlier one can be stale by the time it gets here (an Admin may have handed the System over).
 *
 * The Vendor link (#561) is a request for `vendorId`. A Vendor to link to is locked `FOR SHARE` before the System's own lock
 * (a retire can't slip in between, and the order matches the Vendor edit's) and must exist and be active; an unknown or retired
 * one is refused (400), but keeping the Vendor the System already has is not a change, so a System whose Vendor was retired
 * later stays valid. Clearing the link on a System with a Deployment Facet that needs vendor details is refused (400), as is
 * clearing its service URL (#357); a System that has no link (an unresolved legacy row) is never blocked by an edit that doesn't
 * touch these. A link change is its own VENDOR_LINK_CHANGED event, apart from the SYSTEM_DETAILS_CHANGED event for the rest.
 * Every query uses `tx`.
 */
export async function saveSystemDetails(
  actor: { id: string; role: UserRole },
  systemId: string,
  changes: SystemDetailsChanges,
): Promise<SaveDetailsResult> {
  const { vendorId: wantedVendorId, ...detailChanges } = changes;
  return prisma.$transaction(async (tx) => {
    // The Vendor first (see above); its refusal is held until the System is known to exist and the actor may edit it.
    const wantedVendor = wantedVendorId ? await lockVendorForLink(tx, wantedVendorId) : null;

    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "System" WHERE "id" = ${systemId} FOR UPDATE`;
    if (locked.length === 0) return { status: 404 };
    const row = await tx.system.findUnique({
      where: { id: systemId },
      select: { id: true, ownerId: true, ...DETAIL_SELECT, deploymentFacets: { select: { requiresVendorDetails: true } } },
    });
    if (!row) return { status: 404 };
    if (!canChangeSystemClassification(actor, row)) return { status: 403 };
    const current = toSystemDetails(row);
    const change = describeDetailsChange(current, detailChanges);

    const needsVendorDetails = row.deploymentFacets.some((facet) => facet.requiresVendorDetails);
    const linkChanged = wantedVendorId !== undefined && wantedVendorId !== row.vendorId;
    if (linkChanged) {
      if (wantedVendorId === null) {
        if (needsVendorDetails) return { status: 400, error: VENDOR_DETAILS_REQUIRED_MESSAGE };
      } else {
        const refusal = linkRefusal(wantedVendor);
        if (refusal) return { status: 400, error: refusal };
      }
    }
    if (!change && !linkChanged) return { status: 200, system: { id: row.id, ...current } };

    if (needsVendorDetails && change?.data.serviceUrl === null) return { status: 400, error: VENDOR_DETAILS_REQUIRED_MESSAGE };

    const { contractRenewalDate, ...rest } = change?.data ?? {};
    const updated = await tx.system.update({
      where: { id: row.id },
      data: {
        ...rest,
        ...(contractRenewalDate !== undefined && { contractRenewalDate: contractRenewalDate === null ? null : dayDate(contractRenewalDate) }),
        ...(linkChanged && { vendorId: wantedVendorId }),
      },
      select: { id: true, ...DETAIL_SELECT },
    });
    if (change) await logChangeEvent(row.id, "SYSTEM_DETAILS_CHANGED", change.detail, actor.id, tx);
    if (linkChanged) {
      await logChangeEvent(row.id, "VENDOR_LINK_CHANGED", describeLinkChange(current.linkedVendor?.name ?? null, wantedVendor?.name ?? null), actor.id, tx);
    }
    return { status: 200, system: { id: updated.id, ...toSystemDetails(updated) } };
  });
}
