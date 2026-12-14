import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { toEvidenceView, type EvidenceItemView } from "@/lib/evidence";

/**
 * Organization Evidence (#576, mirroring a System's Evidence records of #455): a link with a title, the date it was collected and
 * an optional expiry, on an Organization Control Implementation. Links only: a document (SystemDocument) belongs to one System, so
 * there is none to point at. The validity rule is the System's: the person's own expiry wins, else the Control's
 * `evidenceValidityMonths` after the collected date, else it doesn't expire (`effectiveExpiry` in `evidence.ts`).
 */

type Db = Pick<Prisma.TransactionClient, "organizationEvidenceItem">;

const date = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Not a date")
  .transform((value) => new Date(value));

const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Evidence links must be http or https URLs");

/** `POST /api/organization/controls/[controlId]/evidence`. */
export const addOrganizationEvidenceSchema = z.object({
  kind: z.literal("LINK"),
  url: httpUrl,
  title: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  collectedAt: date.optional(),
  expiresAt: date.nullable().optional(),
});

/** A collected date may be a day ahead, for a client in a time zone ahead of the server. */
export const FUTURE_SLACK_MS = 24 * 60 * 60 * 1000;

/** The Organization Evidence of one implementation as the card shows it, oldest collected first. */
export async function listOrganizationEvidence(db: Db, implementationId: string, validityMonths: number | null, now: Date): Promise<EvidenceItemView[]> {
  const items = await db.organizationEvidenceItem.findMany({
    where: { organizationControlImplementationId: implementationId },
    orderBy: [{ collectedAt: "asc" }, { id: "asc" }],
  });
  return items.map((item) => toOrganizationEvidenceView(item, validityMonths, now));
}

export function toOrganizationEvidenceView(
  item: { id: string; url: string; title: string | null; collectedAt: Date; expiresAt: Date | null },
  validityMonths: number | null,
  now: Date,
): EvidenceItemView {
  return toEvidenceView({ ...item, kind: "LINK", systemDocumentId: null }, validityMonths, now);
}
