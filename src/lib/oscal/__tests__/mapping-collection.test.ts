// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildFrameworkCatalog } from "@/lib/oscal/framework-catalog";
import { buildMappingCollection, MAPPING_SOURCE_HREF, MAPPING_TARGET_HREF, type MappingCollectionInput } from "@/lib/oscal/mapping-collection";
import { buildOscalPackage, type OscalSnapshot } from "@/lib/oscal/package-builder";
import { controlId, documentId, oscalUuid } from "@/lib/oscal/ids";
import { defaultRelationship, effectiveRelationship } from "@/lib/mapping-relationship";
import { collectionDigest, isReviewed, mappingDigest, signOffStatus, type ReviewableMapping } from "@/lib/mapping-review";
import { validateMappingCollection } from "@/lib/oscal/validate";
import { allowedValueErrors } from "@/lib/oscal/allowed-values";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;
const NOW = new Date("2026-11-28T10:00:00Z");
let n = 0;
const fresh = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

const FRAMEWORK = { id: "fw-secret-id", name: "Test Act", version: "2026" };
const CONTROLS = [
  { id: "c1", code: "SEC-1", title: "One", description: "d" },
  { id: "c2", code: "SEC-2 b", title: "Two", description: "d" },
  { id: "c3", code: "SEC-3", title: "Three", description: "d" },
];
const REQUIREMENTS = [
  { code: "A.1", section: "A", title: "First", text: "" },
  { code: "A.2 (x)", section: "A", title: "Second", text: "" },
];

const sourceCatalog = () =>
  buildOscalPackage(
    {
      system: { id: "s", name: "S", description: null, status: "ONBOARDED", informationTypes: [], deploymentFacets: [], dataLocation: null, integrityImpactLevel: null, availabilityImpactLevel: null, owner: { id: "u1", name: "O" }, businessSystemOwner: null },
      exportedBy: { id: "u1", name: "O" },
      controls: CONTROLS.map((c) => ({ ...c, applicability: "PER_SYSTEM" as const })),
      applicableControlIds: ["c1"],
      assessments: [],
      organizationImplementations: [],
      providers: [],
      providerSources: [],
      assessmentRisks: [],
    } as OscalSnapshot,
    NOW,
    fresh,
  ).catalog;
const targetCatalog = () => buildFrameworkCatalog({ ...FRAMEWORK, licensing: "PARAPHRASE_ONLY", requirements: REQUIREMENTS }, NOW, fresh);

const mapping = (id: string, requirementCode: string, controlCode: string, over: Partial<ReviewableMapping> = {}, reviewed = true): ReviewableMapping => {
  const base = { id, requirementCode, controlCode, coverage: "FULL" as const, relationshipOverride: null, rationale: null, ...over };
  return { ...base, reviewedDigest: reviewed ? mappingDigest(base) : null };
};
const OWNER = { id: "owner-secret-id", name: "Ann Owner" };
const input = (mappings: ReviewableMapping[], over: Partial<MappingCollectionInput> = {}): MappingCollectionInput => ({
  framework: FRAMEWORK,
  mappings,
  signOff: { at: NOW, by: OWNER, current: true },
  ...over,
});
const build = (i: MappingCollectionInput) => buildMappingCollection(i, NOW, fresh) as Doc;
const validate = (doc: unknown) => validateMappingCollection(doc, { source: sourceCatalog(), target: targetCatalog() });
const root = (doc: Doc) => doc["mapping-collection"];

describe("relationship default and override (#472)", () => {
  it("a Full mapping defaults to superset-of and a Partial one to intersects-with; an override wins", () => {
    expect(defaultRelationship("FULL")).toBe("SUPERSET_OF");
    expect(defaultRelationship("PARTIAL")).toBe("INTERSECTS_WITH");
    expect(effectiveRelationship({ coverage: "FULL", relationshipOverride: null })).toBe("SUPERSET_OF");
    expect(effectiveRelationship({ coverage: "FULL", relationshipOverride: "EQUAL_TO" })).toBe("EQUAL_TO");
    expect(effectiveRelationship({ coverage: "PARTIAL", relationshipOverride: null })).toBe("INTERSECTS_WITH");
  });
});

