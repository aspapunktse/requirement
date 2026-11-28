import { z } from "zod";
import { AUDIT_FREQUENCIES } from "@/lib/recurring-audit-rules";
import { ONBOARDING_STATUSES } from "@/lib/internal-audit-system-filter";
import type { AuditFrequency, OnboardingStatus } from "@prisma/client";

/**
 * The body of POST / PATCH /api/recurring-internal-audits (#475). Every field is optional at the schema level: what a
 * template still lacks is named by `validateRecurringTemplate` (create also needs a frequency). A field of the wrong type is a
 * 400 "Invalid Recurring Internal Audit". `status` and `frequency` are checked against their enums here, never trusted.
 */
export const recurringTemplateBodySchema = z.object({
  title: z.string().optional(),
  scopeDescription: z.string().optional(),
  frequency: z.enum(AUDIT_FREQUENCIES as [AuditFrequency, ...AuditFrequency[]]).optional(),
  dueAfterDays: z.number().int().optional(),
  includeOrganization: z.boolean().optional(),
  active: z.boolean().optional(),
  filter: z
    .object({
      frameworkId: z.string().min(1).optional(),
      deploymentFacetId: z.string().min(1).optional(),
      businessUnitId: z.string().min(1).optional(),
      status: z.enum(ONBOARDING_STATUSES as [OnboardingStatus, ...OnboardingStatus[]]).optional(),
    })
    .optional(),
  controls: z
    .array(
      z.object({
        controlId: z.string().min(1),
        questions: z.array(z.object({ text: z.string(), guidance: z.string().nullish() })).optional(),
      }),
    )
    .optional(),
});
