import { describe, expect, it } from "vitest";
import { cadenceDate, nextCadenceDateAfter, nextRenewalDueDate, renewalHasOpened, renewalIsOverdue, type FinalRequest } from "@/lib/evidence-renewal-rules";
import { parseDate } from "@/lib/vendor-review-rules";

/** The pure schedule maths of Evidence renewal (#577): cadence dates, and the due date from Evidence, validity and final requests. */
const d = (text: string) => parseDate(text)!;
const ev = (collected: string, expires: string | null = null) => ({ collectedAt: d(collected), expiresAt: expires ? d(expires) : null });
const expirySetup = { mode: "EXPIRY" as const, cadenceMonths: null, firstDueDate: d("2027-06-01") };
const cadenceSetup = (months: number, first = "2027-01-31") => ({ mode: "CADENCE" as const, cadenceMonths: months, firstDueDate: d(first) });

describe("cadence dates", () => {
  it("counts from the first date, clamping the day without drifting", () => {
    expect(cadenceDate(d("2027-01-31"), 1, 1)).toEqual(d("2027-02-28"));
    expect(cadenceDate(d("2027-01-31"), 1, 2)).toEqual(d("2027-03-31"));
    expect(cadenceDate(d("2028-02-29"), 12, 1)).toEqual(d("2029-02-28"));
    expect(cadenceDate(d("2028-02-29"), 12, 4)).toEqual(d("2032-02-29"));
  });

  it("finds the first date strictly after a day, and skips every missed period", () => {
    const first = d("2027-01-31");
    expect(nextCadenceDateAfter(first, 3, d("2026-01-01"))).toEqual(first);
    expect(nextCadenceDateAfter(first, 3, first)).toEqual(d("2027-04-30"));
    expect(nextCadenceDateAfter(first, 3, d("2027-04-29"))).toEqual(d("2027-04-30"));
    expect(nextCadenceDateAfter(first, 3, d("2027-04-30"))).toEqual(d("2027-07-31"));
    expect(nextCadenceDateAfter(first, 3, d("2030-05-01"))).toEqual(d("2030-07-31"));
    expect(nextCadenceDateAfter(first, 1, d("2027-03-01"))).toEqual(d("2027-03-31"));
  });
});

describe("opening and overdue", () => {
  it("opens 30 calendar days before the due date, and is overdue the day after it", () => {
    expect(renewalHasOpened(d("2027-03-31"), d("2027-03-01"))).toBe(true);
    expect(renewalHasOpened(d("2027-03-31"), d("2027-02-28"))).toBe(false);
    expect(renewalIsOverdue(d("2027-03-31"), d("2027-03-31"))).toBe(false);
    expect(renewalIsOverdue(d("2027-03-31"), d("2027-04-01"))).toBe(true);
  });
});

describe("the next due date of an expiry-driven setup", () => {
  it("is the configured first due date while there is no Evidence with an expiry", () => {
    expect(nextRenewalDueDate(expirySetup, [], 12, [])).toEqual(d("2027-06-01"));
    expect(nextRenewalDueDate(expirySetup, [ev("2026-01-01")], null, [])).toEqual(d("2027-06-01"));
  });

  it("uses the Control's validity period after the collected date", () => {
    expect(nextRenewalDueDate(expirySetup, [ev("2026-10-15")], 12, [])).toEqual(d("2027-10-15"));
  });

  it("lets an explicit expiry override the validity period, shorter or longer", () => {
    expect(nextRenewalDueDate(expirySetup, [ev("2026-10-15", "2027-01-10")], 12, [])).toEqual(d("2027-01-10"));
    expect(nextRenewalDueDate(expirySetup, [ev("2026-10-15", "2030-01-10")], 12, [])).toEqual(d("2030-01-10"));
  });

  it("takes the earliest expiry among several items", () => {
    const items = [ev("2026-10-15", "2028-01-10"), ev("2026-11-01", "2027-02-02"), ev("2026-12-01")];
    expect(nextRenewalDueDate(expirySetup, items, 12, [])).toEqual(d("2027-02-02"));
  });

  it("makes no request for a date an accepted request already covered", () => {
    const accepted: FinalRequest = { state: "ACCEPTED", dueDate: d("2027-10-15"), acceptedAt: d("2027-10-01"), endedAt: null };
    expect(nextRenewalDueDate(expirySetup, [ev("2026-10-15")], 12, [accepted])).toBeNull();
    // An accepted request for another date doesn't stop it. (With no accepted revision the target's current Evidence counts.)
    const earlier: FinalRequest = { ...accepted, dueDate: d("2027-01-01") };
    expect(nextRenewalDueDate(expirySetup, [ev("2026-10-15")], 12, [earlier])).toEqual(d("2027-10-15"));
  });

  it("is not stopped by an ended request: re-enabling renewal opens again for the same date", () => {
    const ended: FinalRequest = { state: "ENDED", dueDate: d("2027-10-15"), acceptedAt: null, endedAt: d("2027-09-01") };
    expect(nextRenewalDueDate(expirySetup, [ev("2026-10-15")], 12, [ended])).toEqual(d("2027-10-15"));
  });
});

