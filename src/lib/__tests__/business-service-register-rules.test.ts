import { describe, expect, it } from "vitest";
import { addMonths, dependencyGaps, hoursText, minutesText, REGISTER_FILTERS, summarizeTesting } from "../business-service-register-rules";

const ex = (date: string, status: "SUBMITTED" | "SIGNED_OFF" | "RETURNED", result: "PASSED" | "PARTLY_PASSED" | "FAILED", createdAt = `${date}T10:00:00.000Z`) => ({ date, status, result, createdAt });

describe("summarizeTesting (#652)", () => {
  it("is never tested without exercises", () => {
    expect(summarizeTesting([], "2026-12-21")).toMatchObject({ state: "NEVER", lastExercise: null, nextDue: null });
  });
  it("lets the newest exercise decide", () => {
    expect(summarizeTesting([ex("2026-01-01", "SIGNED_OFF", "PASSED"), ex("2026-06-01", "SUBMITTED", "FAILED")], "2026-12-21").state).toBe("AWAITING");
    expect(summarizeTesting([ex("2026-06-01", "RETURNED", "PASSED")], "2026-12-21").state).toBe("RETURNED");
    expect(summarizeTesting([ex("2026-06-01", "SIGNED_OFF", "FAILED")], "2026-12-21").state).toBe("FAILED");
    expect(summarizeTesting([ex("2026-06-01", "SIGNED_OFF", "PARTLY_PASSED")], "2026-12-21").state).toBe("PARTLY");
  });
  it("breaks a tie on the day by the time it was recorded", () => {
    expect(summarizeTesting([ex("2026-06-01", "SIGNED_OFF", "PASSED", "2026-06-01T08:00:00.000Z"), ex("2026-06-01", "SIGNED_OFF", "FAILED", "2026-06-01T09:00:00.000Z")], "2026-12-21").state).toBe("FAILED");
  });
  it("calls a passed result tested up to a year after, overdue after, with the due date from the last signed-off one", () => {
    const passed = [ex("2025-12-21", "SIGNED_OFF", "PASSED")];
    expect(summarizeTesting(passed, "2026-12-21")).toMatchObject({ state: "TESTED", nextDue: "2026-12-21" });
    expect(summarizeTesting(passed, "2026-12-22").state).toBe("OVERDUE");
  });
});

describe("the register helpers (#652)", () => {
  it("adds months in UTC, clamping a month end", () => {
    expect(addMonths("2026-01-31", 12)).toBe("2027-01-31");
  });
  it("groups every state under exactly one stat card", () => {
    const states = REGISTER_FILTERS.flatMap((filter) => filter.states);
    expect(new Set(states).size).toBe(states.length);
    expect(states.sort()).toEqual(["AWAITING", "FAILED", "NEVER", "OVERDUE", "PARTLY", "RETURNED", "TESTED"]);
  });
  it("words hours and minutes", () => {
    expect([hoursText(0), hoursText(8), hoursText(72)]).toEqual(["none", "8 h", "3 days"]);
    expect([minutesText(0), minutesText(45), minutesText(90), minutesText(120)]).toEqual(["no loss", "45 min", "1 h 30 min", "2 h"]);
  });
  it("flags a dependency slower than the service", () => {
    expect(dependencyGaps({ recoveryTimeHours: 8, recoveryPointMinutes: 60 }, { recoveryTimeHours: 12, recoveryPointMinutes: 60 })).toEqual({ time: true, point: false });
  });
});
