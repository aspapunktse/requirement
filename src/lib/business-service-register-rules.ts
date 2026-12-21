import type { ChipTone } from "@/lib/status-tones";
import type { ExerciseResultValue, ExerciseStatusValue } from "@/lib/business-service-recovery-rules";

/**
 * How well a Business Service has been tested, for the register and My tasks (#652, slice 3 of #558; design proposal A). Client-safe:
 * pure functions over what the server already reads. Nothing here is stored: the state is derived on every read.
 *
 * The cadence, "an exercise every 12 months from the last signed-off result", is the prototype's; the model holds no cadence of its
 * own, so it is one named constant here until the product owner chooses another (flagged on #652).
 */
export const EXERCISE_CADENCE_MONTHS = 12;

export type TestState = "NEVER" | "AWAITING" | "RETURNED" | "FAILED" | "PARTLY" | "OVERDUE" | "TESTED";

export const TEST_STATE_LABELS: Record<TestState, string> = {
  NEVER: "Never tested",
  AWAITING: "Awaiting sign-off",
  RETURNED: "Returned to the owner",
  FAILED: "Last test failed",
  PARTLY: "Last test partly passed",
  OVERDUE: "Test overdue",
  TESTED: "Tested",
};
export const TEST_STATE_TONES: Record<TestState, ChipTone> = {
  NEVER: "danger",
  AWAITING: "warn",
  RETURNED: "warn",
  FAILED: "danger",
  PARTLY: "warn",
  OVERDUE: "danger",
  TESTED: "success",
};

/** The four stat cards of the register: each one is a filter over the test states. */
export type RegisterFilter = "never" | "stale" | "wait" | "ok";
export const REGISTER_FILTERS: { key: RegisterFilter; title: string; note: string; tone?: "warn" | "ok" | "bad"; states: TestState[] }[] = [
  { key: "never", title: "Never tested", note: "No exercise has been recorded", tone: "bad", states: ["NEVER"] },
  { key: "stale", title: "Overdue or failed", note: `Last signed-off test older than ${EXERCISE_CADENCE_MONTHS} months, or the last one failed or only partly passed`, tone: "bad", states: ["OVERDUE", "FAILED", "PARTLY"] },
  { key: "wait", title: "Awaiting sign-off", note: "Submitted for a Risk Owner's sign-off, or returned to the owner", tone: "warn", states: ["AWAITING", "RETURNED"] },
  { key: "ok", title: "Tested", note: "Passed, signed off and within the cadence", tone: "ok", states: ["TESTED"] },
];

type ExerciseFact = { date: string; createdAt: string; status: ExerciseStatusValue; result: ExerciseResultValue };

/** `iso` (YYYY-MM-DD) plus whole months, in UTC. */
export function addMonths(iso: string, months: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

const newestFirst = (a: ExerciseFact, b: ExerciseFact) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

export type TestingSummary = {
  state: TestState;
  lastExercise: { date: string; result: ExerciseResultValue; status: ExerciseStatusValue } | null;
  lastSignedOff: { date: string; result: ExerciseResultValue } | null;
  /** The last signed-off result plus the cadence; null before the first signed-off result. */
  nextDue: string | null;
};

/**
 * The testing state of one service from its exercises (`today` is a UTC calendar date). The newest exercise decides: submitted is
 * awaiting sign-off, returned is with the owner, and a signed-off one is failed, partly passed, overdue or tested.
 */
export function summarizeTesting(exercises: ExerciseFact[], today: string): TestingSummary {
  const sorted = [...exercises].sort(newestFirst);
  const last = sorted[0];
  const signed = sorted.find((exercise) => exercise.status === "SIGNED_OFF");
  const nextDue = signed ? addMonths(signed.date, EXERCISE_CADENCE_MONTHS) : null;
  const summary = {
    lastExercise: last ? { date: last.date, result: last.result, status: last.status } : null,
    lastSignedOff: signed ? { date: signed.date, result: signed.result } : null,
    nextDue,
  };
  if (!last) return { state: "NEVER", ...summary };
  if (last.status === "SUBMITTED") return { state: "AWAITING", ...summary };
  if (last.status === "RETURNED") return { state: "RETURNED", ...summary };
  if (last.result === "FAILED") return { state: "FAILED", ...summary };
  if (last.result === "PARTLY_PASSED") return { state: "PARTLY", ...summary };
  return { state: nextDue !== null && today > nextDue ? "OVERDUE" : "TESTED", ...summary };
}

/** "8 h", "3 days" (from two days up, whole days only) and "none" for zero. */
export function hoursText(hours: number): string {
  if (hours === 0) return "none";
  return hours >= 48 && hours % 24 === 0 ? `${hours / 24} days` : `${hours} h`;
}

/** "no loss", "45 min", "2 h", "1 h 30 min". */
export function minutesText(minutes: number): string {
  if (minutes === 0) return "no loss";
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Where a dependency's own targets are looser than the service's: its recovery time or point is longer than the service allows. */
export function dependencyGaps(service: { recoveryTimeHours: number; recoveryPointMinutes: number }, dependency: { recoveryTimeHours: number; recoveryPointMinutes: number }) {
  return { time: dependency.recoveryTimeHours > service.recoveryTimeHours, point: dependency.recoveryPointMinutes > service.recoveryPointMinutes };
}
