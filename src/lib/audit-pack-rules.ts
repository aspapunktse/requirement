import { z } from "zod";
import type { AuditPlanEntryKind } from "@prisma/client";
import type { EvidenceReference } from "@/lib/workpaper-rules";
import type { ScoreParts } from "@/lib/audit-plan-rules";

/**
 * The export pack (#640, slice 3 of #555): the approved Audit Plan and the selected signed-off Workpapers of its audits, as one document an
 * Internal Auditor hands to an external auditor. Prisma-free at runtime, so a client component may import it. There is no guest workspace
 * (that waits for #560): the pack is built for the Internal Auditor, who prints it as a PDF.
 */

export const ROLES_ALLOWED_TO_EXPORT_PACKS = ["INTERNAL_AUDITOR"] as const;

export const PACK_PURPOSES = ["Certification audit", "Surveillance audit", "Customer audit", "Other"] as const;

export const PACK_NOT_APPROVED_REFUSAL = "Only the approved Audit Plan can be exported. Wait for an Admin to approve it.";
export const PACK_NOT_SIGNED_OFF_REFUSAL = "Only signed-off Workpapers can be exported. Take the ones still in progress out of the selection.";
export const PACK_FOREIGN_WORKPAPER_REFUSAL = "A selected Workpaper doesn't belong to an Internal Audit of this plan.";

/** The text every pack's Change Event starts with after the plan's label, so the log of packs can be read back from the trail. */
export const PACK_EVENT_MARKER = "export pack built";

/** The selection: which signed-off Workpapers go in with the plan (none is allowed: the plan alone), for whom and why. */
export const exportPackSchema = z.object({
  workpaperIds: z.array(z.string().min(1)).max(200, "Select at most 200 Workpapers."),
  recipient: z
    .string()
    .max(200)
    .transform((value) => value.trim())
    .optional(),
  purpose: z.enum(PACK_PURPOSES).optional(),
});
export type ExportPackInput = z.infer<typeof exportPackSchema>;

export type PackEntry = {
  rank: number;
  name: string;
  kind: AuditPlanEntryKind;
  inPlan: boolean;
  scoreRank: number;
  parts: ScoreParts;
  override: { rank: number; reason: string } | null;
  audit: { title: string; status: string } | null;
};

export type PackWorkpaper = {
  id: string;
  auditTitle: string;
  entryName: string | null;
  preparedByName: string;
  signedOffByName: string | null;
  signedOffAt: string | null;
  scope: string;
  population: string;
  sampleSize: number | null;
  sampleRationale: string;
  conclusion: string;
  evidenceReferences: EvidenceReference[];
};

export type AuditPack = {
  builtAt: string;
  builtByName: string;
  recipient: string | null;
  purpose: string | null;
  plan: { year: number; revision: number; capacity: number; approvedAt: string | null; approvedByName: string | null; entries: PackEntry[] };
  workpapers: PackWorkpaper[];
};

/** One earlier pack, read back from the audit trail. */
export type PackLogRow = { id: string; at: string; detail: string };
