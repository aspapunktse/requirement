import { describe, expect, it } from "vitest";
import {
  canEditReviewTemplate,
  coverageGaps,
  evidenceSchema,
  evidenceVisible,
  canManageVendorReviews,
  canSeeVendorReviews,
  formatDate,
  hasOpened,
  isOverdue,
  nextDueDateAfter,
  parseDate,
  reassignSchema,
  reviewProgrammeSchema,
  seriesDate,
  unavailablePeople,
  utcToday,
} from "@/lib/vendor-review-rules";

const d = (text: string) => parseDate(text)!;

describe("seriesDate: first due date + k * 12 months (#568)", () => {
  it("keeps month and day", () => {
    expect(formatDate(seriesDate(d("2026-03-15"), 0))).toBe("2026-03-15");
    expect(formatDate(seriesDate(d("2026-03-15"), 3))).toBe("2029-03-15");
  });

  it("clamps 29 Feb to 28 Feb in a non-leap year, and stays anchored to the first date", () => {
    const first = d("2028-02-29");
    expect(formatDate(seriesDate(first, 1))).toBe("2029-02-28");
    expect(formatDate(seriesDate(first, 2))).toBe("2030-02-28");
    expect(formatDate(seriesDate(first, 4))).toBe("2032-02-29");
  });

  it("keeps 31 Dec, 30 Nov and so on unchanged where the month allows", () => {
    expect(formatDate(seriesDate(d("2026-12-31"), 1))).toBe("2027-12-31");
    expect(formatDate(seriesDate(d("2026-01-31"), 1))).toBe("2027-01-31");
  });
});

describe("nextDueDateAfter: the next future date on the original cycle (#568)", () => {
  const first = d("2026-03-15");

  it("is the first date itself when it is still ahead", () => {
    expect(formatDate(nextDueDateAfter(first, d("2026-01-01")))).toBe("2026-03-15");
  });

  it("is strictly after: on the due date itself it moves on a year", () => {
    expect(formatDate(nextDueDateAfter(first, d("2026-03-15")))).toBe("2027-03-15");
  });

  it("moves one year for a review completed late within the cycle", () => {
    expect(formatDate(nextDueDateAfter(first, d("2026-09-01")))).toBe("2027-03-15");
  });

  it("skips the years a review was left open past, with no catch-up dates", () => {
    expect(formatDate(nextDueDateAfter(first, d("2029-05-01")))).toBe("2030-03-15");
    expect(formatDate(nextDueDateAfter(first, d("2027-03-14")))).toBe("2027-03-15");
  });

  it("stays anchored to the first due date through the clamp", () => {
    const leap = d("2028-02-29");
    expect(formatDate(nextDueDateAfter(leap, d("2028-03-01")))).toBe("2029-02-28");
    expect(formatDate(nextDueDateAfter(leap, d("2029-02-28")))).toBe("2030-02-28");
    expect(formatDate(nextDueDateAfter(leap, d("2031-06-01")))).toBe("2032-02-29");
  });
});

describe("opening and overdue (#568)", () => {
  it("opens 30 calendar days before the due date, not 31", () => {
    expect(hasOpened(d("2026-04-14"), d("2026-03-15"))).toBe(true);
    expect(hasOpened(d("2026-04-15"), d("2026-03-15"))).toBe(false);
  });

  it("is overdue only after the due date", () => {
    expect(isOverdue(d("2026-03-15"), d("2026-03-15"))).toBe(false);
    expect(isOverdue(d("2026-03-15"), d("2026-03-16"))).toBe(true);
  });

  it("takes today as the UTC date", () => {
    expect(formatDate(utcToday(new Date("2026-03-15T23:59:59Z")))).toBe("2026-03-15");
  });

  it("rejects a text that is not a real date", () => {
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("15/03/2026")).toBeNull();
  });
});

