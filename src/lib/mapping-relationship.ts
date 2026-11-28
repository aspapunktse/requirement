/**
 * The OSCAL relationship of a Control Mapping (#472). Pure and client-safe: no database, no Node modules.
 *
 * OSCAL relationships are set-theoretic between the source (here the Control) and the target (the Requirement). The app's
 * Coverage decides the default and a person can override it (product owner, #472): a Full mapping is `superset-of` (the Control
 * does all the Requirement asks and perhaps more), a Partial one `intersects-with` (some overlap, content on each side the other
 * lacks). `no-relationship` is not offered: a mapping that says nothing relates is not a mapping.
 */
import type { ControlCoverage, MappingRelationship } from "@prisma/client";

export const MAPPING_RELATIONSHIPS = ["EQUIVALENT_TO", "EQUAL_TO", "SUBSET_OF", "SUPERSET_OF", "INTERSECTS_WITH"] as const satisfies readonly MappingRelationship[];

/** The OSCAL token of each relationship, as NIST's Metaschema spells it. */
export const RELATIONSHIP_TOKEN: Record<MappingRelationship, string> = {
  EQUIVALENT_TO: "equivalent-to",
  EQUAL_TO: "equal-to",
  SUBSET_OF: "subset-of",
  SUPERSET_OF: "superset-of",
  INTERSECTS_WITH: "intersects-with",
};

/** A phrase for the Control's side of the relationship, for the UI: "Control is a superset of the Requirement". */
export const RELATIONSHIP_LABEL: Record<MappingRelationship, string> = {
  EQUIVALENT_TO: "Equivalent to",
  EQUAL_TO: "Equal to",
  SUBSET_OF: "Subset of",
  SUPERSET_OF: "Superset of",
  INTERSECTS_WITH: "Intersects with",
};

/** The relationship a mapping has when nobody overrode it. */
export function defaultRelationship(coverage: ControlCoverage): MappingRelationship {
  return coverage === "FULL" ? "SUPERSET_OF" : "INTERSECTS_WITH";
}

/** The relationship a mapping has: the override if there is one, otherwise the default of its Coverage. */
export function effectiveRelationship(mapping: { coverage: ControlCoverage; relationshipOverride: MappingRelationship | null }): MappingRelationship {
  return mapping.relationshipOverride ?? defaultRelationship(mapping.coverage);
}

/**
 * Where a Framework's Mapping Collection stands:
 * - `none`: nobody has signed it off (every mapping is unreviewed);
 * - `current`: signed off, and no mapping added, changed (Coverage, relationship, rationale) or removed since;
 * - `changed`: signed off once, but the mappings differ from what was signed off. The mappings changed since are unreviewed and
 *   left out of the export until the Framework Owner signs the collection off again.
 */
export type SignOffStatus = "none" | "current" | "changed";
