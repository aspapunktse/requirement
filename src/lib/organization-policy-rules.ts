import { z } from "zod";
import type { PolicyAudience, UserRole } from "@prisma/client";
import { URL_MAX, isHttpUrl } from "@/lib/vendor-detail-labels";

/**
 * Organization Policies (#610, slice 1 of #552): the rules that need no database, so the routes, the pages and the tests share one
 * definition. A policy is a governing document the Organization keeps, owned by one User and implemented through Organizational
 * Controls; this slice records it and its draft version only (approval, acknowledgement and review come in later slices).
 */

export const POLICY_TITLE_MAX = 200;
export const POLICY_SUMMARY_MAX = 2000;
export const DEFAULT_CADENCE_MONTHS = 12;
/** Ten years: a guard against a typo, not a policy choice. */
export const MAX_CADENCE_MONTHS = 120;

/** Every role, in the order the form lists them; the enum is the source of the values. */
export const POLICY_ROLES: UserRole[] = [
  "ADMIN",
  "COMPLIANCE_MANAGER",
  "RISK_OWNER",
  "RISK_FACILITATOR",
  "SYSTEM_OWNER",
  "REVIEWER",
  "BUSINESS_RISK_OWNER",
  "INTERNAL_AUDITOR",
  "VIEWER",
];

export const POLICY_ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: "Admin",
  COMPLIANCE_MANAGER: "Compliance Manager",
  RISK_OWNER: "Risk Owner",
  RISK_FACILITATOR: "Risk Facilitator",
  SYSTEM_OWNER: "System Owner",
  REVIEWER: "Reviewer",
  BUSINESS_RISK_OWNER: "Business Risk Owner",
  INTERNAL_AUDITOR: "Internal Auditor",
  VIEWER: "Viewer",
};

/** Who creates and edits a policy: Admins and Compliance Managers (product-owner decision on #552). */
export function canManagePolicies(user: { role: UserRole }): boolean {
  return user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER";
}

/** Who creates and edits a policy's draft: its owner, Compliance Managers and Admins. */
export function canEditPolicyDraft(user: { id: string; role: UserRole }, policy: { ownerId: string }): boolean {
  return canManagePolicies(user) || policy.ownerId === user.id;
}

/**
 * Who may read a policy at all. Before a version is approved only the owner, Compliance Managers and Admins can; once one is
 * (slice 2) the policy's readers can too: every User for "all", or those whose role is chosen.
 */
export function canReadPolicy(
  user: { id: string; role: UserRole },
  policy: { ownerId: string; audience: PolicyAudience; audienceRoles: UserRole[]; hasApprovedVersion: boolean },
): boolean {
  if (canEditPolicyDraft(user, policy)) return true;
  if (!policy.hasApprovedVersion) return false;
  return policy.audience === "ALL_USERS" || policy.audienceRoles.includes(user.role);
}

const cuid = (label: string) => z.string({ message: `${label} is required` }).trim().min(1, `${label} is required`);

const title = z
  .string({ message: "A title is required" })
  .trim()
  .min(1, "A title is required")
  .max(POLICY_TITLE_MAX, `The title can be at most ${POLICY_TITLE_MAX} characters`);

const cadenceMonths = z
  .number({ message: "The review cadence must be a whole number of months" })
  .int("The review cadence must be a whole number of months")
  .min(1, "The review cadence must be at least 1 month")
  .max(MAX_CADENCE_MONTHS, `The review cadence can be at most ${MAX_CADENCE_MONTHS} months`);

const controlIds = z
  .array(cuid("A Control id"), { message: "Link at least one Organizational Control" })
  .min(1, "Link at least one Organizational Control")
  .transform((ids) => [...new Set(ids)]);

const readers = z.discriminatedUnion(
  "audience",
  [
    z.object({ audience: z.literal("ALL_USERS") }),
    z.object({
      audience: z.literal("ROLES"),
      roles: z
        .array(z.enum(POLICY_ROLES as [UserRole, ...UserRole[]], { message: "Pick roles from the list" }), { message: "Pick at least one role" })
        .min(1, "Pick at least one role")
        .transform((roles) => POLICY_ROLES.filter((role) => roles.includes(role))),
    }),
  ],
  { message: "Readers must be all Users or chosen roles" },
);

/** `POST /api/organization/policies`. */
export const policyCreateSchema = z.object({
  title,
  ownerId: cuid("An owner"),
  controlIds,
  readers,
  cadenceMonths: cadenceMonths.default(DEFAULT_CADENCE_MONTHS),
});

/** `PATCH /api/organization/policies/[id]`: a field left out is left unchanged. */
export const policyEditSchema = z
  .object({ title: title.optional(), ownerId: cuid("An owner").optional(), controlIds: controlIds.optional(), readers: readers.optional(), cadenceMonths: cadenceMonths.optional() })
  .refine((data) => Object.values(data).some((value) => value !== undefined), { message: "Provide at least one detail to change" });

const documentUrl = z
  .string({ message: "A link to this version of the document is required" })
  .trim()
  .min(1, "A link to this version of the document is required")
  .max(URL_MAX, `The link can be at most ${URL_MAX} characters`)
  .refine(isHttpUrl, "The link must be a web address starting with http:// or https://");

const summary = z
  .string({ message: "The summary must be text" })
  .trim()
  .max(POLICY_SUMMARY_MAX, `The summary can be at most ${POLICY_SUMMARY_MAX} characters`)
  .transform((value) => (value === "" ? null : value))
  .nullable();

/** `POST /api/organization/policies/[id]/draft`: the version-specific link is required, the summary of what changed is optional. */
export const draftCreateSchema = z.object({ documentUrl, summary: summary.optional() });

/** `PATCH /api/organization/policies/[id]/draft`: a field left out is left unchanged. */
export const draftEditSchema = z
  .object({ documentUrl: documentUrl.optional(), summary: summary.optional() })
  .refine((data) => data.documentUrl !== undefined || data.summary !== undefined, { message: "Provide at least one detail to change" });

export type PolicyCreateInput = z.infer<typeof policyCreateSchema>;
export type PolicyEditInput = z.infer<typeof policyEditSchema>;
export type DraftCreateInput = z.infer<typeof draftCreateSchema>;
export type DraftEditInput = z.infer<typeof draftEditSchema>;

/** "All active Users" or the chosen roles by name, as the list and the page show them. */
export function audienceLabel(audience: PolicyAudience, roles: UserRole[]): string {
  return audience === "ALL_USERS" ? "All active Users" : POLICY_ROLES.filter((role) => roles.includes(role)).map((role) => POLICY_ROLE_LABEL[role]).join(", ");
}
