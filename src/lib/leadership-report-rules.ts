import { z } from "zod";
import type { LeadershipMeasureKey, UserRole } from "@prisma/client";
import { calendarDate } from "@/lib/calendar-date";

/**
 * Leadership Reports (#642, slice 1 of #556): the shapes, labels, definitions and permission rules shared by the routes, the pages and
 * My tasks. Prisma-free, so a client component may import it.
 *
 * - A report is for one scope (a Business Unit or a Compliance Boundary) and one month, with a reporting date inside that month that is
 *   not in the future. Every measure is computed as of the end of the reporting date (UTC).
 * - Who writes: an Admin, the Business Risk Owner who owns the Business Unit (directly, or through a Business Area that holds it), or the
 *   Boundary Owner of the Boundary. Nobody else, not even a Compliance Manager. Reading a draft is the same people (sharing is #643).
 * - A draft shows live values; a frozen report shows only what was stored when it was frozen.
 */

export const MEASURE_ORDER: LeadershipMeasureKey[] = [
  "COMPLIANCE_PERCENTAGE",
  "OVERDUE_RISKS",
  "OPEN_CORRECTIVE_ACTIONS",
  "CURRENT_WAIVER_APPROVALS",
  "EXPIRED_WAIVER_APPROVALS",
];

export const MEASURE_LABEL: Record<LeadershipMeasureKey, string> = {
  COMPLIANCE_PERCENTAGE: "Compliance Percentage",
  OVERDUE_RISKS: "Overdue Risks",
  OPEN_CORRECTIVE_ACTIONS: "Open Corrective Actions",
  CURRENT_WAIVER_APPROVALS: "Current Waiver Approvals",
  EXPIRED_WAIVER_APPROVALS: "Expired Waiver Approvals",
};

/**
 * What each measure counts, in words, as the report shows it. "As of the reporting date" means the end of that UTC day. Changing a
 * definition changes live drafts only: a frozen report keeps the text it was frozen with.
 */
export const MEASURE_DEFINITION: Record<LeadershipMeasureKey, string> = {
  COMPLIANCE_PERCENTAGE:
    "Per Framework: the Requirements Met divided by the applicable Requirements (every derived status except Not Applicable), pooled over the scope's counted Systems (an ATO or Onboarded) as recorded in the daily compliance snapshots. The value is the latest snapshot on or before the reporting date; the trend is the same figure at the reporting date and at the same day of each of the five months before it (the latest snapshot on or before each; a snapshot more than 40 days older than the date asked for is not used, so a gap shows as no figure).",
  OVERDUE_RISKS:
    "Open Risks of the scope's Systems whose deadline is before the reporting date, divided by all open Risks of those Systems. A Risk is open on a date if it existed by then and its status then was Open (read from the status history). An Organization Risk belongs to no System and is not counted. A Risk with no deadline is open but never overdue.",
  OPEN_CORRECTIVE_ACTIONS:
    "Corrective Actions on the scope's Systems that were created by the reporting date and not yet Verified by then, divided by all Corrective Actions created by then. An Organization-level Corrective Action belongs to no System and is not counted.",
  CURRENT_WAIVER_APPROVALS:
    "Waiver Approvals on the scope's Systems that were approved by the reporting date, still standing on it (not ended, revoked or superseded by then) and valid through it (their last valid day is on or after the reporting date), divided by every approval standing on it.",
  EXPIRED_WAIVER_APPROVALS:
    "Waiver Approvals on the scope's Systems that were approved by the reporting date, still standing on it (not ended, revoked or superseded by then) and whose last valid day was before the reporting date, divided by every approval standing on it.",
};

/** One figure of a measure: what is counted, the numerator and the denominator, and the value (null when the denominator is 0). */
export type MeasureLine = {
  label: string;
  numerator: number;
  denominator: number;
  /** The percentage to one decimal, or null when the denominator is 0. */
  value: number | null;
  /** The compliance trend only: the same figure at earlier dates, oldest first. */
  trend?: TrendPoint[];
  /**
   * What each System added to the numerator and the denominator (#644). Stored in a frozen report so a Business Area total can count a
   * System once even when it declares several of the area's Business Units. Never shown to a reader and never sent by a route: strip it
   * with `withoutContributions`. A report frozen before #644 has none.
   */
  contributions?: SystemContribution[];
  /** The compliance lines only: the Framework's id, so a Business Area total pools by it and not by the name (two versions share a name; a rename changes it). A report frozen before it has none. */
  frameworkId?: string;
};

export type SystemContribution = { systemId: string; numerator: number; denominator: number };

/** The measure without the per-System contributions behind it: the shape every route and page returns. */
export function withoutContributions<T extends ComputedMeasure>(measure: T): T {
  const copy = { ...measure };
  delete copy.systemIds;
  return {
    ...copy,
    lines: measure.lines.map((line) => {
      const lineCopy = { ...line };
      delete lineCopy.contributions;
      return lineCopy;
    }),
  };
}

export type TrendPoint = {
  /** The date this point was asked for (`YYYY-MM-DD`). */
  asked: string;
  /** The snapshot day it was read from, or null when there is none on or before it. */
  day: string | null;
  numerator: number | null;
  denominator: number | null;
  value: number | null;
};

