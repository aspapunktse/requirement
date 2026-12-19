import { describe, expect, it } from "vitest";
import { countWaiverApprovals, latestPerControl, pendingControlKeys, renewalLine, waiverDaysLeft, waiverLane, waiverStateText, type WaiverLaneItem } from "@/lib/waiver-approval-lanes";

const TODAY = "2026-12-19";
const item = (over: Partial<WaiverLaneItem> & { id: string }): WaiverLaneItem => ({
  systemId: "s1",
  controlId: "c1",
  state: "APPROVED",
  expiresOn: "2027-03-01",
  requestedAt: "2026-12-01T10:00:00.000Z",
  decidedAt: "2026-12-02T10:00:00.000Z",
  renewsId: null,
  ...over,
});
const laneOf = (one: WaiverLaneItem, all: WaiverLaneItem[] = [one]) => waiverLane(one, pendingControlKeys(all), TODAY);

describe("waiverDaysLeft", () => {
  it("is 0 on the last valid day and negative after it", () => {
    expect(waiverDaysLeft("2026-12-19", TODAY)).toBe(0);
    expect(waiverDaysLeft("2027-01-18", TODAY)).toBe(30);
    expect(waiverDaysLeft("2026-12-18", TODAY)).toBe(-1);
  });
});

describe("waiverLane", () => {
  it("puts a request in Waiting, a current approval in Current or Expiring at 30 days, and the rest in Closed", () => {
    expect(laneOf(item({ id: "a", state: "PENDING", expiresOn: null }))).toBe("WAITING");
    expect(laneOf(item({ id: "a", expiresOn: "2027-01-18" }))).toBe("EXPIRING");
    expect(laneOf(item({ id: "a", expiresOn: "2027-01-19" }))).toBe("CURRENT");
    expect(laneOf(item({ id: "a", expiresOn: "2026-12-19" }))).toBe("EXPIRING");
    for (const state of ["REJECTED", "WITHDRAWN", "REVOKED", "ENDED", "SUPERSEDED"] as const) expect(laneOf(item({ id: "a", state }))).toBe("CLOSED");
  });

  it("puts an expired approval in Expired, or in Closed once a request for the same Control waits", () => {
    const expired = item({ id: "a", state: "EXPIRED", expiresOn: "2026-12-10" });
    expect(laneOf(expired)).toBe("EXPIRED");
    const renewal = item({ id: "b", state: "PENDING", expiresOn: null, renewsId: "a" });
    expect(laneOf(expired, [expired, renewal])).toBe("CLOSED");
    expect(laneOf(expired, [expired, { ...renewal, controlId: "c2" }])).toBe("EXPIRED");
  });
});

describe("latestPerControl", () => {
  it("prefers the current approval, then the request waiting, then the newest record", () => {
    const old = item({ id: "old", state: "SUPERSEDED" });
    const current = item({ id: "cur", requestedAt: "2026-12-05T10:00:00.000Z" });
    const waiting = item({ id: "wait", state: "PENDING", expiresOn: null, decidedAt: null, requestedAt: "2026-12-10T10:00:00.000Z" });
    expect(latestPerControl([old, waiting, current]).get("s1:c1")?.id).toBe("cur");
    expect(latestPerControl([old, waiting]).get("s1:c1")?.id).toBe("wait");
    const newer = item({ id: "newer", state: "REVOKED", decidedAt: "2026-12-09T10:00:00.000Z" });
    expect(latestPerControl([old, newer]).get("s1:c1")?.id).toBe("newer");
  });
});

describe("renewalLine", () => {
  it("lists the terms oldest first and the requests that were not terms", () => {
    const first = item({ id: "w0", state: "SUPERSEDED" });
    const second = item({ id: "w1", renewsId: "w0" });
    const rejected = item({ id: "w2", state: "REJECTED", renewsId: "w1", expiresOn: null });
    const line = renewalLine([rejected, second, first], "w1");
    expect(line.terms.map((t) => t.id)).toEqual(["w0", "w1"]);
    expect(line.attempts.map((t) => t.id)).toEqual(["w2"]);
    expect(renewalLine([first, second], "w0").terms.map((t) => t.id)).toEqual(["w0", "w1"]);
    expect(renewalLine([first], "nope")).toEqual({ terms: [], attempts: [] });
  });
});

describe("countWaiverApprovals and waiverStateText", () => {
  it("counts pending, current and expired, leaving history and a superseded expiry out", () => {
    const items = [
      item({ id: "1", state: "PENDING", expiresOn: null }),
      item({ id: "2", controlId: "c2" }),
      item({ id: "3", controlId: "c3", state: "EXPIRED", expiresOn: "2026-12-01" }),
      item({ id: "4", controlId: "c1", state: "EXPIRED", expiresOn: "2026-12-01" }),
      item({ id: "5", controlId: "c4", state: "REVOKED" }),
    ];
    // "4" shares the Control of the waiting request "1", so it isn't counted as expired.
    expect(countWaiverApprovals(items)).toEqual({ pending: 1, current: 1, expired: 1 });
  });
  it("words a state, labelling the legacy Waived Control", () => {
    expect(waiverStateText("NONE", null)).toBe("Waived, no time-limited approval");
    expect(waiverStateText("APPROVED", "2027-03-01")).toBe("Approved, through 2027-03-01");
    expect(waiverStateText("PENDING", null)).toBe("Pending");
  });
});

describe("renewalLine is the same whichever record is selected", () => {
  type R = { id: string; state: WaiverLaneItem["state"]; renewsId: string | null; requestedAt: string };
  // first approval → a rejected renewal, a withdrawn one and a pending one → a later approved renewal of the first.
  const first: R = { id: "first", state: "SUPERSEDED", renewsId: null, requestedAt: "2026-01-01" };
  const rejected: R = { id: "rejected", state: "REJECTED", renewsId: "first", requestedAt: "2026-02-01" };
  const withdrawn: R = { id: "withdrawn", state: "WITHDRAWN", renewsId: "first", requestedAt: "2026-03-01" };
  const second: R = { id: "second", state: "APPROVED", renewsId: "first", requestedAt: "2026-04-01" };
  const waiting: R = { id: "waiting", state: "PENDING", renewsId: "second", requestedAt: "2026-05-01" };
  const all = [waiting, second, withdrawn, rejected, first];

  it.each(all.map((r) => r.id))("gives the chain first → second with the three other requests as attempts, selecting %s", (id) => {
    const line = renewalLine(all, id);
    expect(line.terms.map((t) => t.id)).toEqual(["first", "second"]);
    expect(line.attempts.map((t) => t.id)).toEqual(["rejected", "withdrawn", "waiting"]);
  });

  it("has no terms when nothing in the family took effect", () => {
    const line = renewalLine([{ ...rejected, renewsId: null }], "rejected");
    expect(line.terms).toEqual([]);
    expect(line.attempts.map((t) => t.id)).toEqual(["rejected"]);
  });
});
