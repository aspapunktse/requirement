import { z } from "zod";

/**
 * The AI Use Case (#654, slice 1 of #559; working name): what a request may say, and the words for it. Client-safe: imports only zod.
 * The server rules (who reads and edits, what must exist) are in `src/lib/ai-use-cases.ts`.
 */

export const RISK_TIERS = ["MINIMAL", "LIMITED", "HIGH", "PROHIBITED"] as const;
export type RiskTierValue = (typeof RISK_TIERS)[number];
export const RISK_TIER_LABELS: Record<RiskTierValue, string> = { MINIMAL: "Minimal", LIMITED: "Limited", HIGH: "High", PROHIBITED: "Prohibited" };

/** Slice 1 only ever sets PENDING_REVIEW; the decisions that set the others are slice 2 (#655). */
export const REVIEW_STATUSES = ["PENDING_REVIEW", "APPROVED", "REJECTED"] as const;
export type ReviewStatusValue = (typeof REVIEW_STATUSES)[number];
export const REVIEW_STATUS_LABELS: Record<ReviewStatusValue, string> = { PENDING_REVIEW: "Pending review", APPROVED: "Approved", REJECTED: "Rejected" };

export const MAX_DATA_CATEGORIES = 30;
export const MAX_INFORMATION_TYPES = 100;

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} is at most ${max} characters`);

const id = (label: string) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`);

/** Data categories: short labels, trimmed, each at most 100 characters, none repeated (compared ignoring case). */
const dataCategories = z
  .array(text("A data category", 100), { error: "Data categories must be a list" })
  .max(MAX_DATA_CATEGORIES, `At most ${MAX_DATA_CATEGORIES} data categories`)
  .refine((list) => new Set(list.map((entry) => entry.toLowerCase())).size === list.length, { message: "A data category appears once" });

const informationTypeIds = z
  .array(id("An Information Type"), { error: "Information Types must be a list" })
  .max(MAX_INFORMATION_TYPES, `At most ${MAX_INFORMATION_TYPES} Information Types`)
  .refine((list) => new Set(list).size === list.length, { message: "An Information Type appears once" });

const fields = {
  name: text("Name", 200),
  ownerId: id("An owner"),
  intendedUse: text("The intended use", 2000),
  modelReference: text("The model reference", 300),
  dataCategories,
  informationTypeIds,
  humanOversight: text("The human oversight", 2000),
  riskTier: z.enum(RISK_TIERS, { error: "The risk tier must be Minimal, Limited, High or Prohibited" }),
};

/** Creating: everything is required except the two lists, which may be empty. The System is chosen once and never changes. */
export const useCaseCreateSchema = z
  .object({
    systemId: id("A System"),
    ...fields,
    dataCategories: fields.dataCategories.default([]),
    informationTypeIds: fields.informationTypeIds.default([]),
  })
  .strict();

/** Changing: any of the fields except the System; a list sent replaces the stored list. */
export const useCaseUpdateSchema = z
  .object({
    name: fields.name.optional(),
    ownerId: fields.ownerId.optional(),
    intendedUse: fields.intendedUse.optional(),
    modelReference: fields.modelReference.optional(),
    dataCategories: fields.dataCategories.optional(),
    informationTypeIds: fields.informationTypeIds.optional(),
    humanOversight: fields.humanOversight.optional(),
    riskTier: fields.riskTier.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), { message: "Nothing to change" });

export type UseCaseCreateInput = z.infer<typeof useCaseCreateSchema>;
export type UseCaseUpdateInput = z.infer<typeof useCaseUpdateSchema>;

export const NO_AI_GROUP_TEXT = "No AI Review Group is chosen, so no one can decide on AI use cases yet. An Admin chooses one in Settings.";
