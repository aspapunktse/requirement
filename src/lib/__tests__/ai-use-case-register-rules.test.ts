import { describe, expect, it } from "vitest";
import { editImpact, laneCounts, laneOf, lanesFor, ownFirst, parseRegisterQuery, registerHref, tierCounts, type EditValues } from "@/lib/ai-use-case-register-rules";

const item = (reviewStatus: "PENDING_REVIEW" | "APPROVED" | "REJECTED", reviewCycle = 1, decidedCycle: number | null = null) => ({
  reviewStatus,
  reviewCycle,
  latestDecision: decidedCycle === null ? null : { cycle: decidedCycle },
});

describe("lanes (#656)", () => {
  it("puts each use case in exactly one lane", () => {
    expect(laneOf(item("PENDING_REVIEW"))).toBe("pending");
    // Changed while pending: a later cycle, but never decided.
    expect(laneOf(item("PENDING_REVIEW", 4))).toBe("pending");
    expect(laneOf(item("PENDING_REVIEW", 2, 1))).toBe("back");
    expect(laneOf(item("APPROVED", 2, 2))).toBe("approved");
    expect(laneOf(item("REJECTED", 1, 1))).toBe("rejected");
  });

  it("orders, counts and filters the lanes", () => {
    const items = [item("APPROVED", 1, 1), item("PENDING_REVIEW"), item("PENDING_REVIEW", 2, 1)];
    expect(laneCounts(items)).toEqual({ back: 1, pending: 1, rejected: 0, approved: 1 });
    expect(lanesFor(items, null).map((lane) => [lane.key, lane.items.length])).toEqual([["back", 1], ["pending", 1], ["rejected", 0], ["approved", 1]]);
    expect(lanesFor(items, "pending").map((lane) => lane.key)).toEqual(["pending"]);
    expect(tierCounts([{ riskTier: "HIGH" }, { riskTier: "HIGH" }, { riskTier: "MINIMAL" }])).toEqual({ MINIMAL: 1, LIMITED: 0, HIGH: 2, PROHIBITED: 0 });
  });

  it("lists the viewer's own Systems first, then by name", () => {
    const systems = [
      { ownerId: "x", name: "Alpha" },
      { ownerId: "me", name: "Zulu" },
      { ownerId: "me", name: "Beta" },
    ];
    expect(ownFirst(systems, "me").map((system) => system.name)).toEqual(["Beta", "Zulu", "Alpha"]);
  });
});

describe("the address (#656)", () => {
  it("reads known values and ignores the rest", () => {
    expect(parseRegisterQuery({ view: "system", state: "back", tier: "HIGH", system: "s1", selected: "u1" })).toEqual({ view: "system", state: "back", tier: "HIGH", system: "s1", selected: "u1" });
    expect(parseRegisterQuery({ view: "nope", state: "nope", tier: ["HIGH"], system: "" })).toEqual({ view: "register", state: null, tier: null, system: null, selected: null });
  });

  it("writes only what is set", () => {
    expect(registerHref({ view: "register", state: null, tier: null, selected: null })).toBe("/systems/ai-use-cases");
    expect(registerHref({ view: "system", system: "s 1", selected: "u1" })).toBe("/systems/ai-use-cases?view=system&system=s+1&selected=u1");
  });
});

describe("editImpact (#656)", () => {
  const before: EditValues = {
    name: "Bot",
    ownerId: "u1",
    intendedUse: "x",
    modelReference: "m1",
    dataCategories: ["HR", "Pay"],
    informationTypeIds: ["a", "b"],
    humanOversight: "y",
    riskTier: "LIMITED",
  };
  const impact = (change: Partial<EditValues>) => editImpact(before, { ...before, ...change });

  it("is nothing for an untouched form, and ignores surrounding spaces and type order", () => {
    expect(impact({})).toEqual({ material: [], logged: [] });
    expect(impact({ modelReference: " m1 ", informationTypeIds: ["b", "a"] })).toEqual({ material: [], logged: [] });
  });

  it("names the changes that start a new review", () => {
    expect(impact({ modelReference: "m2", dataCategories: ["HR"], informationTypeIds: ["a"], riskTier: "HIGH" }).material).toEqual(["model reference", "data categories", "Information Types", "risk tier"]);
  });

  it("only logs a reorder or case change of categories, and the other fields", () => {
    expect(impact({ dataCategories: ["pay", "HR"] })).toEqual({ material: [], logged: ["data category order or case"] });
    expect(impact({ name: "B", ownerId: "u2", intendedUse: "z", humanOversight: "w" })).toEqual({ material: [], logged: ["name", "owner", "intended use", "human oversight"] });
  });
});
