import { describe, expect, it } from "vitest";
import { currentNavKey, goToPaletteItems, navItemsFor } from "@/components/app-nav";

/** The Corrective Action queue (#595): an Internal Auditor has a main-navigation item right after Internal Audits and a "Go to" palette item. */
describe("Corrective actions navigation", () => {
  it("is an item of the Internal Auditor's header, next to Internal Audits, and of no other role's", () => {
    const keys = navItemsFor("INTERNAL_AUDITOR").map((item) => item.key);
    expect(keys.indexOf("corrective-actions")).toBe(keys.indexOf("internal-audits") + 1);
    for (const role of ["ADMIN", "COMPLIANCE_MANAGER", "RISK_OWNER", "SYSTEM_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER", "RISK_FACILITATOR"] as const) {
      expect(navItemsFor(role).map((item) => item.key)).not.toContain("corrective-actions");
    }
  });
  it("is offered in the palette to an Internal Auditor, except on its own pages", () => {
    const hrefs = (pathname: string) => goToPaletteItems("INTERNAL_AUDITOR", pathname).map((item) => item.href);
    expect(hrefs("/home")).toContain("/corrective-actions");
    expect(hrefs("/corrective-actions")).not.toContain("/corrective-actions");
    expect(goToPaletteItems("VIEWER", "/home").map((item) => item.href)).not.toContain("/corrective-actions");
  });
  it("marks the item for the queue and an action page", () => {
    expect(currentNavKey("/corrective-actions", "INTERNAL_AUDITOR")).toBe("corrective-actions");
    expect(currentNavKey("/corrective-actions/abc", "INTERNAL_AUDITOR")).toBe("corrective-actions");
    expect(currentNavKey("/corrective-actions", "VIEWER")).toBeNull();
  });
});