describe("required Evidence of the latest accepted revision (#578)", () => {
  it("lets only the required items drive the due date: an earlier optional item and Evidence added by hand don't", () => {
    const targetEvidence = [ev("2026-10-15", "2027-01-10"), ev("2026-12-01", "2027-02-02"), ev("2026-12-02", "2027-01-05")];
    const required = [ev("2026-12-01", "2027-02-02"), ev("2026-12-01", "2027-05-05")];
    expect(nextRenewalDueDate(expirySetup, targetEvidence, 12, [], required)).toEqual(d("2027-02-02"));
    expect(nextRenewalDueDate(expirySetup, targetEvidence, 12, [], null)).toEqual(d("2027-01-05"));
  });

  it("uses the validity period for a required item with no expiry of its own", () => {
    expect(nextRenewalDueDate(expirySetup, [], 6, [], [ev("2026-12-01")])).toEqual(d("2027-06-01"));
  });

  it("counts an attestation alone, or required items with no expiry, from the day it was checked plus the validity period", () => {
    expect(nextRenewalDueDate(expirySetup, [], 12, [], [], d("2026-12-10"))).toEqual(d("2027-12-10"));
    expect(nextRenewalDueDate(expirySetup, [], 3, [], [ev("2026-11-01")], d("2026-11-30"))).toEqual(d("2027-02-28"));
    expect(nextRenewalDueDate(expirySetup, [], 12, [], [ev("2026-11-01", "2027-06-01")], d("2026-12-10"))).toEqual(d("2027-06-01"));
  });

  it("gives no date when nothing can be counted from (no validity period, or no attestation date): not the first due date again", () => {
    expect(nextRenewalDueDate(expirySetup, [ev("2026-12-01", "2027-01-01")], 12, [], [])).toBeNull();
    expect(nextRenewalDueDate(expirySetup, [], 12, [], [], null)).toBeNull();
    expect(nextRenewalDueDate(expirySetup, [], null, [], [ev("2026-12-01")], d("2026-12-10"))).toBeNull();
  });

  it("still makes no request for a date an accepted request already covered", () => {
    const accepted: FinalRequest = { state: "ACCEPTED", dueDate: d("2027-02-02"), acceptedAt: d("2027-01-20"), endedAt: null };
    expect(nextRenewalDueDate(expirySetup, [], 12, [accepted], [ev("2026-12-01", "2027-02-02")])).toBeNull();
  });

  it("changes nothing for a cadence setup", () => {
    expect(nextRenewalDueDate(cadenceSetup(3), [], null, [], [ev("2026-10-15", "2026-11-01")])).toEqual(d("2027-01-31"));
  });
});

describe("the next due date of a cadence setup", () => {
  it("is the first due date until a request has been accepted or ended", () => {
    expect(nextRenewalDueDate(cadenceSetup(3), [], null, [])).toEqual(d("2027-01-31"));
  });

  it("ignores Evidence and expiry entirely", () => {
    expect(nextRenewalDueDate(cadenceSetup(3), [ev("2026-10-15", "2026-11-01")], 1, [])).toEqual(d("2027-01-31"));
  });

  it("moves to the next cadence date after an on-time acceptance", () => {
    const accepted: FinalRequest = { state: "ACCEPTED", dueDate: d("2027-01-31"), acceptedAt: d("2027-01-20"), endedAt: null };
    expect(nextRenewalDueDate(cadenceSetup(3), [], null, [accepted])).toEqual(d("2027-04-30"));
  });

  it("skips the missed dates after a late acceptance: no catch-up requests", () => {
    const late: FinalRequest = { state: "ACCEPTED", dueDate: d("2027-01-31"), acceptedAt: d("2027-09-15"), endedAt: null };
    expect(nextRenewalDueDate(cadenceSetup(3), [], null, [late])).toEqual(d("2027-10-31"));
  });

  it("starts after the day an ended request ended", () => {
    const ended: FinalRequest = { state: "ENDED", dueDate: d("2027-01-31"), acceptedAt: null, endedAt: new Date("2027-05-02T10:00:00Z") };
    expect(nextRenewalDueDate(cadenceSetup(3), [], null, [ended])).toEqual(d("2027-07-31"));
  });

  it("has none without its months", () => {
    expect(nextRenewalDueDate({ mode: "CADENCE", cadenceMonths: null, firstDueDate: d("2027-01-31") }, [], null, [])).toBeNull();
  });
});
