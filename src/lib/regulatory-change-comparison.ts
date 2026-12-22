import type { ControlCoverage, MappingRelationship } from "@prisma/client";
import { effectiveRelationship } from "@/lib/mapping-relationship";

/**
 * Comparing two versions of a Framework (#631). Pure and client-safe. Requirements match by `code`, so a renumbered Requirement shows as
 * removed plus added. Control Mappings match by Requirement code and Control. Everything comes out in code order.
 */

export type ComparedMapping = {
  control: { id: string; code: string; title: string };
  coverage: ControlCoverage;
  relationshipOverride: MappingRelationship | null;
  rationale: string | null;
};
export type ComparedRequirement = { code: string; title: string; text: string; section: string; mappings: ComparedMapping[] };

type RequirementText = { code: string; title: string; text: string; section: string };
type MappingValue = { coverage: ControlCoverage; relationship: MappingRelationship; rationale: string };

export const REQUIREMENT_FIELDS = ["title", "text", "section"] as const;
export type RequirementField = (typeof REQUIREMENT_FIELDS)[number];
export const MAPPING_FIELDS = ["coverage", "relationship", "rationale"] as const;
export type MappingField = (typeof MAPPING_FIELDS)[number];

export type MappingRef = { requirementCode: string; control: ComparedMapping["control"] };

export type FrameworkComparison = {
  requirements: {
    added: RequirementText[];
    removed: RequirementText[];
    revised: { code: string; changed: RequirementField[]; before: RequirementText; after: RequirementText }[];
  };
  mappings: {
    added: (MappingRef & MappingValue)[];
    removed: (MappingRef & MappingValue)[];
    revised: (MappingRef & { changed: MappingField[]; before: MappingValue; after: MappingValue })[];
  };
};

const byCode = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);

const textOf = ({ code, title, text, section }: ComparedRequirement): RequirementText => ({ code, title, text, section });

const valueOf = (mapping: ComparedMapping): MappingValue => ({
  coverage: mapping.coverage,
  relationship: effectiveRelationship(mapping),
  rationale: (mapping.rationale ?? "").trim(),
});

function mappingsByKey(requirements: ComparedRequirement[]) {
  return new Map(
    requirements.flatMap((requirement) =>
      requirement.mappings.map((mapping) => [JSON.stringify([requirement.code, mapping.control.id]), { requirementCode: requirement.code, mapping }] as const),
    ),
  );
}

const byMapping = (a: MappingRef, b: MappingRef) => byCode(a.requirementCode, b.requirementCode) || byCode(a.control.code, b.control.code);

export function compareFrameworkVersions(before: ComparedRequirement[], after: ComparedRequirement[]): FrameworkComparison {
  const old = new Map(before.map((requirement) => [requirement.code, requirement]));
  const next = new Map(after.map((requirement) => [requirement.code, requirement]));
  const requirements: FrameworkComparison["requirements"] = {
    added: after.filter((r) => !old.has(r.code)).map(textOf),
    removed: before.filter((r) => !next.has(r.code)).map(textOf),
    revised: after.flatMap((requirement) => {
      const previous = old.get(requirement.code);
      if (!previous) return [];
      const changed = REQUIREMENT_FIELDS.filter((field) => previous[field] !== requirement[field]);
      return changed.length === 0 ? [] : [{ code: requirement.code, changed, before: textOf(previous), after: textOf(requirement) }];
    }),
  };
  requirements.added.sort((a, b) => byCode(a.code, b.code));
  requirements.removed.sort((a, b) => byCode(a.code, b.code));
  requirements.revised.sort((a, b) => byCode(a.code, b.code));

  const oldMappings = mappingsByKey(before);
  const newMappings = mappingsByKey(after);
  const only = (from: ReturnType<typeof mappingsByKey>, other: ReturnType<typeof mappingsByKey>) =>
    [...from]
      .filter(([key]) => !other.has(key))
      .map(([, { requirementCode, mapping }]) => ({ requirementCode, control: mapping.control, ...valueOf(mapping) }))
      .sort(byMapping);
  const revised = [...newMappings]
    .flatMap(([key, { requirementCode, mapping }]) => {
      const previous = oldMappings.get(key);
      if (!previous) return [];
      const from = valueOf(previous.mapping);
      const to = valueOf(mapping);
      const changed = MAPPING_FIELDS.filter((field) => from[field] !== to[field]);
      return changed.length === 0 ? [] : [{ requirementCode, control: mapping.control, changed, before: from, after: to }];
    })
    .sort(byMapping);

  return { requirements, mappings: { added: only(newMappings, oldMappings), removed: only(oldMappings, newMappings), revised } };
}

/**
 * The ids of the Controls a comparison affects: those with a changed mapping, and those mapped in either version to an added, removed or
 * revised Requirement.
 */
export function affectedControlIds(comparison: FrameworkComparison, before: ComparedRequirement[], after: ComparedRequirement[]): Set<string> {
  const { requirements, mappings } = comparison;
  const changedCodes = new Set([...requirements.added, ...requirements.removed, ...requirements.revised].map((r) => r.code));
  return new Set([
    ...[...mappings.added, ...mappings.removed, ...mappings.revised].map((mapping) => mapping.control.id),
    ...[...before, ...after].filter((r) => changedCodes.has(r.code)).flatMap((r) => r.mappings.map((mapping) => mapping.control.id)),
  ]);
}