/** A measure as computed: live in a draft, and the shape stored in `LeadershipReportMeasure.frozen` (plus the commentary) once frozen. */
export type ComputedMeasure = {
  key: LeadershipMeasureKey;
  label: string;
  definition: string;
  /** The reporting date it was computed as of (`YYYY-MM-DD`). */
  asOf: string;
  lines: MeasureLine[];
  /**
   * The Systems in the report's scope when it was approved (#644). Stored in the frozen report only, with the contributions: the report
   * covers each of them, so for a System in two units the later report supersedes the earlier one even where it contributes nothing
   * (its last Risk closed). Stripped from every read with `withoutContributions`.
   */
  systemIds?: string[];
};

export type FrozenMeasure = ComputedMeasure & { commentary: string | null };

/** A trend point reads the latest snapshot on or before its date, but not one older than this many days. */
export const MAX_SNAPSHOT_AGE_DAYS = 40;

export const MAX_COMMENTARY_LENGTH = 4000;

export const percent = (numerator: number, denominator: number): number | null => (denominator === 0 ? null : Math.round((numerator / denominator) * 1000) / 10);

// --- Dates --------------------------------------------------------------------------------------------------------------------------

/** `YYYY-MM` for the first day of a month, as a UTC midnight Date. */
export function monthStart(month: string): Date {
  return new Date(`${month}-01T00:00:00.000Z`);
}

/** "October 2026" for `2026-10`, in UTC so the server and the browser agree. */
export const monthLabel = (month: string) => monthStart(month).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export const monthKey = (date: Date) => date.toISOString().slice(0, 7);

/** The last day of the month of `month` (a first-of-month Date), as a UTC midnight Date. */
export function monthEnd(month: Date): Date {
  return new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0));
}

/** The default reporting date of a month: its last day, or today when the month is not over yet. */
export function defaultReportingDate(month: Date, now: Date): Date {
  const end = monthEnd(month).getTime();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(Math.min(end, today));
}

/** Why a reporting date is not allowed for a month, or null when it is. */
export function reportingDateProblem(reportingDate: Date, month: Date, now: Date): string | null {
  if (reportingDate.getTime() < month.getTime() || reportingDate.getTime() > monthEnd(month).getTime()) return "The reporting date must be inside the reporting month.";
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (reportingDate.getTime() > today) return "The reporting date can't be in the future.";
  return null;
}

/** The first instant after the reporting date (UTC): "as of the reporting date" means strictly before this. */
export const endOfDay = (day: Date) => new Date(day.getTime() + 86_400_000);

// --- Permission ---------------------------------------------------------------------------------------------------------------------

export type ReportScopeRef = { businessUnitId: string | null; boundaryId: string | null };

/**
 * May the user write this report (create it, change its reporting date, write commentary) or read its draft? An Admin; the Business
 * Risk Owner whose portfolio holds the Business Unit (`ownedBusinessUnitIds` is `getAssignedScope(...).businessUnitIds`, which already
 * resolves Business Areas); the Boundary Owner of the Boundary.
 */
export function canManageLeadershipReport(
  user: { id: string; role: UserRole },
  scope: ReportScopeRef & { boundaryOwnerId?: string | null },
  ownedBusinessUnitIds: string[],
): boolean {
  if (user.role === "ADMIN") return true;
  if (scope.businessUnitId !== null) return user.role === "BUSINESS_RISK_OWNER" && ownedBusinessUnitIds.includes(scope.businessUnitId);
  return scope.boundaryOwnerId != null && scope.boundaryOwnerId === user.id;
}

export const FORBIDDEN_MESSAGE = "Only an Admin, the scope's Business Risk Owner or the Boundary Owner can do that with a Leadership Report.";
export const FROZEN_REFUSAL = "This Leadership Report is approved and frozen and can't be changed.";
export const ALREADY_APPROVED_REFUSAL = "This Leadership Report is already approved.";
export const NOT_APPROVED_REFUSAL = "Only an approved Leadership Report can be shared.";
export const RETIRED_SCOPE_REFUSAL = "This Compliance Boundary is retired. A Leadership Report can't be created for it.";
export const DUPLICATE_REFUSAL = "A Leadership Report for that scope and month already exists.";

// --- Input --------------------------------------------------------------------------------------------------------------------------

const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month like 2026-11");

export const areaMonthSchema = monthString;

export const createLeadershipReportSchema = z
  .object({
    businessUnitId: z.string().min(1).optional(),
    boundaryId: z.string().min(1).optional(),
    month: monthString,
    reportingDate: calendarDate.optional(),
  })
  .refine((body) => (body.businessUnitId === undefined) !== (body.boundaryId === undefined), "Choose either a Business Unit or a Compliance Boundary.");

export const updateLeadershipReportSchema = z.object({ reportingDate: calendarDate });

export const commentarySchema = z.object({
  commentary: z
    .string()
    .max(MAX_COMMENTARY_LENGTH)
    .transform((text) => text.trim())
    .transform((text) => (text === "" ? null : text)),
});

export const measureKeySchema = z.enum(["COMPLIANCE_PERCENTAGE", "OVERDUE_RISKS", "OPEN_CORRECTIVE_ACTIONS", "CURRENT_WAIVER_APPROVALS", "EXPIRED_WAIVER_APPROVALS"]);

export const shareLeadershipReportSchema = z.object({ userIds: z.array(z.string().min(1)).min(1, "Choose at least one User.").max(100) });
