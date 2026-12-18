import { describe, expect, it } from "vitest";
import { canDecideWaiverApproval, canRequestWaiverApproval, parseCalendarDate, requestedExpiryProblem, waiverIsCurrent, waiverState } from "../waiver-approval-rules";

const at = (iso: string) => new Date(iso);

describe("waiver approval rules (#603)", () => {
  it("accepts a requested expiry from today to 90 days ahead, by UTC calendar day", () => {
    const now = at("2026-12-18T23:59:59.000Z");
    expect(requestedExpiryProblem(parseCalendarDate("2026-12-18")!, now)).toBeNull();
    expect(requestedExpiryProblem(parseCalendarDate("2026-12-17")!, now)).toMatch(/past/);
    expect(requestedExpiryProblem(parseCalendarDate("2027-03-18")!, now)).toBeNull();
    expect(requestedExpiryProblem(parseCalendarDate("2027-03-19")!, now)).toMatch(/at most 90 days/);
  });

  it("parses only real YYYY-MM-DD dates", () => {
    expect(parseCalendarDate("2027-02-28")?.toISOString()).toBe("2027-02-28T00:00:00.000Z");
    for (const bad of ["2027-02-30", "2027-2-3", "tomorrow", "", "2027-13-01"]) expect(parseCalendarDate(bad)).toBeNull();
  });

  it("keeps an approval current through its last UTC day and expires it when the next day starts", () => {
    const approval = { status: "APPROVED" as const, expiresOn: parseCalendarDate("2026-12-31") };
    expect(waiverIsCurrent(approval, at("2026-12-31T23:59:59.999Z"))).toBe(true);
    expect(waiverIsCurrent(approval, at("2027-01-01T00:00:00.000Z"))).toBe(false);
    expect(waiverState(approval, at("2027-01-01T00:00:00.000Z"))).toBe("EXPIRED");
    expect(waiverState(approval, at("2026-12-01T00:00:00.000Z"))).toBe("APPROVED");
    expect(waiverState({ status: "PENDING", expiresOn: null }, at("2030-01-01T00:00:00.000Z"))).toBe("PENDING");
    expect(waiverState({ status: "REJECTED", expiresOn: null }, at("2030-01-01T00:00:00.000Z"))).toBe("REJECTED");
  });

  it("lets only the current owner request, never a read-only role, never an Admin who isn't the owner", () => {
    expect(canRequestWaiverApproval({ id: "o", role: "SYSTEM_OWNER" }, { ownerId: "o" })).toBe(true);
    expect(canRequestWaiverApproval({ id: "o", role: "RISK_OWNER" }, { ownerId: "o" })).toBe(true);
    expect(canRequestWaiverApproval({ id: "a", role: "ADMIN" }, { ownerId: "o" })).toBe(false);
    expect(canRequestWaiverApproval({ id: "o", role: "COMPLIANCE_MANAGER" }, { ownerId: "o" })).toBe(false);
  });

  it("lets a Risk Owner or Admin decide unless they are the requester or the current owner; a Business Risk Owner never", () => {
    const approval = { requestedById: "req" };
    const system = { ownerId: "own" };
    expect(canDecideWaiverApproval({ id: "r", role: "RISK_OWNER" }, approval, system)).toBe(true);
    expect(canDecideWaiverApproval({ id: "a", role: "ADMIN" }, approval, system)).toBe(true);
    expect(canDecideWaiverApproval({ id: "req", role: "ADMIN" }, approval, system)).toBe(false);
    expect(canDecideWaiverApproval({ id: "own", role: "RISK_OWNER" }, approval, system)).toBe(false);
    expect(canDecideWaiverApproval({ id: "b", role: "BUSINESS_RISK_OWNER" }, approval, system)).toBe(false);
    expect(canDecideWaiverApproval({ id: "v", role: "REVIEWER" }, approval, system)).toBe(false);
  });
});
