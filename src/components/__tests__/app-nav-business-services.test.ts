import { describe, expect, it } from "vitest";
import { currentNavKey, goToPaletteItems } from "@/components/app-nav";
import type { UserRole } from "@prisma/client";

/** The Business Service register (#650) sits under Systems, with no main item of its own (product-owner decision on #649). */
describe("Business Service navigation", () => {
  const roles: UserRole[] = ["ADMIN", "RISK_OWNER", "SYSTEM_OWNER", "VIEWER", "COMPLIANCE_MANAGER", "BUSINESS_RISK_OWNER", "INTERNAL_AUDITOR"];

  it("is listed once in the palette for every role, under Systems", () => {
    for (const role of roles) {
      const entries = goToPaletteItems(role, "/home").filter((item) => item.href === "/systems/business-services");
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ label: "Business Services", meta: "Systems" });
    }
  });
  it("marks Systems current on the register and on a service's address", () => {
    expect(currentNavKey("/systems/business-services", "RISK_OWNER")).toBe("systems");
    expect(currentNavKey("/systems/business-services/abc/edit", "SYSTEM_OWNER")).toBe("systems");
  });
});
