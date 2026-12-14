import { describe, expect, it } from "vitest";
import { groupLegacySystems, type LegacySystem } from "@/lib/legacy-vendors";

const sys = (id: string, vendor: string, site: string | null = null, trust: string | null = null): LegacySystem => ({
  id,
  name: `System ${id}`,
  status: "ONBOARDED",
  vendor,
  vendorWebsiteUrl: site,
  vendorTrustUrl: trust,
});

describe("groupLegacySystems", () => {
  it("groups by normalized name and shows the most common spelling", () => {
    const { groups, systemCount } = groupLegacySystems([sys("a", "Acme Corp."), sys("b", "ACME corp"), sys("c", "Acme Corp."), sys("d", "Zeta AB")], []);
    expect(systemCount).toBe(4);
    expect(groups.map((g) => [g.name, g.systems.length])).toEqual([["Acme Corp.", 3], ["Zeta AB", 1]]);
    expect(groups[0].spellings).toEqual([{ name: "Acme Corp.", count: 2 }, { name: "ACME corp", count: 1 }]);
  });

  it("on a count tie prefers the spelling with more capitals over all lowercase", () => {
    const { groups } = groupLegacySystems([sys("a", "atlassian"), sys("b", "Atlassian")], []);
    expect(groups[0].name).toBe("Atlassian");
  });

  it("reports URL conflicts but not case or trailing-slash differences", () => {
    const same = groupLegacySystems([sys("a", "Acme", "https://acme.example/"), sys("b", "Acme", "HTTPS://acme.example")], []).groups[0];
    expect(same.websiteConflict).toBe(false);
    expect(same.websiteUrls).toHaveLength(1);
    const conflict = groupLegacySystems([sys("a", "Acme", "https://acme.example", "https://t.example"), sys("b", "Acme", "https://acme.eu", null)], []).groups[0];
    expect(conflict.websiteConflict).toBe(true);
    expect(conflict.websiteUrls).toEqual(["https://acme.eu", "https://acme.example"]);
    expect(conflict.trustConflict).toBe(false);
  });

  it("treats a path or query that differs only in case as a conflict, a host or scheme as not", () => {
    const path = groupLegacySystems([sys("a", "Acme", null, "https://acme.example/Security"), sys("b", "Acme", null, "https://acme.example/security")], []).groups[0];
    expect(path.trustConflict).toBe(true);
    const host = groupLegacySystems([sys("a", "Acme", null, "HTTPS://Acme.Example/Security"), sys("b", "Acme", null, "https://acme.example/Security")], []).groups[0];
    expect(host.trustConflict).toBe(false);
    const bare = groupLegacySystems([sys("a", "Acme", "https://acme.example/"), sys("b", "Acme", "https://acme.example")], []).groups[0];
    expect(bare.websiteConflict).toBe(false);
    const raw = groupLegacySystems([sys("a", "Acme", "not a url"), sys("b", "Acme", "Not A Url")], []).groups[0];
    expect(raw.websiteConflict).toBe(true);
  });

  it("marks a closed System and counts only the others as linkable", () => {
    const r = groupLegacySystems([{ ...sys("a", "Acme"), closed: true }, sys("b", "Acme")], []);
    expect([r.systemCount, r.linkableCount]).toEqual([2, 1]);
  });

  it("hints spelling variants between groups and likely existing Vendors, retired flagged", () => {
    const { groups } = groupLegacySystems(
      [sys("a", "Atlassian"), sys("b", "Atlasian"), sys("c", "Unrelated")],
      [{ id: "v1", name: "Atlassian", websiteUrl: null, retired: true }, { id: "v2", name: "Other", websiteUrl: null, retired: false }],
    );
    const a = groups.find((g) => g.name === "Atlassian")!;
    expect(a.similarGroups.map((s) => s.name)).toEqual(["Atlasian"]);
    expect(a.likelyVendors).toMatchObject([{ id: "v1", retired: true, match: "same" }]);
    expect(groups.find((g) => g.name === "Unrelated")!.similarGroups).toEqual([]);
  });

  it("returns nothing for no Systems and skips blank legacy names", () => {
    expect(groupLegacySystems([], [])).toEqual({ groups: [], systemCount: 0, linkableCount: 0 });
    expect(groupLegacySystems([sys("a", "   ")], []).groups).toEqual([]);
  });
});