describe("who may do what, and what is unavailable (#568)", () => {
  const cm = { id: "cm", role: "COMPLIANCE_MANAGER" as const, deactivatedAt: null };

  it("lets only a Compliance Manager manage, and only Admins, Compliance Managers and the named people see", () => {
    expect(canManageVendorReviews({ role: "ADMIN" })).toBe(false);
    expect(canManageVendorReviews({ role: "COMPLIANCE_MANAGER" })).toBe(true);
    const programme = { ownerId: "o", reviewerId: "r" };
    expect(canSeeVendorReviews({ id: "x", role: "SYSTEM_OWNER" }, programme)).toBe(false);
    expect(canSeeVendorReviews({ id: "x", role: "VIEWER" }, null)).toBe(false);
    expect(canSeeVendorReviews({ id: "o", role: "SYSTEM_OWNER" }, programme)).toBe(true);
    expect(canSeeVendorReviews({ id: "r", role: "COMPLIANCE_MANAGER" }, programme)).toBe(true);
    expect(canSeeVendorReviews({ id: "a", role: "ADMIN" }, null)).toBe(true);
  });

  it("derives unavailable people", () => {
    const gone = new Date();
    expect(unavailablePeople({ deactivatedAt: null }, cm)).toEqual({ owner: false, reviewer: false });
    expect(unavailablePeople({ deactivatedAt: gone }, cm)).toEqual({ owner: true, reviewer: false });
    expect(unavailablePeople({ deactivatedAt: null }, { ...cm, deactivatedAt: gone })).toEqual({ owner: false, reviewer: true });
    expect(unavailablePeople({ deactivatedAt: null }, { ...cm, role: "ADMIN" })).toEqual({ owner: false, reviewer: true });
  });
});

describe("request bodies (#568)", () => {
  it("requires a reason and a real first due date", () => {
    expect(reviewProgrammeSchema.safeParse({ ownerId: "a", reviewerId: "b", firstDueDate: "2026-03-15", reason: "  " }).success).toBe(false);
    expect(reviewProgrammeSchema.safeParse({ ownerId: "a", reviewerId: "b", firstDueDate: "2026-02-31", reason: "x" }).success).toBe(false);
    expect(reviewProgrammeSchema.safeParse({ ownerId: "a", reviewerId: "b", firstDueDate: "2026-03-15", reason: "x" }).success).toBe(true);
  });

  it("needs a new owner or a new reviewer to reassign, and refuses unknown fields", () => {
    expect(reassignSchema.safeParse({ reason: "x" }).success).toBe(false);
    expect(reassignSchema.safeParse({ ownerId: "a", reason: "x" }).success).toBe(true);
    expect(reassignSchema.safeParse({ ownerId: "a", reason: "x", dueDate: "2027-01-01" }).success).toBe(false);
  });
});

describe("coverage gaps and evidence rules (#569)", () => {
  it("names the in-scope Systems no reference covers; a relationship-wide reference covers all", () => {
    expect(coverageGaps(["a", "b"], [{ systemIds: ["a"] }])).toEqual(["b"]);
    expect(coverageGaps(["a", "b"], [{ systemIds: ["a"] }, { systemIds: [] }])).toEqual([]);
    expect(coverageGaps(["a", "b"], [])).toEqual(["a", "b"]);
    expect(coverageGaps(["a"], [{ systemIds: ["gone"] }])).toEqual(["a"]); // a System out of scope covers nothing in it
    expect(coverageGaps([], [])).toEqual([]);
  });

  it("shows a reference only to a reader who can read every System it covers", () => {
    expect(evidenceVisible({ systemIds: [] }, new Set())).toBe(true);
    expect(evidenceVisible({ systemIds: ["a", "b"] }, new Set(["a"]))).toBe(false);
    expect(evidenceVisible({ systemIds: ["a", "b"] }, new Set(["a", "b", "c"]))).toBe(true);
  });

  it("needs a title and a URL or a reference, and accepts only http(s) links", () => {
    expect(evidenceSchema.safeParse({ title: "SOC 2", url: "https://example.com/x" }).success).toBe(true);
    expect(evidenceSchema.safeParse({ title: "SOC 2", reference: "Binder 4" }).success).toBe(true);
    expect(evidenceSchema.safeParse({ title: "SOC 2" }).success).toBe(false);
    expect(evidenceSchema.safeParse({ title: "", url: "https://example.com" }).success).toBe(false);
    expect(evidenceSchema.safeParse({ title: "x", url: "javascript:alert(1)" }).success).toBe(false);
    expect(evidenceSchema.safeParse({ title: "x", url: "ftp://example.com" }).success).toBe(false);
  });

  it("lets only a Compliance Manager edit the questionnaire", () => {
    expect(canEditReviewTemplate({ role: "COMPLIANCE_MANAGER" })).toBe(true);
    expect(canEditReviewTemplate({ role: "ADMIN" })).toBe(false);
  });
});
