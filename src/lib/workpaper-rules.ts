import { z } from "zod";
import type { InternalAuditStatus, WorkpaperDecision, WorkpaperStatus } from "@prisma/client";
import { MAX_EVIDENCE_LINKS, safeHttpUrl } from "@/lib/check-up-response-rules";

/**
 * The Workpaper (#639, slice 2 of #555): who may do what, what a submission must hold and the shapes the routes, the page and My tasks share.
 * Prisma-free at runtime, so a client component may import it.
 *
 * - Private to Internal Auditors: every other role, Admin included, is refused reading and writing, and nothing is exposed.
 * - The preparer (the Internal Auditor who created it) is the only one who edits it, and only while it is a draft or returned.
 * - A second Internal Auditor, never the preparer, signs off or returns it (a return needs a reason). Signed off is final.
 * - Writing needs the Internal Audit to be launched: no Workpaper, edit or submission on a draft or closed audit. Deciding an already
 *   submitted Workpaper is still allowed once the audit has closed, and reading always is.
 */

export const ROLES_ALLOWED_TO_USE_WORKPAPERS = ["INTERNAL_AUDITOR"] as const;

export const WORKPAPER_STATUS_LABEL: Record<WorkpaperStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Waiting for a second Internal Auditor",
  RETURNED: "Returned",
  SIGNED_OFF: "Signed off",
};

export const NOT_LAUNCHED_REFUSAL = "A Workpaper can only be prepared or changed while the Internal Audit is launched.";
export const CLOSED_REFUSAL = "This Internal Audit is closed, so its Workpaper can't be prepared, changed or submitted any more.";
export const NOT_EDITABLE_REFUSAL = "Only a draft or returned Workpaper can be changed.";
export const NOT_PREPARER_REFUSAL = "Only the preparer can change or submit this Workpaper.";
export const STALE_REVISION_REFUSAL = "A newer revision of this Workpaper was sent since you opened it. Read it again before deciding.";
export const OWN_WORKPAPER_REFUSAL = "You prepared this Workpaper, so another Internal Auditor has to sign it off or return it.";
export const NOT_AWAITING_REFUSAL = "This Workpaper is not waiting for sign-off.";

/** Why an audit in `status` takes no Workpaper write, or null. */
export function auditWriteRefusal(status: InternalAuditStatus): string | null {
  if (status === "LAUNCHED") return null;
  return status === "CLOSED" ? CLOSED_REFUSAL : NOT_LAUNCHED_REFUSAL;
}

// --- Input --------------------------------------------------------------------------------------------------------------------------

export const MAX_TEXT_LENGTH = 8000;
export const MAX_SHORT_LENGTH = 500;
export const MAX_REFERENCE_NOTE_LENGTH = 500;
export const MAX_REASON_LENGTH = 2000;

export type EvidenceReference = { url: string; note: string | null };

const text = (max: number) => z.string().max(max).transform((value) => value.trim());

const referenceSchema = z.object({
  url: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => safeHttpUrl(value) !== null, "An evidence reference must be an http(s) link."),
  note: z
    .string()
    .max(MAX_REFERENCE_NOTE_LENGTH)
    .nullish()
    .transform((value) => {
      const trimmed = (value ?? "").trim();
      return trimmed === "" ? null : trimmed;
    }),
});

/** The working copy of a Workpaper. Any of it may be empty while a draft; `submissionProblem` says what a submission needs. */
export const workpaperContentSchema = z.object({
  scope: text(MAX_TEXT_LENGTH),
  population: text(MAX_SHORT_LENGTH),
  sampleSize: z.number().int().min(0).max(1_000_000_000).nullable(),
  sampleRationale: text(MAX_TEXT_LENGTH),
  conclusion: text(MAX_TEXT_LENGTH),
  notes: text(MAX_TEXT_LENGTH),
  evidenceReferences: z.array(referenceSchema).max(MAX_EVIDENCE_LINKS, `At most ${MAX_EVIDENCE_LINKS} evidence references.`),
});

export type WorkpaperContent = z.infer<typeof workpaperContentSchema>;

/** The revision the reviewer read: a decision applies to that one only. */
const revision = z.number().int().min(1);

export const signOffWorkpaperSchema = z.object({ revision });

export const returnWorkpaperSchema = z.object({
  revision,
  reason: z
    .string()
    .max(MAX_REASON_LENGTH)
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, "A reason is required."),
});

/** What a submission lacks, or null: a scope, a sample rationale and at least one evidence reference. */
export function submissionProblem(content: Pick<WorkpaperContent, "scope" | "sampleRationale" | "evidenceReferences">): string | null {
  if (content.scope.trim() === "") return "Describe the scope before sending the Workpaper for sign-off.";
  if (content.sampleRationale.trim() === "") return "Write the sample rationale before sending the Workpaper for sign-off.";
  if (content.evidenceReferences.length === 0) return "Add at least one evidence reference before sending the Workpaper for sign-off.";
  return null;
}

/** Whether `user` could sign off or return a Workpaper prepared by `preparedById` (the status is checked on its own). */
export const canDecideWorkpaper = (user: { id: string }, preparedById: string) => user.id !== preparedById;

// --- Shapes -------------------------------------------------------------------------------------------------------------------------

export type WorkpaperRevisionView = WorkpaperContent & {
  number: number;
  submittedByName: string;
  submittedAt: string;
  decision: WorkpaperDecision | null;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
};

export type WorkpaperView = WorkpaperContent & {
  id: string;
  internalAuditId: string;
  auditTitle: string;
  auditStatus: InternalAuditStatus;
  status: WorkpaperStatus;
  preparedById: string;
  preparedByName: string;
  createdAt: string;
  updatedAt: string;
  /** Every submission and its decision, oldest first. Never changed or removed. */
  revisions: WorkpaperRevisionView[];
};
