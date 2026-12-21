import { describe, expect, it } from "vitest";
import { RISK_TIERS, RISK_TIER_LABELS, useCaseCreateSchema, useCaseUpdateSchema } from "../ai-use-case-rules";

const valid = { systemId: "s1", name: " Chatbot ", ownerId: "u1", intendedUse: "Answer questions", modelReference: "Model v1", humanOversight: "A person reviews", riskTier: "LIMITED" };

describe("the AI Use Case schemas (#654)", () => {
  it("accepts a complete create, trims the text and defaults the two lists to empty", () => {
    const parsed = useCaseCreateSchema.parse(valid);
    expect(parsed).toMatchObject({ name: "Chatbot", dataCategories: [], informationTypeIds: [] });
  });

  it("knows exactly the four EU AI Act tiers, each with a word", () => {
    expect(RISK_TIERS).toEqual(["MINIMAL", "LIMITED", "HIGH", "PROHIBITED"]);
    expect(RISK_TIERS.map((tier) => RISK_TIER_LABELS[tier])).toEqual(["Minimal", "Limited", "High", "Prohibited"]);
    for (const tier of RISK_TIERS) expect(useCaseCreateSchema.safeParse({ ...valid, riskTier: tier }).success).toBe(true);
    for (const tier of ["UNACCEPTABLE", "high", "", null, 3]) expect(useCaseCreateSchema.safeParse({ ...valid, riskTier: tier }).success).toBe(false);
  });

  it.each([
    ["a missing field", { name: undefined }],
    ["a blank field", { intendedUse: "  " }],
    ["a too long name", { name: "x".repeat(201) }],
    ["a too long model reference", { modelReference: "x".repeat(301) }],
    ["a repeated data category ignoring case", { dataCategories: ["HR", "hr"] }],
    ["a blank data category", { dataCategories: [" "] }],
    ["more than 30 data categories", { dataCategories: Array.from({ length: 31 }, (_, i) => `c${i}`) }],
    ["a repeated Information Type", { informationTypeIds: ["a", "a"] }],
    ["an unknown field", { reviewStatus: "APPROVED" }],
  ])("refuses a create with %s", (_label, extra) => {
    expect(useCaseCreateSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
  });

  it("refuses an update that changes nothing, names the System or sets the review status, and accepts any one field", () => {
    expect(useCaseUpdateSchema.safeParse({}).success).toBe(false);
    expect(useCaseUpdateSchema.safeParse({ systemId: "s2" }).success).toBe(false);
    expect(useCaseUpdateSchema.safeParse({ reviewStatus: "APPROVED" }).success).toBe(false);
    expect(useCaseUpdateSchema.safeParse({ riskTier: "HIGH" }).success).toBe(true);
    expect(useCaseUpdateSchema.safeParse({ informationTypeIds: [] }).success).toBe(true);
    expect(useCaseUpdateSchema.safeParse({ riskTier: "nope" }).success).toBe(false);
  });
});
