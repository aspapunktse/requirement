import { describe, expect, it } from "vitest";
import {
  AUDIT_FREQUENCIES,
  AUDIT_FREQUENCY_LABEL,
  isAuditFrequency,
  oscalAtFrequency,
  periodLabel,
  periodStartFor,
  runDueDate,
  runTitle,
  validateRecurringTemplate,
} from "@/lib/recurring-audit-rules";
import { earlierRunOpen } from "@/lib/recurring-audit-flags";

const utc = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Recurring Internal Audit rules (#475)", () => {
  it("offers the four agreed frequencies, each with a label", () => {
    expect(AUDIT_FREQUENCIES).toEqual(["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY"]);
    expect(AUDIT_FREQUENCIES.map((f) => AUDIT_FREQUENCY_LABEL[f])).toEqual(["Monthly", "Quarterly", "Half-yearly", "Yearly"]);
    expect(isAuditFrequency("QUARTERLY")).toBe(true);
    expect(isAuditFrequency("WEEKLY")).toBe(false);
  });

  it("the period of a date starts on the first day of its calendar month, quarter, half-year or year (UTC)", () => {
    const now = new Date("2026-11-28T23:59:59Z");
    expect(periodStartFor("MONTHLY", now)).toEqual(utc("2026-11-01"));
    expect(periodStartFor("QUARTERLY", now)).toEqual(utc("2026-10-01"));
    expect(periodStartFor("HALF_YEARLY", now)).toEqual(utc("2026-07-01"));
    expect(periodStartFor("YEARLY", now)).toEqual(utc("2026-01-01"));
    // The boundaries: the first and last instants of a quarter.
    expect(periodStartFor("QUARTERLY", new Date("2026-10-01T00:00:00Z"))).toEqual(utc("2026-10-01"));
    expect(periodStartFor("QUARTERLY", new Date("2026-09-30T23:59:59Z"))).toEqual(utc("2026-07-01"));
    expect(periodStartFor("HALF_YEARLY", new Date("2027-01-01T00:00:00Z"))).toEqual(utc("2027-01-01"));
  });

  it("a period is the same for every day in it, so a second call in the period names the same run", () => {
    expect(periodStartFor("MONTHLY", new Date("2026-11-01T00:00:01Z"))).toEqual(periodStartFor("MONTHLY", new Date("2026-11-30T23:00:00Z")));
  });

  it("names a period and a run", () => {
    expect(periodLabel("MONTHLY", utc("2026-11-01"))).toBe("November 2026");
    expect(periodLabel("QUARTERLY", utc("2026-10-01"))).toBe("2026 Q4");
    expect(periodLabel("HALF_YEARLY", utc("2026-07-01"))).toBe("2026 H2");
    expect(periodLabel("HALF_YEARLY", utc("2026-01-01"))).toBe("2026 H1");
    expect(periodLabel("YEARLY", utc("2026-01-01"))).toBe("2026");
    expect(runTitle("  Access review ", "QUARTERLY", utc("2026-10-01"))).toBe("Access review · 2026 Q4");
  });

  it("the due date is the creation day plus the days, across a month end", () => {
    expect(runDueDate(new Date("2026-11-28T10:00:00Z"), 30)).toBe("2026-12-28");
    expect(runDueDate(new Date("2026-12-15T23:30:00Z"), 30)).toBe("2027-01-14");
  });

  it("maps a frequency to an OSCAL at-frequency (months, or years for yearly)", () => {
    expect(oscalAtFrequency("MONTHLY")).toEqual({ period: 1, unit: "months" });
    expect(oscalAtFrequency("QUARTERLY")).toEqual({ period: 3, unit: "months" });
    expect(oscalAtFrequency("HALF_YEARLY")).toEqual({ period: 6, unit: "months" });
    expect(oscalAtFrequency("YEARLY")).toEqual({ period: 1, unit: "years" });
  });

  it("names what a template lacks", () => {
    expect(validateRecurringTemplate({ title: "A", controlIds: ["c"], dueAfterDays: 30 })).toEqual([]);
    expect(validateRecurringTemplate({ title: " ", controlIds: [], dueAfterDays: 0 })).toHaveLength(3);
    expect(validateRecurringTemplate({ title: "A", controlIds: ["c"], dueAfterDays: 366 })).toHaveLength(1);
    expect(validateRecurringTemplate({ title: "A", controlIds: ["c"], dueAfterDays: 1.5 })).toHaveLength(1);
  });

  it("flags a run only when an earlier run of the same template is open", () => {
    const open = [{ recurringTemplateId: "t1", periodStart: utc("2026-07-01") }];
    expect(earlierRunOpen({ recurringTemplateId: "t1", periodStart: utc("2026-10-01") }, open)).toBe(true);
    // The open run itself, an earlier one than it, another template and an ad-hoc audit are not flagged.
    expect(earlierRunOpen({ recurringTemplateId: "t1", periodStart: utc("2026-07-01") }, open)).toBe(false);
    expect(earlierRunOpen({ recurringTemplateId: "t1", periodStart: utc("2026-04-01") }, open)).toBe(false);
    expect(earlierRunOpen({ recurringTemplateId: "t2", periodStart: utc("2026-10-01") }, open)).toBe(false);
    expect(earlierRunOpen({ recurringTemplateId: null, periodStart: null }, open)).toBe(false);
  });
});
