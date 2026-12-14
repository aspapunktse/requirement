import { describe, expect, it } from "vitest";
import { canCreateVendor, canCurateVendors, effectiveVendorName, findLikelyMatches, matchKind, normalizeVendorName } from "../vendor-rules";
import { missingVendorDetails } from "../vendor-detail-labels";
import type { UserRole } from "@prisma/client";

const ROLES: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "VIEWER", "BUSINESS_RISK_OWNER", "RISK_FACILITATOR", "INTERNAL_AUDITOR"];

describe("normalizeVendorName", () => {
  it.each([
    ["Acme Corp.", "acme"],
    ["ACME  corp", "acme"],
    ["Åcme AB", "acme"],
    ["Acme & Sons", "acmeandsons"],
    ["Acme-Cloud, Inc", "acmecloud"],
  ])("reduces %s to %s", (name, expected) => expect(normalizeVendorName(name)).toBe(expected));

  it("keeps a name that is only a legal form", () => expect(normalizeVendorName("AB")).toBe("ab"));
});

describe("matchKind and findLikelyMatches", () => {
  it("calls the same name once spelling, case and legal form are ignored", () => expect(matchKind("microsoft", "Microsoft Corporation")).toBe("same"));
  it("calls a typo in a longer name close", () => expect(matchKind("Atlasian", "Atlassian")).toBe("close"));
  it("never calls two short different names close", () => {
    expect(matchKind("SAP", "SAS")).toBeNull();
    expect(matchKind("IBM", "HP")).toBeNull();
  });
  it("calls a name that starts with another a contains match, from four characters up", () => {
    expect(matchKind("Microsoft", "Microsoft Azure")).toBe("contains");
    expect(matchKind("Mic", "Microsoft")).toBeNull();
  });
  it("matches nothing against an empty name", () => expect(matchKind("", "Acme")).toBeNull());
  it("orders the closest first, then by name", () => {
    const found = findLikelyMatches("Acme", [{ name: "Acme Cloud" }, { name: "Acme Inc" }, { name: "Acmee" }, { name: "Other" }]);
    expect(found.map((f) => [f.name, f.match])).toEqual([["Acme Inc", "same"], ["Acmee", "close"], ["Acme Cloud", "contains"]]);
  });
});

describe("roles", () => {
  it("lets only an Admin and a Compliance Manager curate", () => {
    expect(ROLES.filter((role) => canCurateVendors({ role }))).toEqual(["ADMIN", "COMPLIANCE_MANAGER"]);
  });
  it("lets the curators and the roles that can create a System create a Vendor, and nobody else", () => {
    expect(ROLES.filter((role) => canCreateVendor({ role }))).toEqual(["ADMIN", "COMPLIANCE_MANAGER", "SYSTEM_OWNER", "RISK_OWNER"]);
  });
});

describe("effectiveVendorName", () => {
  it("shows the linked Vendor's live name over the legacy text", () => expect(effectiveVendorName({ vendor: "Old", vendorRecord: { name: "New" } })).toBe("New"));
  it("falls back to the legacy text for an unresolved row, and to null for none", () => {
    expect(effectiveVendorName({ vendor: "Old", vendorRecord: null })).toBe("Old");
    expect(effectiveVendorName({ vendor: "Old" })).toBe("Old");
    expect(effectiveVendorName({ vendor: null, vendorRecord: null })).toBeNull();
  });
});

describe("missingVendorDetails", () => {
  it("needs a Vendor link and a service URL, and treats blanks as missing", () => {
    expect(missingVendorDetails({ vendorId: null, serviceUrl: null })).toHaveLength(2);
    expect(missingVendorDetails({ vendorId: "v1", serviceUrl: "  " })).toHaveLength(1);
    expect(missingVendorDetails({ vendorId: "v1", serviceUrl: "https://x.example" })).toHaveLength(0);
  });
});
