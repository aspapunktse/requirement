import { z } from "zod";

/** Calendar-date validation, free of server code so client components can share it (#634). */

/** A calendar date as `YYYY-MM-DD` that exists (not 2026-02-30). */
export const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-31")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Not a calendar date");

/** The UTC-midnight Date of a `YYYY-MM-DD` string (the column is a calendar date, so the time is never read). */
export const toCalendarDate = (value: string) => new Date(`${value}T00:00:00.000Z`);
