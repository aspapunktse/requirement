import { z } from "zod";
import type { UserRole } from "@prisma/client";
import { MAX_EVIDENCE_VALIDITY_MONTHS } from "@/lib/evidence";
import { parseDate } from "@/lib/vendor-review-rules";

/**
 * The plain rules of Evidence renewal setup (#576, slice 1 of #548), free of server code so the Renewal card can import them in
 * the browser: who may do what, who is unavailable, and the request bodies. Dates are calendar dates held as UTC midnight.
 *
 * A target is a System's Control Assessment or an Organization Control Implementation. Its owner is never stored: the System's
 * current owner, or the Control's current Control Owner.
 */

export const RENEWAL_REASON_MAX = 1000;

export type RenewalMode = "EXPIRY" | "CADENCE";
export const RENEWAL_MODE_LABEL: Record<RenewalMode, string> = { EXPIRY: "Follows the Evidence's expiry", CADENCE: "Fixed cadence" };

/**
 * Who enables, edits, disables and reassigns renewal: Compliance Managers only. The issue names no other role, and an Admin is not
 * a reviewer either, so an Admin gets the conservative answer, as for Vendor reviews (flagged on the pull request).
 */
export function canManageEvidenceRenewal(user: { role: UserRole }) {
  return user.role === "COMPLIANCE_MANAGER";
}

type Person = { id: string; role: UserRole; deactivatedAt: Date | null };

/** Whether `person` can act as reviewer: an active Compliance Manager. */
export function isEligibleRenewalReviewer(person: Pick<Person, "role" | "deactivatedAt">): boolean {
  return person.deactivatedAt === null && person.role === "COMPLIANCE_MANAGER";
}

export type RenewalProblem = "OWNER_MISSING" | "REVIEWER_UNAVAILABLE" | "REVIEWER_IS_OWNER";

/**
 * What is wrong with an enabled setup right now, derived and never stored. No owner (an Organization Control with no Control Owner,
 * or an owner who is deactivated) is flagged to Compliance Managers; a reviewer who is deactivated or no longer a Compliance
 * Manager, or who is the owner, makes a reassignment task for them.
 */
export function renewalProblems(owner: Pick<Person, "id" | "deactivatedAt"> | null, reviewer: Person): RenewalProblem[] {
  const problems: RenewalProblem[] = [];
  if (owner === null || owner.deactivatedAt !== null) problems.push("OWNER_MISSING");
  if (!isEligibleRenewalReviewer(reviewer)) problems.push("REVIEWER_UNAVAILABLE");
  if (owner !== null && owner.id === reviewer.id) problems.push("REVIEWER_IS_OWNER");
  return problems;
}

/** The sentence a problem shows as, with the people named. */
export function describeProblem(problem: RenewalProblem, people: { owner: string | null; reviewer: string }): string {
  if (problem === "OWNER_MISSING") return people.owner ? `The owner ${people.owner} is deactivated` : "There is no owner";
  if (problem === "REVIEWER_UNAVAILABLE") return `The reviewer ${people.reviewer} is deactivated or no longer a Compliance Manager`;
  return `The reviewer ${people.reviewer} is also the owner`;
}

export type RenewalView = {
  /** Whether the viewer may enable, edit, disable and reassign (a Compliance Manager) on a target that can be written. */
  canManage: boolean;
  /** Why a Compliance Manager can't change it right now (a closed System), else null. */
  readOnlyReason: string | null;
  /** Null: renewal was never set up on this target. */
  setup: {
    enabled: boolean;
    reviewer: { id: string; name: string };
    mode: RenewalMode;
    cadenceMonths: number | null;
    /** `YYYY-MM-DD`. */
    firstDueDate: string;
    allowAttestationOnly: boolean;
  } | null;
  /** The current owner of the work, derived: the System's owner or the Control Owner. Null: none. */
  owner: { id: string; name: string; deactivated: boolean } | null;
  /** Derived while the setup is enabled; empty otherwise. */
  problems: RenewalProblem[];
  /** Newest first; only for a Compliance Manager or an Admin, empty for everyone else. */
  history: { at: string; by: string; kind: string; detail: string; reason: string | null }[];
  /** Active Compliance Managers other than the owner, for the reviewer pick; only for someone who can manage. */
  reviewers: { id: string; name: string }[];
};

const reason = z
  .string({ message: "A reason is required" })
  .trim()
  .min(1, "A reason is required")
  .max(RENEWAL_REASON_MAX, `The reason can be at most ${RENEWAL_REASON_MAX} characters`);

const optionalReason = z
  .string({ message: "The reason must be text" })
  .trim()
  .max(RENEWAL_REASON_MAX, `The reason can be at most ${RENEWAL_REASON_MAX} characters`)
  .optional()
  .transform((value) => value || null);

const firstDueDate = z
  .string({ message: "The first due date is required" })
  .transform((text, ctx) => {
    const date = parseDate(text);
    if (!date) ctx.addIssue({ code: "custom", message: "The first due date must be a date (YYYY-MM-DD)" });
    return date ?? new Date(NaN);
  });

/** `PUT .../renewal`: enable, re-enable or edit the setup. The reason is optional here, required to disable and to reassign. */
export const renewalSetupSchema = z
  .object({
    reviewerId: z.string({ message: "Choose the reviewer" }).min(1, "Choose the reviewer"),
    mode: z.enum(["EXPIRY", "CADENCE"], { message: "Choose how the due date is found" }),
    cadenceMonths: z
      .number({ message: "The cadence must be a number of months" })
      .int("The cadence must be a whole number of months")
      .min(1, "The cadence must be at least 1 month")
      .max(MAX_EVIDENCE_VALIDITY_MONTHS, `The cadence can be at most ${MAX_EVIDENCE_VALIDITY_MONTHS} months`)
      .nullable()
      .optional(),
    firstDueDate,
    allowAttestationOnly: z.boolean({ message: "allowAttestationOnly must be true or false" }),
    reason: optionalReason,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.mode === "CADENCE" && (data.cadenceMonths === null || data.cadenceMonths === undefined)) {
      ctx.addIssue({ code: "custom", path: ["cadenceMonths"], message: "A cadence needs its number of months" });
    }
    if (data.mode === "EXPIRY" && data.cadenceMonths !== null && data.cadenceMonths !== undefined) {
      ctx.addIssue({ code: "custom", path: ["cadenceMonths"], message: "A setup that follows the Evidence's expiry has no cadence" });
    }
  });

/** `POST .../renewal/disable`. */
export const disableRenewalSchema = z.object({ reason }).strict();

/** `POST .../renewal/reassign`. */
export const reassignRenewalSchema = z
  .object({ reviewerId: z.string({ message: "Choose the reviewer" }).min(1, "Choose the reviewer"), reason })
  .strict();
