import { describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { goToPaletteItems } from "../app-nav";

const ROLES: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER", "RISK_OWNER", "SYSTEM_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER", "INTERNAL_AUDITOR", "RISK_FACILITATOR"];

describe("Audit Plans in the palette (#638)", () => {
  it("is listed for Internal Auditors and Admins only", () => {
    for (const role of ROLES) {
      const listed = goToPaletteItems(role, "/home").some((item) => item.href === "/audit-plans");
      expect(listed, role).toBe(role === "INTERNAL_AUDITOR" || role === "ADMIN");
    }
  });

  it("is left out on its own pages", () => {
    expect(goToPaletteItems("INTERNAL_AUDITOR", "/audit-plans/x").some((item) => item.href === "/audit-plans")).toBe(false);
  });
});
