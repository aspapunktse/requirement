import { describe, expect, it } from "vitest";
import { currentNavKey, goToPaletteItems } from "@/components/app-nav";
import type { UserRole } from "@prisma/client";

/** The Waiver Approval queue (#606) sits under Systems, as design proposal A marks it: every role is offered it. */
describe("Waiver Approval queue navigation", () => {
  const roles: UserRole[] = ["ADMIN", "RISK_OWNER", "SYSTEM_OWNER", "VIEWER", "COMPLIANCE_MANAGER", "BUSINESS_RISK_OWNER", "INTERNAL_AUDITOR"];

  it("is listed once in the palette for every role, under Systems", () => {
    for (const role of roles) {
      const entries = goToPaletteItems(role, "/home").filter((item) => item.href === "/waiver-approvals");
      expect(entries).toHaveLength(1);
      expect(entries[0].meta).toBe("Systems");
    }
  });
  it("is not offered while on it", () => {
    expect(goToPaletteItems("RISK_OWNER", "/waiver-approvals").map((item) => item.href)).not.toContain("/waiver-approvals");
  });
  it("marks Systems current on the queue and on a record's address", () => {
    expect(currentNavKey("/waiver-approvals", "RISK_OWNER")).toBe("systems");
    expect(currentNavKey("/waiver-approvals/abc", "SYSTEM_OWNER")).toBe("systems");
  });
});
