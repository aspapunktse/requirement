import { describe, expect, it } from "vitest";
import { currentNavKey, goToPaletteItems } from "@/components/app-nav";

/** Organization Policies (#610): a "Policies" page under Controls, offered to every role in the palette. */
describe("Policies navigation", () => {
  it("is in the palette for every role, except on its own pages", () => {
    for (const role of ["ADMIN", "COMPLIANCE_MANAGER", "VIEWER", "INTERNAL_AUDITOR"] as const) {
      expect(goToPaletteItems(role, "/home").map((item) => item.href)).toContain("/organization/policies");
      expect(goToPaletteItems(role, "/organization/policies/abc").map((item) => item.href)).not.toContain("/organization/policies");
    }
  });
  it("marks Controls as current on a policy page", () => {
    expect(currentNavKey("/organization/policies", "VIEWER")).toBe("controls");
    expect(currentNavKey("/organization/policies/abc", "ADMIN")).toBe("controls");
  });
});