describe("review fingerprints", () => {
  it("a mapping is reviewed only while it says what was signed off", () => {
    const m = mapping("m1", "A.1", "SEC-1");
    expect(isReviewed(m)).toBe(true);
    expect(isReviewed({ ...m, coverage: "PARTIAL" })).toBe(false);
    expect(isReviewed({ ...m, relationshipOverride: "EQUAL_TO" })).toBe(false);
    expect(isReviewed({ ...m, rationale: "now with a reason" })).toBe(false);
    expect(isReviewed({ ...m, requirementCode: "A.9" })).toBe(false);
    expect(isReviewed({ ...m, reviewedDigest: null })).toBe(false);
    // an override that equals the default says nothing different
    expect(isReviewed({ ...m, relationshipOverride: "SUPERSET_OF" })).toBe(true);
  });

  it("the collection is current, changed (a mapping added, changed or removed) or never signed off", () => {
    const a = mapping("m1", "A.1", "SEC-1");
    const b = mapping("m2", "A.2 (x)", "SEC-3");
    const signed = { mappingsSignedOffAt: NOW, mappingsSignedOffDigest: collectionDigest([a, b]) };
    expect(signOffStatus(signed, [a, b])).toBe("current");
    expect(signOffStatus(signed, [b, a])).toBe("current");
    expect(signOffStatus(signed, [a])).toBe("changed");
    expect(signOffStatus(signed, [a, b, mapping("m3", "A.1", "SEC-3", {}, false)])).toBe("changed");
    expect(signOffStatus(signed, [{ ...a, coverage: "PARTIAL" }, b])).toBe("changed");
    expect(signOffStatus({ mappingsSignedOffAt: null, mappingsSignedOffDigest: null }, [a, b])).toBe("none");
  });
});

describe("buildMappingCollection (#472)", () => {
  it("exports only the reviewed mappings, validates with no errors, and every id resolves in both catalogs", () => {
    const doc = build(input([mapping("m1", "A.1", "SEC-1"), mapping("m2", "A.2 (x)", "SEC-2 b", { coverage: "PARTIAL", rationale: "Covers the policy half" }), mapping("m3", "A.2 (x)", "SEC-3", {}, false)]));
    expect(validate(doc)).toEqual([]);
    const maps = root(doc).mappings[0].maps as Doc[];
    expect(maps).toHaveLength(2);
    expect(maps.map((m) => [m.sources[0]["id-ref"], m.targets[0]["id-ref"]])).toEqual([
      [controlId("SEC-1"), controlId("A.1")],
      [controlId("SEC-2 b"), controlId("A.2 (x)")],
    ]);
    expect(JSON.stringify(doc)).not.toContain(controlId("SEC-3"));
    expect(root(doc).provenance.props).toContainEqual(expect.objectContaining({ name: "mappings-not-reviewed", value: "1" }));
    expect(root(doc).provenance.status).toBe("not-complete");
  });

  it("gives Full superset-of with target-coverage 1, Partial intersects-with with an arbitrary 0.5, and an override its own token", () => {
    const doc = build(input([mapping("m1", "A.1", "SEC-1"), mapping("m2", "A.2 (x)", "SEC-2 b", { coverage: "PARTIAL" }), mapping("m3", "A.2 (x)", "SEC-3", { relationshipOverride: "EQUIVALENT_TO" })]));
    expect(validate(doc)).toEqual([]);
    const [full, partial, overridden] = root(doc).mappings[0].maps as Doc[];
    expect([full.relationship, full.coverage]).toEqual(["superset-of", { "target-coverage": 1 }]);
    expect([partial.relationship, partial.coverage]).toEqual(["intersects-with", { "generation-method": "arbitrary", "target-coverage": 0.5 }]);
    expect(overridden.relationship).toBe("equivalent-to");
    expect(overridden.props).toContainEqual(expect.objectContaining({ name: "relationship-source", value: "override" }));
    expect(full.props).toContainEqual(expect.objectContaining({ name: "relationship-source", value: "default" }));
  });

  it("carries the rationale as remarks and is complete only when signed off, current and nothing is left out", () => {
    const m = mapping("m1", "A.1", "SEC-1", { rationale: "  Why  " });
    const complete = build(input([m]));
    expect(root(complete).mappings[0].maps[0].remarks).toBe("Why");
    expect(root(complete).provenance.status).toBe("complete");
    expect(root(complete).mappings[0].status).toBe("complete");
    const changed = build(input([m], { signOff: { at: NOW, by: OWNER, current: false } }));
    expect(root(changed).provenance.status).toBe("not-complete");
    expect(root(changed).provenance.props).toContainEqual(expect.objectContaining({ name: "sign-off", value: "changed-since-sign-off" }));
    expect(validate(changed)).toEqual([]);
  });

  it("names the Framework Owner as a party, and omits it when the signer is gone", () => {
    const doc = build(input([mapping("m1", "A.1", "SEC-1")]));
    expect(root(doc).metadata.parties).toEqual([{ uuid: oscalUuid("User", OWNER.id), type: "person", name: "Ann Owner" }]);
    expect(root(doc).provenance["responsible-parties"][0]["party-uuids"]).toEqual([oscalUuid("User", OWNER.id)]);
    const gone = build(input([mapping("m1", "A.1", "SEC-1")], { signOff: { at: NOW, by: null, current: true } }));
    expect(root(gone).metadata.parties).toBeUndefined();
    expect(validate(gone)).toEqual([]);
  });

  it("is null when no mapping is reviewed", () => {
    expect(buildMappingCollection(input([mapping("m1", "A.1", "SEC-1", {}, false)]), NOW, fresh)).toBeNull();
    expect(buildMappingCollection(input([]), NOW, fresh)).toBeNull();
  });

  it("follows ADR 0017: a fresh root uuid, stable document id, mapping and entry uuids, and no record id", () => {
    const i = input([mapping("m1", "A.1", "SEC-1")]);
    const a = build(i);
    const b = build(i);
    expect(root(a).uuid).not.toBe(root(b).uuid);
    expect(root(a).metadata["document-ids"]).toEqual(root(b).metadata["document-ids"]);
    expect(root(a).metadata["document-ids"][0].identifier).toBe(documentId("mapping-collection", FRAMEWORK.id));
    expect(documentId("mapping-collection", "x")).not.toBe(documentId("framework-catalog", "x"));
    expect(root(a).mappings[0].uuid).toBe(root(b).mappings[0].uuid);
    expect(root(a).mappings[0].maps[0].uuid).toBe(oscalUuid("MappingEntry", "m1"));
    expect(JSON.stringify(a)).not.toContain(FRAMEWORK.id);
    expect(JSON.stringify(a)).not.toContain(OWNER.id);
    const resources = root(a).mappings[0];
    expect(resources["source-resource"].href).toBe(MAPPING_SOURCE_HREF);
    expect(resources["target-resource"].href).toBe(MAPPING_TARGET_HREF);
    expect(resources["source-resource"].props[0].value).toBe(documentId("catalog"));
    expect(resources["target-resource"].props[0].value).toBe(documentId("framework-catalog", FRAMEWORK.id));
  });
});

