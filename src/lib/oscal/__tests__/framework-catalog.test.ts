// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildFrameworkCatalog, CATALOG_LICENSING_LEVEL, type FrameworkCatalogInput } from "@/lib/oscal/framework-catalog";
import { buildOscalPackage } from "@/lib/oscal/package-builder";
import { controlId, OSCAL_APP_NS } from "@/lib/oscal/ids";
import { allowedValueErrors, extensibleValueNotes } from "@/lib/oscal/allowed-values";
import { catalogControlIds, schemaErrors } from "@/lib/oscal/validate";

const NOW = new Date("2026-11-28T10:00:00Z");
const TEXT = "Verbatim Requirement text that a licensed standard must not leak";
const framework = (licensing: FrameworkCatalogInput["licensing"], id = "fw1"): FrameworkCatalogInput => ({
  id,
  name: "Test Standard",
  version: "2022",
  licensing,
  requirements: [
    { code: "A.5.2", section: "A.5 Organizational", title: "Roles", text: TEXT },
    { code: "A.5.1", section: "A.5 Organizational", title: "Policies", text: TEXT },
    { code: "A.8.1", section: "A.8 Technological", title: "Devices", text: TEXT },
    { code: "Art. 21(2)(h)", section: "", title: "No section", text: TEXT },
  ],
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const validate = (doc: any) => [...schemaErrors("catalog", doc), ...allowedValueErrors("catalog", doc), ...extensibleValueNotes("catalog", doc)];

describe("buildFrameworkCatalog (#471)", () => {
  it.each(["PARAPHRASE_ONLY", "QUOTABLE"] as const)("a %s Framework gives a catalog with zero errors and zero notes", (licensing) => {
    const doc = buildFrameworkCatalog(framework(licensing), NOW);
    expect(validate(doc)).toEqual([]);
    expect([...catalogControlIds(doc)].sort()).toEqual(["A.5.1", "A.5.2", "A.8.1", controlId("Art. 21(2)(h)")].sort());
  });

  it("an empty Framework is still a valid catalog", () => {
    expect(validate(buildFrameworkCatalog({ ...framework("QUOTABLE"), requirements: [] }, NOW))).toEqual([]);
  });

  it("puts sections in groups, the code as label, and name and version in metadata", () => {
    const { catalog } = buildFrameworkCatalog(framework("PARAPHRASE_ONLY"), NOW);
    expect(catalog.groups?.map((g) => [g.title, g.controls.map((c) => c.id)])).toEqual([
      ["A.5 Organizational", ["A.5.1", "A.5.2"]],
      ["A.8 Technological", ["A.8.1"]],
    ]);
    expect(catalog.controls?.[0].props).toEqual([{ name: "label", value: "Art. 21(2)(h)" }]);
    expect(catalog.metadata.title).toBe("Test Standard 2022");
    expect(catalog.metadata.version).toBe("2022");
    expect(catalog.metadata.props).toContainEqual({ name: "framework-name", ns: OSCAL_APP_NS, value: "Test Standard" });
  });

  it("PARAPHRASE_ONLY carries codes and titles only: no text, no parts, and the level is recorded", () => {
    const doc = buildFrameworkCatalog(framework("PARAPHRASE_ONLY"), NOW);
    const json = JSON.stringify(doc);
    expect(json).not.toContain(TEXT);
    expect(json).not.toContain('"parts"');
    expect(json).not.toContain("prose");
    expect(doc.catalog.metadata.props).toContainEqual({ name: "licensing", ns: OSCAL_APP_NS, value: "codes-and-titles" });
  });

  it("QUOTABLE carries the full text as a statement and records the level", () => {
    const doc = buildFrameworkCatalog(framework("QUOTABLE"), NOW);
    expect(JSON.stringify(doc).split(TEXT)).toHaveLength(5);
    expect(doc.catalog.groups?.[0].controls[0].parts).toEqual([{ id: "A.5.1_smt", name: "statement", prose: TEXT }]);
    expect(doc.catalog.metadata.props).toContainEqual({ name: "licensing", ns: OSCAL_APP_NS, value: "full-text" });
  });

  it("every licensing value has a recorded level", () => {
    expect(Object.keys(CATALOG_LICENSING_LEVEL).sort()).toEqual(["PARAPHRASE_ONLY", "QUOTABLE"]);
  });

  it("the uuid is fresh per generation; the document id is stable per Framework version and differs between versions (ADR 0017)", () => {
    const a1 = buildFrameworkCatalog(framework("QUOTABLE", "fwA"), NOW).catalog;
    const a2 = buildFrameworkCatalog(framework("QUOTABLE", "fwA"), new Date("2027-01-01T00:00:00Z")).catalog;
    const b = buildFrameworkCatalog(framework("QUOTABLE", "fwB"), NOW).catalog;
    expect(a1.uuid).not.toBe(a2.uuid);
    expect(a1.metadata["document-ids"]).toEqual(a2.metadata["document-ids"]);
    expect(a1.metadata["document-ids"][0].identifier).not.toBe(b.metadata["document-ids"][0].identifier);
    expect(JSON.stringify(a1)).not.toContain("fwA");
    expect(buildFrameworkCatalog(framework("QUOTABLE"), NOW, () => "00000000-0000-4000-8000-000000000009").catalog.uuid).toBe("00000000-0000-4000-8000-000000000009");
  });

  it("a section whose escaped id equals a control id still gets a unique group id", () => {
    const fw = framework("PARAPHRASE_ONLY");
    fw.requirements.push({ code: controlId("section X y"), section: "X y", title: "Clash", text: "" });
    const doc = buildFrameworkCatalog(fw, NOW);
    expect(validate(doc)).toEqual([]);
    const groupIds = (doc.catalog.groups ?? []).map((g) => g.id);
    const controlIds = [...catalogControlIds(doc)].filter((id) => !groupIds.includes(id));
    expect(controlIds).toHaveLength(5);
    expect(new Set(groupIds).size).toBe(groupIds.length);
  });

  it("leaves the Control Library catalog unchanged: flat controls from the Control Library, exactly as before", () => {
    const pkg = buildOscalPackage(
      {
        system: { id: "sys1", name: "S", description: null, status: "ONBOARDED", informationTypes: [], deploymentFacets: [], dataLocation: null, integrityImpactLevel: null, availabilityImpactLevel: null, owner: { id: "u1", name: "O" }, businessSystemOwner: null },
        exportedBy: { id: "u1", name: "O" },
        controls: [{ id: "c1", code: "A.1", title: "T", description: "D", applicability: "PER_SYSTEM" }],
        applicableControlIds: ["c1"],
        assessments: [],
        organizationImplementations: [],
        providers: [],
        providerSources: [],
        assessmentRisks: [],
      },
      NOW,
      () => "00000000-0000-4000-8000-000000000001",
    );
    const { catalog } = pkg.catalog;
    expect(Object.keys(catalog).sort()).toEqual(["controls", "metadata", "uuid"]);
    expect(catalog.controls).toEqual([{ id: "A.1", title: "T", props: [{ name: "label", value: "A.1" }], parts: [{ id: "A.1_smt", name: "statement", prose: "D" }] }]);
    expect(JSON.stringify(catalog.metadata)).not.toContain("licensing");
    expect(catalog.metadata["document-ids"]).toHaveLength(1);
  });
});
