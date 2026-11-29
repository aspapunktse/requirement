import { describe, expect, it } from "vitest";
import { CONTROL_DEFINITION_FIELDS, REQUIREMENT_DEFINITION_FIELDS, diffDefinition, toRevisionView } from "../definition-fields";

describe("diffDefinition (#46)", () => {
  const before = { title: "A", description: "B", question: null, intent: "I", examples: ["x", "y"] };

  it("lists only the definition fields whose value changed, with their earlier values", () => {
    expect(diffDefinition(CONTROL_DEFINITION_FIELDS, before, { title: "A2", description: "B", examples: ["x", "z"] })).toEqual({
      changed: ["title", "examples"],
      previous: { title: "A", examples: ["x", "y"] },
    });
  });

  it("treats an unset field, an identical value and fields outside the definition as no change", () => {
    expect(diffDefinition(CONTROL_DEFINITION_FIELDS, before, { title: "A", examples: ["x", "y"], intent: undefined, category: "Other" })).toEqual({ changed: [], previous: {} });
  });

  it("sees a cleared or newly set nullable field, and a reordered list, as a change", () => {
    expect(diffDefinition(CONTROL_DEFINITION_FIELDS, before, { intent: null, question: "Q?", examples: ["y", "x"] })).toEqual({
      changed: ["question", "intent", "examples"],
      previous: { question: null, intent: "I", examples: ["x", "y"] },
    });
  });

  it("covers a Requirement's title and text only", () => {
    expect(diffDefinition(REQUIREMENT_DEFINITION_FIELDS, { title: "T", text: "X" }, { title: "T", text: "Y", code: "1" })).toEqual({ changed: ["text"], previous: { text: "X" } });
  });
});

describe("toRevisionView", () => {
  it("makes the plain view, with no name for a deleted person", () => {
    const view = toRevisionView({ id: "r", kind: "COSMETIC", changedAt: new Date("2026-11-01T10:00:00Z"), previous: { title: "T" }, changedBy: null });
    expect(view).toEqual({ id: "r", kind: "COSMETIC", changedAt: "2026-11-01T10:00:00.000Z", changedByName: null, previous: { title: "T" } });
  });
});
