import { describe, expect, it } from "vitest";
import { SCORE_WEIGHTS, highestCriticality, monthsSince, rankEntries, scoreFromPoints, scoreParts, systemCriticality } from "../audit-plan-rules";

const asOf = new Date("2026-12-20T00:00:00.000Z");

describe("Audit Plan score (#638)", () => {
  it("is built from its three parts, with the weights named in one place", () => {
    const parts = scoreParts({ criticality: 4, openNonconformities: 2, lastAuditedOn: "2026-06-20" }, asOf);
    expect(parts.criticalityPoints).toBe(4 * SCORE_WEIGHTS.criticality);
    expect(parts.nonconformityPoints).toBe(2 * SCORE_WEIGHTS.nonconformity);
    expect(parts.monthsSinceAudit).toBe(6);
    expect(parts.monthPoints).toBe(6 * SCORE_WEIGHTS.month);
    expect(parts.score).toBe(scoreFromPoints(parts));
    expect(parts.score).toBe(32 + 12 + 7.5);
  });

  it("caps open Nonconformities at 5 and months at 24, and counts never audited as 24 months", () => {
    const capped = scoreParts({ criticality: 1, openNonconformities: 9, lastAuditedOn: "2020-01-01" }, asOf);
    expect(capped.nonconformityPoints).toBe(5 * SCORE_WEIGHTS.nonconformity);
    expect(capped.monthPoints).toBe(24 * SCORE_WEIGHTS.month);
    const never = scoreParts({ criticality: 1, openNonconformities: 0, lastAuditedOn: null }, asOf);
    expect(never.monthPoints).toBe(24 * SCORE_WEIGHTS.month);
    expect(never.monthsSinceAudit).toBeNull();
  });

  it("rounds to one decimal", () => {
    const parts = scoreParts({ criticality: 1, openNonconformities: 0, lastAuditedOn: "2026-11-01" }, asOf);
    expect(Number.isInteger(parts.score * 10)).toBe(true);
  });

  it("maps impact to criticality (the higher of integrity and availability; 3 when unclassified)", () => {
    expect(systemCriticality({ integrityImpactLevel: "LOW", availabilityImpactLevel: "CRITICAL" })).toBe(5);
    expect(systemCriticality({ integrityImpactLevel: null, availabilityImpactLevel: null })).toBe(3);
    expect(highestCriticality([])).toBe(3);
    expect(highestCriticality([1, 4, 2])).toBe(4);
  });

  it("counts whole months", () => {
    expect(monthsSince("2026-12-19", asOf)).toBe(0);
    expect(monthsSince("2025-12-20", asOf)).toBe(12);
  });
});

describe("Audit Plan ranking (#638)", () => {
  const item = (id: string, score: number, override: number | null = null) => ({ id, name: id, score, override });

  it("ranks by score, ties by name", () => {
    const ranked = rankEntries([item("b", 10), item("a", 10), item("c", 50)]);
    expect(ranked.map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it("moves an overridden entry to its rank and keeps the score rank", () => {
    const ranked = rankEntries([item("a", 50), item("b", 40), item("c", 30, 1)]);
    expect(ranked.map((r) => r.id)).toEqual(["c", "a", "b"]);
    expect(ranked.find((r) => r.id === "c")).toMatchObject({ scoreRank: 3, rank: 1 });
  });

  it("never lets two overrides for the same rank misplace an entry: the better score rank takes it, the other follows", () => {
    const ranked = rankEntries([item("a", 50), item("b", 40), item("c", 30, 1), item("d", 20, 1)]);
    expect(ranked.map((r) => r.id)).toEqual(["c", "d", "a", "b"]);
  });

  it("puts an override past the end last", () => {
    expect(rankEntries([item("a", 50, 9), item("b", 40)]).map((r) => r.id)).toEqual(["b", "a"]);
  });
});
