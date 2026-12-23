import { describe, expect, it } from "vitest";
import { affectedControlIds, compareFrameworkVersions, type ComparedMapping, type ComparedRequirement } from "@/lib/regulatory-change-comparison";

/** The version comparison (#631): Requirements by code, Control Mappings by Requirement code and Control. */

const mapping = (code: string, extra: Partial<ComparedMapping> = {}): ComparedMapping => ({
  control: { id: `id-${code}`, code, title: code },
  coverage: "FULL",
  relationshipOverride: null,
  rationale: null,
  ...extra,
});
const requirement = (code: string, mappings: ComparedMapping[] = [], extra: Partial<ComparedRequirement> = {}): ComparedRequirement => ({
  code,
  title: `Title ${code}`,
  text: "Text",
  section: "S",
  mappings,
  ...extra,
});

describe("compareFrameworkVersions", () => {
  it("finds added, removed and revised Requirements, saying which fields changed, in code order", () => {
    const before = [requirement("R10"), requirement("R2"), requirement("R3"), requirement("R4")];
    const after = [requirement("R11"), requirement("R9"), requirement("R3", [], { text: "New", section: "T" }), requirement("R2")];
    const { requirements } = compareFrameworkVersions(before, after);
    expect(requirements.added.map((r) => r.code)).toEqual(["R9", "R11"]);
    expect(requirements.removed.map((r) => r.code)).toEqual(["R4", "R10"]);
    expect(requirements.revised).toEqual([expect.objectContaining({ code: "R3", changed: ["text", "section"] })]);
    expect(requirements.revised[0].before.text).toBe("Text");
    expect(requirements.revised[0].after.text).toBe("New");
  });

  it("shows a renumbered Requirement as removed plus added, its mappings too", () => {
    const result = compareFrameworkVersions([requirement("R1", [mapping("C1")])], [requirement("R2", [mapping("C1")])]);
    expect(result.requirements.added.map((r) => r.code)).toEqual(["R2"]);
    expect(result.requirements.removed.map((r) => r.code)).toEqual(["R1"]);
    expect(result.requirements.revised).toEqual([]);
    expect(result.mappings.added.map((m) => m.requirementCode)).toEqual(["R2"]);
    expect(result.mappings.removed.map((m) => m.requirementCode)).toEqual(["R1"]);
  });

  it("finds added, removed and revised mappings by Coverage, relationship and rationale", () => {
    const before = [requirement("R1", [mapping("C1"), mapping("C2"), mapping("C3", { rationale: "a" }), mapping("C4"), mapping("C5", { rationale: "  " })])];
    const after = [
      requirement("R1", [
        mapping("C2", { coverage: "PARTIAL" }),
        mapping("C3", { rationale: "b" }),
        // The default of Full coverage chosen explicitly is not a change.
        mapping("C4", { relationshipOverride: "SUPERSET_OF" }),
        mapping("C5", { rationale: null }),
        mapping("C6"),
      ]),
    ];
    const { mappings } = compareFrameworkVersions(before, after);
    expect(mappings.added.map((m) => m.control.code)).toEqual(["C6"]);
    expect(mappings.removed.map((m) => m.control.code)).toEqual(["C1"]);
    expect(mappings.revised.map((m) => [m.control.code, m.changed])).toEqual([
      ["C2", ["coverage", "relationship"]],
      ["C3", ["rationale"]],
    ]);
  });

  it("affects the Controls with a changed mapping and those on a changed Requirement, not the others", () => {
    const before = [requirement("R1", [mapping("SAME")]), requirement("R2", [mapping("ON-REVISED")]), requirement("R3", [mapping("ON-REMOVED")])];
    const after = [requirement("R1", [mapping("SAME"), mapping("MAPPED")]), requirement("R2", [mapping("ON-REVISED")], { title: "New" }), requirement("R4", [mapping("ON-ADDED")])];
    expect([...affectedControlIds(compareFrameworkVersions(before, after), before, after)].sort()).toEqual(["id-MAPPED", "id-ON-ADDED", "id-ON-REMOVED", "id-ON-REVISED"]);
  });
});
