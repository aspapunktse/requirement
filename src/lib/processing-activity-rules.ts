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
