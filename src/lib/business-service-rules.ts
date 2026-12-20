import { z } from "zod";

/**
 * The Business Service (#650, slice 1 of #558; working name): what a request may say, and the words for it. Client-safe: imports only
 * zod. The server rules (who reads and edits, what must exist) are in `src/lib/business-services.ts`.
 *
 * Targets are whole numbers: recovery times in hours, recovery points in minutes (the picked design's units). Recovery dependencies are
 * not Control Inheritance (ADR 0008).
 */

export const TIERS = ["CRITICAL", "IMPORTANT"] as const;
export type TierValue = (typeof TIERS)[number];
export const TIER_LABELS: Record<TierValue, string> = { CRITICAL: "Critical", IMPORTANT: "Important" };

/** The existing impact scale (ADR 0003). */
export const IMPACT_LEVELS = ["LOW", "MODERATE", "HIGH", "CRITICAL"] as const;
export type ImpactLevelValue = (typeof IMPACT_LEVELS)[number];
export const IMPACT_LABELS: Record<ImpactLevelValue, string> = { LOW: "Low", MODERATE: "Moderate", HIGH: "High", CRITICAL: "Critical" };

export const RECOVERY_ROLES = ["PRIMARY", "STANDBY", "DATA_SOURCE", "UPSTREAM_FEED", "SUPPORTING", "EXTERNAL_PROVIDER"] as const;
export type RecoveryRoleValue = (typeof RECOVERY_ROLES)[number];
export const ROLE_LABELS: Record<RecoveryRoleValue, string> = {
  PRIMARY: "Primary",
  STANDBY: "Standby",
  DATA_SOURCE: "Data source",
  UPSTREAM_FEED: "Upstream feed",
  SUPPORTING: "Supporting",
  EXTERNAL_PROVIDER: "External provider",
};
/** A Vendor is never the primary: the primary is a System. */
export const VENDOR_ROLES = RECOVERY_ROLES.filter((role) => role !== "PRIMARY") as Exclude<RecoveryRoleValue, "PRIMARY">[];

export const MAX_HOURS = 87_600; // ten years
export const MAX_MINUTES = 5_256_000; // ten years

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} is at most ${max} characters`);

const hours = (label: string) =>
  z
    .number({ error: `${label} must be a number of hours` })
    .int(`${label} must be a whole number of hours`)
    .min(0, `${label} can't be negative`)
    .max(MAX_HOURS, `${label} is at most ${MAX_HOURS} hours`);
const minutes = (label: string) =>
  z
    .number({ error: `${label} must be a number of minutes` })
    .int(`${label} must be a whole number of minutes`)
    .min(0, `${label} can't be negative`)
    .max(MAX_MINUTES, `${label} is at most ${MAX_MINUTES} minutes`);

const targets = {
  recoveryTimeHours: hours("The recovery time"),
  recoveryPointMinutes: minutes("The recovery point"),
};

export const systemDependencySchema = z
  .object({
    systemId: z.string({ error: "A dependency needs a System" }).trim().min(1, "A dependency needs a System"),
    role: z.enum(RECOVERY_ROLES, { error: "The recovery role must be one of the listed roles" }),
    ...targets,
  })
  .strict();

export const vendorDependencySchema = z
  .object({
    vendorId: z.string({ error: "A dependency needs a Vendor" }).trim().min(1, "A dependency needs a Vendor"),
    role: z.enum(VENDOR_ROLES, { error: "A Vendor's recovery role is one of the listed roles other than Primary" }),
    ...targets,
  })
  .strict();

export type SystemDependencyInput = z.infer<typeof systemDependencySchema>;
export type VendorDependencyInput = z.infer<typeof vendorDependencySchema>;

export const impactSchema = z
  .object({
    financial: z.enum(IMPACT_LEVELS, { error: "The financial impact must be Low, Moderate, High or Critical" }),
    legal: z.enum(IMPACT_LEVELS, { error: "The legal impact must be Low, Moderate, High or Critical" }),
    safety: z.enum(IMPACT_LEVELS, { error: "The safety impact must be Low, Moderate, High or Critical" }),
    reputation: z.enum(IMPACT_LEVELS, { error: "The reputation impact must be Low, Moderate, High or Critical" }),
    note: text("The impact note", 2000),
  })
  .strict();
