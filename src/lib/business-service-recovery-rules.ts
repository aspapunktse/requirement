import { z } from "zod";
import { MAX_HOURS, MAX_MINUTES } from "@/lib/business-service-rules";

/**
 * The recovery plan and the Recovery Exercise of a Business Service (#651, slice 2 of #558): what a request may say, and the words for
 * it. Client-safe: imports only zod and the slice 1 limits. The server rules (who may do what, the sign-off, the follow-up Risk) are in
 * `src/lib/business-service-recovery.ts`.
 */

const text = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} is at most ${max} characters`);

/** A recovery plan link: an http or https URL, nothing else (no javascript:, data: or file: links). */
export const planLinkSchema = z
  .string({ error: "The plan link is required" })
  .trim()
  .min(1, "The plan link is required")
  .max(2000, "The plan link is at most 2000 characters")
  .refine((value) => {
    try {
      const url = new URL(value);
      return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "" && !/\s/.test(value);
    } catch {
      return false;
    }
  }, "The plan link must be an http or https URL");

export const planCreateSchema = z.object({ link: planLinkSchema, summary: text("The plan summary", 2000) }).strict();
export const planUpdateSchema = z
  .object({ link: planLinkSchema.optional(), summary: text("The plan summary", 2000).optional() })
  .strict()
  .refine((value) => value.link !== undefined || value.summary !== undefined, { message: "Nothing to change" });
export type PlanCreateInput = z.infer<typeof planCreateSchema>;
export type PlanUpdateInput = z.infer<typeof planUpdateSchema>;

export const EXERCISE_RESULTS = ["PASSED", "PARTLY_PASSED", "FAILED"] as const;
export type ExerciseResultValue = (typeof EXERCISE_RESULTS)[number];
export const EXERCISE_RESULT_LABELS: Record<ExerciseResultValue, string> = { PASSED: "Passed", PARTLY_PASSED: "Partly passed", FAILED: "Failed" };

export const EXERCISE_STATUSES = ["SUBMITTED", "SIGNED_OFF", "RETURNED"] as const;
export type ExerciseStatusValue = (typeof EXERCISE_STATUSES)[number];
export const EXERCISE_STATUS_LABELS: Record<ExerciseStatusValue, string> = { SUBMITTED: "Awaiting sign-off", SIGNED_OFF: "Signed off", RETURNED: "Returned" };

const achievedHours = z
  .number({ error: "The achieved recovery time must be a number of hours" })
  .int("The achieved recovery time must be a whole number of hours")
  .min(0, "The achieved recovery time can't be negative")
  .max(MAX_HOURS, `The achieved recovery time is at most ${MAX_HOURS} hours`);
const achievedMinutes = z
  .number({ error: "The achieved recovery point must be a number of minutes" })
  .int("The achieved recovery point must be a whole number of minutes")
  .min(0, "The achieved recovery point can't be negative")
  .max(MAX_MINUTES, `The achieved recovery point is at most ${MAX_MINUTES} minutes`);

/** What one dependency achieved: a System or a Vendor (exactly one of the two ids), in whole hours and whole minutes. */
export const exerciseDependencySchema = z
  .object({
    systemId: z.string().trim().min(1).optional(),
    vendorId: z.string().trim().min(1).optional(),
    achievedRecoveryTimeHours: achievedHours,
    achievedRecoveryPointMinutes: achievedMinutes,
  })
  .strict()
  .refine((value) => (value.systemId === undefined) !== (value.vendorId === undefined), { message: "A result is for one System or one Vendor" });

const calendarDate = z
  .string({ error: "The exercise date is required" })
  .regex(/^\d{4}-\d{2}-\d{2}$/, "The exercise date must be a date (YYYY-MM-DD)")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "The exercise date must be a real date");

/** Today as a UTC calendar date: an exercise is dated today at the latest. */
export const todayUtc = (now = new Date()) => now.toISOString().slice(0, 10);

const exerciseFields = {
  date: calendarDate,
  scenario: text("The scenario", 2000),
  result: z.enum(EXERCISE_RESULTS, { error: "The result must be Passed, Partly passed or Failed" }),
  findings: z.string().trim().max(4000, "The findings are at most 4000 characters").optional(),
  dependencies: z.array(exerciseDependencySchema, { error: "The dependency results must be a list" }).max(200, "At most 200 dependency results"),
};

/** Findings are required unless the result is Passed. Returns the problem, or null. */
export function findingsProblem(result: ExerciseResultValue, findings: string | undefined | null): string | null {
  return result !== "PASSED" && !(findings ?? "").trim() ? "Findings are required unless the exercise passed" : null;
}

function checkExercise(value: { date: string; result: ExerciseResultValue; findings?: string; dependencies: { systemId?: string; vendorId?: string }[] }, context: z.RefinementCtx) {
  if (value.date > todayUtc()) context.addIssue({ code: "custom", message: "The exercise date can't be in the future", path: ["date"] });
  const problem = findingsProblem(value.result, value.findings);
  if (problem) context.addIssue({ code: "custom", message: problem, path: ["findings"] });
  const keys = value.dependencies.map((entry) => (entry.systemId ? `s:${entry.systemId}` : `v:${entry.vendorId}`));
  if (new Set(keys).size !== keys.length) context.addIssue({ code: "custom", message: "A dependency appears once among the results", path: ["dependencies"] });
}

/** Recording an exercise, or editing a returned one (every field is sent again: a resubmission is a whole new account). */
export const exerciseSchema = z.object(exerciseFields).strict().superRefine(checkExercise);
export type ExerciseInput = z.infer<typeof exerciseSchema>;

/** A sign-off or a return. A return needs its reason; a sign-off may carry a note. */
export const exerciseDecisionSchema = z
  .object({
    decision: z.enum(["SIGN_OFF", "RETURN"], { error: "The decision must be SIGN_OFF or RETURN" }),
    note: z.string().trim().max(2000, "The note is at most 2000 characters").optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.decision === "RETURN" && !value.note) context.addIssue({ code: "custom", message: "A reason is required to return an exercise", path: ["note"] });
  });
export type ExerciseDecisionInput = z.infer<typeof exerciseDecisionSchema>;

export const NO_PLAN_TEXT = "No approved recovery plan yet.";
