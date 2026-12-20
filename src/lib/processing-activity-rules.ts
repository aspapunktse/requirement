import { z } from "zod";

/**
 * The Processing Activity (#646, slice 1 of #557): what a request may say, and the words for it. Client-safe: imports only zod.
 * The server rules (who reads and edits, what must exist) are in `src/lib/processing-activities.ts`.
 */

export const TRANSFER_SAFEGUARDS = [
  "ADEQUACY_DECISION",
  "STANDARD_CONTRACTUAL_CLAUSES",
  "BINDING_CORPORATE_RULES",
  "DEROGATION",
  "NONE_IN_PLACE",
] as const;
export type TransferSafeguardValue = (typeof TRANSFER_SAFEGUARDS)[number];

export const SAFEGUARD_LABELS: Record<TransferSafeguardValue, string> = {
  ADEQUACY_DECISION: "Adequacy decision",
  STANDARD_CONTRACTUAL_CLAUSES: "Standard contractual clauses",
  BINDING_CORPORATE_RULES: "Binding corporate rules",
  DEROGATION: "Derogation for a specific situation",
  NONE_IN_PLACE: "No safeguard in place yet",
};

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} is at most ${max} characters`);

const ids = (label: string, max = 200) =>
  z
    .array(z.string().trim().min(1), { error: `${label} must be a list of ids` })
    .max(max, `At most ${max} ${label}`)
    .transform((list) => [...new Set(list)]);

export const transferSchema = z
  .object({
    country: text("Country", 100),
    safeguard: z.enum(TRANSFER_SAFEGUARDS, { error: "Safeguard must be one of the listed safeguards" }),
    vendorId: z.string().trim().min(1).nullish(),
    note: z
      .string()
      .trim()
      .max(500, "A transfer note is at most 500 characters")
      .nullish()
      .transform((value) => (value ? value : null)),
  })
  .strict();

const fields = {
  name: text("Name", 200),
  purpose: text("Purpose", 2000),
  ownerId: z.string({ error: "An owner is required" }).trim().min(1, "An owner is required"),
  categoriesOfPeople: text("Categories of people", 1000),
  retention: text("Retention", 1000),
  recipients: z.string().trim().max(1000, "Recipients is at most 1000 characters"),
  systemIds: ids("Systems"),
  informationTypeIds: ids("Information Types"),
  vendorIds: ids("Vendors"),
  transfers: z.array(transferSchema, { error: "Transfers must be a list" }).max(50, "At most 50 transfers"),
};

/** Creating: the text fields and an owner are required; links and transfers default to none. */
export const activityCreateSchema = z
  .object({
    ...fields,
    recipients: fields.recipients.default(""),
    systemIds: fields.systemIds.default([]),
    informationTypeIds: fields.informationTypeIds.default([]),
    vendorIds: fields.vendorIds.default([]),
    transfers: fields.transfers.default([]),
  })
  .strict();

/** Changing: any of the fields; a list sent replaces the whole list (links the editor can't see are kept). At least one is required. */
export const activityUpdateSchema = z
  .object({
    name: fields.name.optional(),
    purpose: fields.purpose.optional(),
    ownerId: fields.ownerId.optional(),
    categoriesOfPeople: fields.categoriesOfPeople.optional(),
    retention: fields.retention.optional(),
    recipients: fields.recipients.optional(),
    systemIds: fields.systemIds.optional(),
    informationTypeIds: fields.informationTypeIds.optional(),
    vendorIds: fields.vendorIds.optional(),
    transfers: fields.transfers.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), { message: "Nothing to change" });

export type ActivityCreateInput = z.infer<typeof activityCreateSchema>;
export type ActivityUpdateInput = z.infer<typeof activityUpdateSchema>;
export type TransferInput = z.infer<typeof transferSchema>;

/** What the Admin-chosen Privacy Review Group means for the UI while none is chosen (slice 2 decides with it). */
export const NO_PRIVACY_GROUP_TEXT =
  "No Privacy Review Group is chosen yet, so no one can decide screening or DPIA for an activity. An Admin chooses one in Settings.";

/**
 * Screening and DPIA decisions (#647, slice 2 of #557). Client-safe.
 *
 * Screening says whether a DPIA (data protection impact assessment) is required. Where it is, a DPIA decision follows. Both are by
 * the Privacy Review Group, with a reason; a DPIA decision also links the assessment document. They are immutable.
 */

export const DECISION_STEPS = ["SCREENING", "DPIA"] as const;
export type DecisionStepValue = (typeof DECISION_STEPS)[number];

export const SCREENING_OUTCOMES = ["DPIA_REQUIRED", "DPIA_NOT_REQUIRED"] as const;
export const DPIA_OUTCOMES = ["APPROVED", "APPROVED_WITH_CONDITIONS", "REJECTED"] as const;
export type DecisionOutcomeValue = (typeof SCREENING_OUTCOMES)[number] | (typeof DPIA_OUTCOMES)[number];

export const OUTCOME_LABELS: Record<DecisionOutcomeValue, string> = {
  DPIA_REQUIRED: "DPIA required",
  DPIA_NOT_REQUIRED: "DPIA not required",
  APPROVED: "Approved",
  APPROVED_WITH_CONDITIONS: "Approved with conditions",
  REJECTED: "Rejected",
};

export const STEP_LABELS: Record<DecisionStepValue, string> = { SCREENING: "Screening", DPIA: "DPIA decision" };

/** Where an activity stands in the current cycle. Always derived from the decisions, never stored. */
export const PROCESSING_STATES = ["NEEDS_SCREENING", "DPIA_IN_PROGRESS", "DPIA_DECIDED", "NO_DPIA_NEEDED"] as const;
export type ProcessingStateValue = (typeof PROCESSING_STATES)[number];

export const STATE_LABELS: Record<ProcessingStateValue, string> = {
  NEEDS_SCREENING: "Needs screening",
  DPIA_IN_PROGRESS: "DPIA in progress",
  DPIA_DECIDED: "DPIA decided",
  NO_DPIA_NEEDED: "No DPIA needed",
};

type StepOutcome = { step: DecisionStepValue; outcome: DecisionOutcomeValue };

/** The state from the decisions of the activity's current cycle only (earlier cycles are history). */
export function deriveProcessingState(currentCycleDecisions: StepOutcome[]): ProcessingStateValue {
  const screening = currentCycleDecisions.find((decision) => decision.step === "SCREENING");
  if (!screening) return "NEEDS_SCREENING";
  if (screening.outcome === "DPIA_NOT_REQUIRED") return "NO_DPIA_NEEDED";
  return currentCycleDecisions.some((decision) => decision.step === "DPIA") ? "DPIA_DECIDED" : "DPIA_IN_PROGRESS";
}

/** The step that is open for a decision in this state, or null when the cycle is complete. */
export const nextStepOf = (state: ProcessingStateValue): DecisionStepValue | null =>
  state === "NEEDS_SCREENING" ? "SCREENING" : state === "DPIA_IN_PROGRESS" ? "DPIA" : null;

export const REASON_MAX = 2000;
export const ASSESSMENT_URL_MAX = 2000;

/** Only `http:` and `https:` links: a reference never becomes a `javascript:` link. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const reason = text("A reason", REASON_MAX);
const cycle = z.number({ error: "The cycle you decided on is required" }).int("The cycle must be a whole number").min(1);

/**
 * `POST /api/processing-activities/[id]/decisions`. `cycle` is the cycle the decider was looking at: a decision on an activity that
 * has been re-opened since is refused (409) rather than recorded against a record the decider never saw.
 */
export const decisionSchema = z.discriminatedUnion(
  "step",
  [
    z.object({ step: z.literal("SCREENING"), outcome: z.enum(SCREENING_OUTCOMES, { error: "Screening is DPIA required or DPIA not required" }), reason, cycle }).strict(),
    z
      .object({
        step: z.literal("DPIA"),
        outcome: z.enum(DPIA_OUTCOMES, { error: "A DPIA decision is approved, approved with conditions or rejected" }),
        reason,
        assessmentUrl: text("The assessment link", ASSESSMENT_URL_MAX).refine(isHttpUrl, { message: "The assessment link must be an http or https link" }),
        cycle,
      })
      .strict(),
  ],
  { error: "The step is Screening or DPIA" },
);
export type DecisionInput = z.infer<typeof decisionSchema>;

/** The chip tone of a state: waiting on the group is a warning; a rejected-free finished cycle is success. */
export const STATE_TONES: Record<ProcessingStateValue, "warn" | "accent" | "success" | "neutral"> = {
  NEEDS_SCREENING: "warn",
  DPIA_IN_PROGRESS: "accent",
  DPIA_DECIDED: "success",
  NO_DPIA_NEEDED: "neutral",
};
