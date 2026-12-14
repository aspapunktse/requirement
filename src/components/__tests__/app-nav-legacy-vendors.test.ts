import { describe, expect, it } from "vitest";
import { currentNavKey, goToPaletteItems } from "@/components/app-nav";

/** The Legacy vendors page (#562) is open to a Compliance Manager, who has no Admin menu, so the palette and the header mark it. */
describe("Legacy vendors navigation", () => {
  const hrefs = (role: Parameters<typeof goToPaletteItems>[0]) => goToPaletteItems(role, "/home").map((item) => item.href);

  it("lists the page once for an Admin (Admin group) and once for a Compliance Manager (under Systems)", () => {
    expect(hrefs("ADMIN").filter((href) => href === "/admin/legacy-vendors")).toHaveLength(1);
    expect(hrefs("COMPLIANCE_MANAGER").filter((href) => href === "/admin/legacy-vendors")).toHaveLength(1);
  });
  it("does not list it for other roles", () => {
    for (const role of ["SYSTEM_OWNER", "VIEWER", "RISK_OWNER", "INTERNAL_AUDITOR"] as const) expect(hrefs(role)).not.toContain("/admin/legacy-vendors");
  });
  it("marks Admin for an Admin and Systems for a Compliance Manager", () => {
    expect(currentNavKey("/admin/legacy-vendors", "ADMIN")).toBe("admin");
    expect(currentNavKey("/admin/legacy-vendors", "COMPLIANCE_MANAGER")).toBe("systems");
  });
});

/** The Vendor review questions page (#569): a Compliance Manager edits it, an Admin reads it; nobody else is offered it. */
describe("Vendor review questions navigation", () => {
  const hrefs = (role: Parameters<typeof goToPaletteItems>[0]) => goToPaletteItems(role, "/home").map((item) => item.href);
  it("is listed once for an Admin and a Compliance Manager, and for no other role", () => {
    expect(hrefs("ADMIN").filter((href) => href === "/admin/vendor-review-template")).toHaveLength(1);
    expect(hrefs("COMPLIANCE_MANAGER").filter((href) => href === "/admin/vendor-review-template")).toHaveLength(1);
    for (const role of ["SYSTEM_OWNER", "VIEWER", "RISK_OWNER", "INTERNAL_AUDITOR"] as const) expect(hrefs(role)).not.toContain("/admin/vendor-review-template");
  });
  it("marks Systems for a Compliance Manager and Admin for an Admin", () => {
    expect(currentNavKey("/admin/vendor-review-template", "COMPLIANCE_MANAGER")).toBe("systems");
    expect(currentNavKey("/admin/vendor-review-template", "ADMIN")).toBe("admin");
  });
});
