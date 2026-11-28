import { describe, expect, it } from "vitest";
import { controlTimeline, evidenceCoverage, parsePeriod, type HistoryRow } from "../posture-brief-rules";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const period = { start: d("2026-11-01"), end: d("2026-12-01") }; // November, 30 days
const row = (at: string, from: string | null, to: string, by: string | null = "Elena", subjectId = "a"): HistoryRow => ({ subjectId, changedAt: d(at), fromStatus: from, toStatus: to, by });

describe("parsePeriod (#468)", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  it("defaults to the last 90 days up to today", () => {
    const r = parsePeriod(undefined, undefined, now);
    expect(r.ok && [r.period.from, r.period.to, r.period.days]).toEqual(["2026-08-31", "2026-11-28", 90]);
  });
  it("accepts a valid range and makes the end exclusive", () => {
    const r = parsePeriod("2026-11-01", "2026-11-30", new Date("2026-12-15T00:00:00Z"));
    expect(r.ok && r.period.end.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(r.ok && r.period.days).toBe(30);
  });
  it.each([
    [undefined, "2026-11-01"],
    ["2026-13-01", "2026-11-01"],
    ["2026-11-10", "2026-11-01"],
    ["2026-11-01", "2026-11-29"],
    ["2000-01-01", "2026-11-01"],
    ["nope", "2026-11-01"],
  ])("refuses %s to %s", (from, to) => {
    expect(parsePeriod(from, to, now).ok).toBe(false);
  });
});

describe("controlTimeline (#468)", () => {
  it("is unknown without history", () => {
    expect(controlTimeline([], period, "a")).toEqual({ kind: "unknown" });
  });
  it("is continuous when Fulfilled before the period and unchanged in it", () => {
    const t = controlTimeline([row("2026-09-01", "IN_PROGRESS", "FULFILLED")], period, "a");
    expect(t).toMatchObject({ kind: "known", continuous: true, startStatus: "FULFILLED", fulfilledDays: 30, changes: [] });
  });
  it("reports Fulfilled -> In Progress -> Fulfilled as not continuous, with both changes and authors", () => {
    const t = controlTimeline([row("2026-09-01", null, "FULFILLED", "Ann"), row("2026-11-10", "FULFILLED", "IN_PROGRESS", "Bo"), row("2026-11-20", "IN_PROGRESS", "FULFILLED", "Cy")], period, "a");
    expect(t).toMatchObject({ kind: "known", continuous: false, startStatus: "FULFILLED", endStatus: "FULFILLED", fulfilledDays: 20 });
    expect(t.kind === "known" && t.changes.map((c) => [c.from, c.to, c.by])).toEqual([
      ["FULFILLED", "IN_PROGRESS", "Bo"],
      ["IN_PROGRESS", "FULFILLED", "Cy"],
    ]);
  });
  it("takes the status at the start from the first in-period row's from status", () => {
    const t = controlTimeline([row("2026-11-10", "IN_PROGRESS", "FULFILLED")], period, "a");
    expect(t).toMatchObject({ startStatus: "IN_PROGRESS", continuous: false, fulfilledDays: 21 });
  });
  it("marks a creation inside the period as no Assessment at the start", () => {
    const t = controlTimeline([row("2026-11-10", null, "FULFILLED")], period, "a");
    expect(t).toMatchObject({ startStatus: null, continuous: false });
  });
  it("is unknown when the only rows come after the period", () => {
    expect(controlTimeline([row("2026-12-05", "FULFILLED", "IN_PROGRESS")], period, "a")).toEqual({ kind: "unknown" });
  });
  it("marks the stretch after a removed Assessment as a gap until the next one is created, never carrying the old status forward", () => {
    const rows = [row("2026-09-01", null, "FULFILLED", "Ann", "old"), row("2026-12-05", null, "NOT_STARTED", "Bo", "new")];
    const t = controlTimeline(rows, period, "new");
    expect(t).toMatchObject({ kind: "known", continuous: false, startStatus: "UNKNOWN", endStatus: "UNKNOWN", fulfilledDays: 0, unknownDays: 30, changes: [] });
    // The December brief sees the new lifetime start, with the gap before it.
    const dec = controlTimeline(rows, { start: d("2026-12-01"), end: d("2027-01-01") }, "new");
    expect(dec).toMatchObject({ startStatus: "UNKNOWN", endStatus: "NOT_STARTED", unknownDays: 4 });
  });
  it("is a gap for the rest of the period when the Assessment is gone and not recreated", () => {
    const t = controlTimeline([row("2026-11-10", null, "FULFILLED", "Ann", "old")], period, null);
    expect(t).toMatchObject({ continuous: false, startStatus: null, endStatus: "UNKNOWN", fulfilledDays: 0, unknownDays: 21 });
  });
});

describe("evidenceCoverage (#468)", () => {
  it("is full when one record covers the period", () => {
    expect(evidenceCoverage([{ collectedAt: d("2026-10-01"), expiresAt: null }], period)).toMatchObject({ state: "full", uncoveredDays: 0, gaps: [] });
  });
  it("is partial when Evidence expired mid-period and a replacement came later", () => {
    const c = evidenceCoverage(
      [
        { collectedAt: d("2026-10-01"), expiresAt: d("2026-11-10") },
        { collectedAt: d("2026-11-20"), expiresAt: null },
      ],
      period,
    );
    expect(c).toMatchObject({ state: "partial", uncoveredDays: 10 });
    expect(c.gaps).toEqual([{ from: d("2026-11-10"), to: d("2026-11-20") }]);
  });
  it("counts the days before the first collection as uncovered", () => {
    expect(evidenceCoverage([{ collectedAt: d("2026-11-11"), expiresAt: null }], period)).toMatchObject({ state: "partial", uncoveredDays: 10 });
  });
  it("is none for Evidence that expired before or was collected after the period, and for no Evidence", () => {
    expect(evidenceCoverage([{ collectedAt: d("2026-01-01"), expiresAt: d("2026-10-01") }], period).state).toBe("none");
    expect(evidenceCoverage([{ collectedAt: d("2026-12-02"), expiresAt: null }], period).state).toBe("none");
    expect(evidenceCoverage([], period)).toMatchObject({ state: "none", uncoveredDays: 30 });
  });
  it("does not double count overlapping records", () => {
    const c = evidenceCoverage(
      [
        { collectedAt: d("2026-10-01"), expiresAt: d("2026-11-15") },
        { collectedAt: d("2026-11-05"), expiresAt: d("2026-11-25") },
      ],
      period,
    );
    expect(c.uncoveredDays).toBe(6);
  });
});