describe("validateMappingCollection (#472)", () => {
  const good = () => build(input([mapping("m1", "A.1", "SEC-1"), mapping("m2", "A.2 (x)", "SEC-3")]));

  it("reports a schema error for a missing required field and an unknown property, and stops there", () => {
    const doc = good();
    delete root(doc).provenance;
    root(doc).extra = 1;
    const errors = validate(doc);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every((e) => e.layer === "schema" && e.document === "mapping-collection")).toBe(true);
  });

  it("reports an id that is not in the source or the target catalog, with its path", () => {
    const doc = good();
    root(doc).mappings[0].maps[0].sources[0]["id-ref"] = "NOPE-1";
    root(doc).mappings[0].maps[1].targets[0]["id-ref"] = "A.99";
    const errors = validate(doc);
    expect(errors.map((e) => [e.layer, e.path])).toEqual([
      ["reference", "/mapping-collection/mappings/0/maps/0/sources/0/id-ref"],
      ["reference", "/mapping-collection/mappings/0/maps/1/targets/0/id-ref"],
    ]);
    expect(errors[0].message).toMatch(/not in the source catalog/);
    expect(errors[1].message).toMatch(/not in the target catalog/);
  });

  it("closes the relationship list for NIST's namespace, and not for the map's own", () => {
    const doc = good();
    root(doc).mappings[0].maps[0].relationship = "overlaps";
    const errors = validate(doc);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ layer: "allowed-values", path: "/mapping-collection/mappings/0/maps/0/relationship" });
    root(doc).mappings[0].maps[0].ns = "https://example.com/ns";
    expect(validate(doc)).toEqual([]);
    root(doc).mappings[0].maps[0].ns = undefined;
    root(doc).mappings[0].maps[0].relationship = "no-relationship";
    expect(validate(doc)).toEqual([]);
  });

  it("rejects a statement item, a wrong href, a profile, a reused uuid and an undefined party", () => {
    const doc = good();
    const mp = root(doc).mappings[0];
    mp.maps[0].sources[0].type = "statement";
    mp["source-resource"].href = "elsewhere.json";
    mp["target-resource"].type = "profile";
    mp.maps[1].uuid = mp.maps[0].uuid;
    root(doc).provenance["responsible-parties"][0]["party-uuids"] = ["11111111-1111-4111-8111-111111111111"];
    const messages = validate(doc).map((e) => e.message).join("\n");
    expect(messages).toMatch(/only control items are supported/);
    expect(messages).toMatch(/must be "catalog.json"/);
    expect(messages).toMatch(/must be a catalog/);
    expect(messages).toMatch(/used more than once/);
    expect(messages).toMatch(/party ".*" is not defined/);
  });

  it("reports an invalid enum value through the schema (method, matching-rationale, status, item type)", () => {
    const doc = good();
    root(doc).provenance.method = "robot";
    root(doc).mappings[0]["matching-rationale"] = "vibes";
    root(doc).mappings[0].status = "done";
    root(doc).mappings[0].maps[0].targets[0].type = "clause";
    expect(validate(doc).filter((e) => e.layer === "schema").length).toBeGreaterThanOrEqual(4);
  });

  it("checks metadata props like every other document", () => {
    const doc = good();
    root(doc).metadata.props.push({ name: "colour", value: "red" });
    const errors = allowedValueErrors("mapping-collection", doc);
    expect(errors).toHaveLength(1);
    expect(errors[0].path).toBe("/mapping-collection/metadata/props/5/name");
  });
});
