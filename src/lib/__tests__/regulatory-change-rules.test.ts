import { describe, expect, it } from "vitest";
import { isOverdue } from "@/lib/regulatory-change-rules";
import { canActOnRegulatoryChange, canReadRegulatoryChange } from "@/lib/regulatory-changes";

/** The Regulatory Change rules that need no database (#630). The base Framework case lives here, so no test re-owns the shared base. */
describe("Regulatory Change rules (#630)", () => {
  const base = { ownerId: "u", isBase: true };
  const own = { ownerId: "u", isBase: false };

  it("lets a Compliance Manager act anywhere and a Framework Owner only on their own non-base Framework", () => {
    expect(canActOnRegulatoryChange({ id: "x", role: "COMPLIANCE_MANAGER" }, base)).toBe(true);
    expect(canActOnRegulatoryChange({ id: "u", role: "SYSTEM_OWNER" }, own)).toBe(true);
    expect(canActOnRegulatoryChange({ id: "u", role: "SYSTEM_OWNER" }, base)).toBe(false);
    expect(canActOnRegulatoryChange({ id: "x", role: "SYSTEM_OWNER" }, own)).toBe(false);
    expect(canActOnRegulatoryChange({ id: "x", role: "ADMIN" }, own)).toBe(false);
    expect(canActOnRegulatoryChange({ id: "u", role: "INTERNAL_AUDITOR" }, own)).toBe(false);
  });

  it("lets writers, the change's owner and Admins read", () => {
    expect(canReadRegulatoryChange({ id: "x", role: "ADMIN" }, { ownerId: "y", framework: base })).toBe(true);
    expect(canReadRegulatoryChange({ id: "y", role: "VIEWER" }, { ownerId: "y", framework: base })).toBe(true);
    expect(canReadRegulatoryChange({ id: "u", role: "SYSTEM_OWNER" }, { ownerId: "y", framework: base })).toBe(false);
    expect(canReadRegulatoryChange({ id: "x", role: "VIEWER" }, { ownerId: "y", framework: own })).toBe(false);
  });

  it("is overdue only while open, after the deadline day in UTC", () => {
    const actionDeadline = new Date("2030-05-10T00:00:00Z");
    expect(isOverdue({ actionDeadline, closedAt: null }, new Date("2030-05-10T23:59:59Z"))).toBe(false);
    expect(isOverdue({ actionDeadline, closedAt: null }, new Date("2030-05-11T00:00:00Z"))).toBe(true);
    expect(isOverdue({ actionDeadline, closedAt: new Date("2030-05-01T00:00:00Z") }, new Date("2031-01-01T00:00:00Z"))).toBe(false);
  });
});