export type ImpactInput = z.infer<typeof impactSchema>;

/**
 * The rules for a list of dependencies sent on its own, which hold whatever else is stored: a System or Vendor appears once, a Vendor
 * is never Primary (the schema already says so) and at most one System is Primary. Returns the first problem, or null.
 */
export function dependencyListProblem(systems: { systemId: string; role: string }[] | undefined, vendors: { vendorId: string }[] | undefined): string | null {
  if (systems) {
    if (new Set(systems.map((entry) => entry.systemId)).size !== systems.length) return "A System appears once among the dependencies";
    if (systems.filter((entry) => entry.role === "PRIMARY").length > 1) return "Exactly one System is the primary";
  }
  if (vendors && new Set(vendors.map((entry) => entry.vendorId)).size !== vendors.length) return "A Vendor appears once among the dependencies";
  return null;
}

/** The rule for the complete set of dependencies a service ends up with: with any, at least one System and exactly one primary System. */
export function completeDependenciesProblem(systemRoles: string[], vendorCount: number): string | null {
  if (systemRoles.length + vendorCount === 0) return null;
  if (systemRoles.length === 0) return "A service with dependencies needs at least one System, and one of them is the primary";
  return systemRoles.filter((role) => role === "PRIMARY").length === 1 ? null : "Exactly one System is the primary";
}

const fields = {
  name: text("Name", 200),
  summary: text("Summary", 2000),
  ownerId: z.string({ error: "An owner is required" }).trim().min(1, "An owner is required"),
  ...targets,
  tier: z.enum(TIERS, { error: "The tier must be Critical or Important" }),
  maxOutageHours: hours("The longest tolerable outage"),
  impact: impactSchema,
  systems: z.array(systemDependencySchema, { error: "Systems must be a list" }).max(100, "At most 100 System dependencies"),
  vendors: z.array(vendorDependencySchema, { error: "Vendors must be a list" }).max(100, "At most 100 Vendor dependencies"),
};

/** Creating: everything but the dependencies is required; with any dependency, at least one System and exactly one primary. */
export const serviceCreateSchema = z
  .object({ ...fields, systems: fields.systems.default([]), vendors: fields.vendors.default([]) })
  .strict()
  .superRefine((value, context) => {
    const problem = dependencyListProblem(value.systems, value.vendors) ?? completeDependenciesProblem(value.systems.map((entry) => entry.role), value.vendors.length);
    if (problem) context.addIssue({ code: "custom", message: problem, path: ["systems"] });
  });

/**
 * Changing: any of the fields; a dependency list sent replaces the stored list (dependencies on Systems the editor can't see are kept).
 * Whether the whole set still has a primary System is checked against what is stored (`src/lib/business-services.ts`).
 */
export const serviceUpdateSchema = z
  .object({
    name: fields.name.optional(),
    summary: fields.summary.optional(),
    ownerId: fields.ownerId.optional(),
    recoveryTimeHours: fields.recoveryTimeHours.optional(),
    recoveryPointMinutes: fields.recoveryPointMinutes.optional(),
    tier: fields.tier.optional(),
    maxOutageHours: fields.maxOutageHours.optional(),
    impact: fields.impact.optional(),
    systems: fields.systems.optional(),
    vendors: fields.vendors.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), { message: "Nothing to change" })
  .superRefine((value, context) => {
    const problem = dependencyListProblem(value.systems, value.vendors);
    if (problem) context.addIssue({ code: "custom", message: problem, path: ["systems"] });
  });

export type ServiceCreateInput = z.infer<typeof serviceCreateSchema>;
export type ServiceUpdateInput = z.infer<typeof serviceUpdateSchema>;

export const NO_PRIMARY_TEXT = "No primary System: an editor picks one of the System dependencies as the primary.";
