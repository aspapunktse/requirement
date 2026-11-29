// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { prisma } from "@/lib/prisma";
import { getSystemAssessments } from "@/lib/control-assessments";
import { withEffectiveScope, EFFECTIVE_SCOPE_SELECT } from "@/lib/effective-framework-scope";
import { cleanupFixtureRequirements, mapControlsToFramework } from "@/test/framework-fixtures";
import { setupProviderFixtures } from "@/test/provider-fixtures";
import {
  controlId,
  isProviderComponentDefinitionFile,
  ORGANIZATION_COMPONENT_DEFINITION_FILE,
  oscalUuid,
  providerComponentDefinitionFile,
} from "@/lib/oscal/ids";
import {
  buildOscalPackage,
  loadOscalPackage,
  organizationDefinitionUuid,
  organizationProvidedUuid,
  providedDefinitionUuid,
  responsibilityDefinitionUuid,
  providedUuid,
  responsibilityUuid,
  type OscalPackage,
  type OscalSnapshot,
} from "@/lib/oscal/package-builder";
import { packageFileBytes } from "@/lib/oscal/package-zip";
import { createOscalRelease, releaseDocument } from "@/lib/oscal/releases";
import { compareReleases, parseRelease } from "@/lib/oscal/release-compare";
import { packageExtensibleValueNotes, schemaErrors, validateOscalPackage } from "@/lib/oscal/validate";

/**
 * Native inheritance (#469): the Organization's and each Provider's Component Definition, and the SSP's `inherited` / `satisfied`
 * pointing at them, against real Postgres (a fixture System inheriting one Full Offering, one Shared Offering and one Organization
 * Control) and on hand-built snapshots.
 */
type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("OSCAL Component Definitions and native inheritance (DB)", () => {
  const fx = setupProviderFixtures("#469 oscal");
  const shared = { id: "", code: "" };
  const ids = { system: "", provider: "", fullOffering: "", sharedOffering: "", organization: "" };
  let pkg: OscalPackage;
  let ssp: Doc;
  let pageRows: Awaited<ReturnType<typeof getSystemAssessments>>;
  let zip: Uint8Array;
  let zipFiles: Record<string, Uint8Array>;
  let manifestNames: string[];

  async function removeFixtures() {
    await prisma.oscalRelease.deleteMany({ where: { systemId: ids.system } });
    await cleanupFixtureRequirements();
    await prisma.system.deleteMany({ where: { id: { in: [ids.system, ids.provider] } } });
    if (shared.id) await prisma.control.deleteMany({ where: { id: shared.id } });
  }

  const requirementOf = (code: string) => {
    const r = ssp["control-implementation"]["implemented-requirements"].find((x: Doc) => x["control-id"] === controlId(code));
    expect(r, code).toBeDefined();
    return r as Doc;
  };
  const providerUuid = () => oscalUuid("System", ids.provider);

  beforeAll(async () => {
    const c = await prisma.control.create({
      data: {
        code: `TEST-469-shared-${fx.suffix}`,
        title: "Test 469 shared",
        description: "d",
        category: "Test",
        applicability: "PER_SYSTEM",
        mandatory: true,
        question: "Does it?",
        deploymentFacets: { connect: { id: fx.facets.live } },
      },
    });
    shared.id = c.id;
    shared.code = c.code;
    await mapControlsToFramework(fx.frameworkId, [c.id]);

    ids.provider = await fx.makeSystem({ isProvider: true, name: `Test 469 Provider ${fx.suffix}` });
    ids.system = await fx.makeSystem({ name: `Test 469 System ${fx.suffix}` });
    await fx.depend(ids.system, ids.provider);

    // One Full Offering (the Provider has Fulfilled it) and one Shared (Provider's half done, the System's own half done too).
    ids.fullOffering = (await fx.offer(ids.provider, fx.controls.perSystem.id, "FULL")).id;
    await fx.assess(ids.provider, fx.controls.perSystem.id, "FULFILLED");
    ids.sharedOffering = (await fx.offer(ids.provider, shared.id, "SHARED", "Configure the tenant yourself.")).id;
    await fx.assess(ids.provider, shared.id, "FULFILLED");
    await fx.assess(ids.system, shared.id, "FULFILLED");
    // One Organization Control, Fulfilled by the Organization.
    ids.organization = (await prisma.organizationControlImplementation.create({ data: { controlId: fx.controls.both.id, status: "FULFILLED", description: "The Organization enforces it centrally." } })).id;

    try {
      const loaded = await loadOscalPackage(ids.system, { id: fx.users.owner, role: "SYSTEM_OWNER" });
      if (loaded.kind !== "ok") throw new Error(`package: ${loaded.kind}`);
      pkg = loaded.pkg;
      ssp = pkg.ssp["system-security-plan"];
      const row = await prisma.system.findUniqueOrThrow({ where: { id: ids.system }, include: { deploymentFacets: true, ...EFFECTIVE_SCOPE_SELECT } });
      pageRows = await getSystemAssessments(withEffectiveScope(row));
      const made = await createOscalRelease({ systemId: ids.system, actorId: fx.users.owner, trigger: "MANUAL" });
      if (made.kind !== "ok") throw new Error("release");
      const stored = await prisma.oscalRelease.findUniqueOrThrow({ where: { id: made.release.id } });
      zip = new Uint8Array(stored.data);
      zipFiles = unzipSync(zip);
      manifestNames = (stored.manifest as { files: { name: string }[] }).files.map((f) => f.name);
    } finally {
      await removeFixtures();
    }
  }, 60_000);

  afterAll(removeFixtures);

  it("produces inherited and satisfied entries that resolve in the package, with zero validation errors", () => {
    expect(validateOscalPackage(pkg)).toEqual([]);
    expect(packageExtensibleValueNotes(pkg)).toEqual([]);

    const full = requirementOf(fx.controls.perSystem.code)["by-components"][0] as Doc;
    expect(full["component-uuid"]).toBe(providerUuid());
    expect(full.inherited).toHaveLength(1);
    expect(full.inherited[0]["provided-uuid"]).toBe(providedUuid(ids.fullOffering));
    // The inherited item is an export.provided item of the Provider's by-component, not a Component Definition item.
    expect(full.export.provided.map((p: Doc) => p.uuid)).toEqual([providedUuid(ids.fullOffering)]);
    expect(full.export.responsibilities).toBeUndefined();

    const bs = requirementOf(shared.code)["by-components"] as Doc[];
    const providerPart = bs.find((b) => b["component-uuid"] === providerUuid())!;
    const ownPart = bs.find((b) => b["component-uuid"] === oscalUuid("System", ids.system))!;
    expect(providerPart.inherited[0]["provided-uuid"]).toBe(providedUuid(ids.sharedOffering));
    expect(providerPart.export.provided[0].uuid).toBe(providedUuid(ids.sharedOffering));
    expect(providerPart.export.responsibilities).toEqual([
      expect.objectContaining({ uuid: responsibilityUuid(ids.sharedOffering), "provided-uuid": providedUuid(ids.sharedOffering), description: "Configure the tenant yourself." }),
    ]);
    expect(ownPart.satisfied).toHaveLength(1);
    expect(ownPart.satisfied[0]["responsibility-uuid"]).toBe(responsibilityUuid(ids.sharedOffering));

    const organization = requirementOf(fx.controls.both.code)["by-components"][0] as Doc;
    expect(organization["component-uuid"]).toBe(oscalUuid("Organization", "organization"));
    expect(organization.inherited[0]["provided-uuid"]).toBe(organizationProvidedUuid(ids.organization));
    expect(organization.export.provided[0].uuid).toBe(organizationProvidedUuid(ids.organization));

    // The uuids resolve in the Component Definitions of the package.
    const provider = pkg.providerComponentDefinitions!.find((p) => p.file === providerComponentDefinitionFile(providerUuid()))!.document as Doc;
    const requirements = provider["component-definition"].components[0]["control-implementations"][0]["implemented-requirements"] as Doc[];
    expect(requirements.map((r) => r.uuid).sort()).toEqual([providedDefinitionUuid(ids.fullOffering), providedDefinitionUuid(ids.sharedOffering)].sort());
    const sharedRequirement = requirements.find((r) => r.uuid === providedDefinitionUuid(ids.sharedOffering))!;
    expect(sharedRequirement.statements).toEqual([
      { "statement-id": `${controlId(shared.code)}_smt`, uuid: responsibilityDefinitionUuid(ids.sharedOffering), description: "Configure the tenant yourself." },
    ]);
    expect(requirements.find((r) => r.uuid === providedDefinitionUuid(ids.fullOffering))!.statements).toBeUndefined();
    const org = (pkg.organizationComponentDefinition as Doc)["component-definition"].components[0];
    expect(org.type).toBe("policy");
    expect(org["control-implementations"][0]["implemented-requirements"].map((r: Doc) => r.uuid)).toContain(organizationDefinitionUuid(ids.organization));
  });

  it("validates each Component Definition against NIST's v1.2.3 component-definition schema", () => {
    expect(schemaErrors("component-definition", pkg.organizationComponentDefinition)).toEqual([]);
    for (const p of pkg.providerComponentDefinitions!) expect(schemaErrors("component-definition", p.document)).toEqual([]);
  });

  it("shows the Offering's text in the Provider's half instead of the placeholder", () => {
    const full = requirementOf(fx.controls.perSystem.code)["by-components"][0] as Doc;
    expect(full.description).toMatch(/Full Offering/);
    const providerPart = requirementOf(shared.code)["by-components"].find((b: Doc) => b["component-uuid"] === providerUuid()) as Doc;
    expect(providerPart.description).toMatch(/Customer responsibility: Configure the tenant yourself\./);
    expect(JSON.stringify(ssp)).not.toContain("customer-half");
    expect(JSON.stringify(ssp)).not.toContain("offering-type");
    expect(JSON.stringify(ssp)).not.toContain("provider-half-missing");
  });

  it("leaves every effective status as the System page has it", () => {
    for (const { control, effective } of pageRows) {
      const r = ssp["control-implementation"]["implemented-requirements"].find((x: Doc) => x["control-id"] === controlId(control.code));
      expect(r.props.find((p: Doc) => p.name === "effective-status").value, control.code).toBe(effective.status);
    }
    const status = (code: string) => requirementOf(code).props.find((p: Doc) => p.name === "effective-status").value;
    expect(status(fx.controls.perSystem.code)).toBe("FULFILLED");
    expect(status(shared.code)).toBe("FULFILLED");
    expect(status(fx.controls.both.code)).toBe("FULFILLED");
  });

  it("puts the Component Definitions in the zip and in a release, with a hash each, and serves them by name", () => {
    const names = [ORGANIZATION_COMPONENT_DEFINITION_FILE, providerComponentDefinitionFile(providerUuid())];
    for (const name of names) {
      expect(Object.keys(zipFiles)).toContain(name);
      expect(manifestNames).toContain(name);
      expect(isProviderComponentDefinitionFile(name) || name === ORGANIZATION_COMPONENT_DEFINITION_FILE).toBe(true);
      const bytes = releaseDocument(zip, name);
      expect(bytes, name).not.toBeNull();
      expect(Buffer.from(bytes!).equals(Buffer.from(zipFiles[name]))).toBe(true);
    }
    expect(Object.keys(packageFileBytes(pkg))).toEqual(expect.arrayContaining(names));
    // The release is a valid package: every file parses and validates.
    const doc = (name: string) => JSON.parse(strFromU8(zipFiles[name])) as Doc;
    expect(
      validateOscalPackage({
        catalog: doc("catalog.json"),
        profile: doc("profile.json"),
        ssp: doc("ssp.json"),
        organizationComponentDefinition: doc(ORGANIZATION_COMPONENT_DEFINITION_FILE),
        providerComponentDefinitions: [{ file: names[1], document: doc(names[1]) }],
      }),
    ).toEqual([]);
  });

  it("keeps the release comparison working with the new documents", () => {
    const createdAt = new Date("2026-11-28T10:00:00Z");
    const parsed = parseRelease({ number: 1, createdAt, zip });
    expect(parsed.ssp).not.toBeNull();
    const comparison = compareReleases(ids.system, parsed, { ...parsed, number: 2, createdAt: new Date("2026-11-29T10:00:00Z") }, []);
    expect(comparison.total).toBe(0);
  });

  it("names no record id in any Component Definition", () => {
    const text = JSON.stringify([pkg.organizationComponentDefinition, pkg.providerComponentDefinitions]);
    for (const id of [ids.provider, ids.fullOffering, ids.sharedOffering, ids.organization, ids.system]) expect(text).not.toContain(id);
  });
});

describe("Component Definitions: hand-built snapshots (pure)", () => {
  const snapshot = (over: Partial<OscalSnapshot> = {}): OscalSnapshot => ({
    system: { id: "sys", name: "S", description: null, status: "ONBOARDED", informationTypes: [], deploymentFacets: [], dataLocation: null, integrityImpactLevel: null, availabilityImpactLevel: null, owner: { id: "u1", name: "Owner Name" }, businessSystemOwner: null },
    exportedBy: { id: "u1", name: "Owner Name" },
    controls: [
      { id: "c1", code: "A.1", title: "One", description: "D", applicability: "PER_SYSTEM" },
      { id: "c2", code: "A.2", title: "Two", description: "D", applicability: "PER_SYSTEM" },
      { id: "c3", code: "A.3", title: "Three", description: "D", applicability: "BOTH" },
    ],
    applicableControlIds: ["c1", "c2", "c3"],
    assessments: [{ id: "a2", controlId: "c2", status: "FULFILLED", notes: null, evidence: null, personSet: true }],
    organizationImplementations: [{ controlId: "c3", status: "FULFILLED", description: "Central." }],
    organizationDefinitions: [{ id: "o3", controlId: "c3", status: "FULFILLED", description: "Central." }],
    providers: [{ id: "p1", name: "P", onboarded: true }],
    providerSources: [
      { controlId: "c1", source: { kind: "PROVIDER", type: "FULL", status: "FULFILLED", provider: { id: "p1", name: "P" }, providerOnboarded: true, appliesToProvider: true, customerResponsibility: null } },
      { controlId: "c2", source: { kind: "PROVIDER", type: "SHARED", status: "FULFILLED", provider: { id: "p1", name: "P" }, providerOnboarded: true, appliesToProvider: true, customerResponsibility: "Do your part." } },
    ],
    providerOfferings: [
      { id: "f1", providerId: "p1", controlId: "c1", type: "FULL", customerResponsibility: null },
      { id: "f2", providerId: "p1", controlId: "c2", type: "SHARED", customerResponsibility: "Do your part." },
    ],
    assessmentRisks: [],
    ...over,
  });
  const build = (s: OscalSnapshot) => buildOscalPackage(s, new Date("2026-11-28T10:00:00Z"));
  const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
  const broken = (mutate: (p: any) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const p = clone(build(snapshot()));
    mutate(p);
    return validateOscalPackage(p);
  };

  it("is valid as built", () => {
    expect(validateOscalPackage(build(snapshot()))).toEqual([]);
  });

  it("builds only the Organization's Component Definition when no Provider has an Offering, and it validates", () => {
    const pkg = build(snapshot({ providerOfferings: [], providerSources: [], organizationDefinitions: [], organizationImplementations: [] }));
    expect(pkg.providerComponentDefinitions).toEqual([]);
    expect((pkg.organizationComponentDefinition as Doc)["component-definition"].components[0]["control-implementations"]).toBeUndefined();
    expect(validateOscalPackage(pkg)).toEqual([]);
  });

  it("does not claim `satisfied` while the System's own half of a Shared Offering is open", () => {
    const s = snapshot({ assessments: [{ id: "a2", controlId: "c2", status: "IN_PROGRESS", notes: null, evidence: null, personSet: true }] });
    const requirement = build(s).ssp["system-security-plan"]["control-implementation"]["implemented-requirements"].find((r: Doc) => r["control-id"] === "A.2") as Doc;
    expect(requirement["by-components"].some((b: Doc) => b.satisfied !== undefined)).toBe(false);
    expect(validateOscalPackage(build(s))).toEqual([]);
  });

  it("reports a provided-uuid no Component Definition defines", () => {
    const errors = broken((p) => {
      p.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"][0]["by-components"][0].inherited[0]["provided-uuid"] = "00000000-0000-4000-8000-000000000000";
    });
    expect(errors.map((e) => e.message).join("\n")).toContain("is not an export.provided item of the SSP");
    expect(errors[0]).toMatchObject({ layer: "reference", document: "ssp" });
    expect(errors[0].path).toMatch(/\/inherited\/0\/provided-uuid$/);
  });

  it("reports a provided-uuid that belongs to another Control, and a responsibility-uuid that is undefined", () => {
    const wrongControl = broken((p) => {
      const ir = p.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"];
      ir[0]["by-components"][0].inherited[0]["provided-uuid"] = ir[1]["by-components"][0].inherited[0]["provided-uuid"];
    });
    expect(wrongControl.map((e) => e.message).join("\n")).toMatch(/is for control "A\.2", not "A\.1"/);
    const undefinedResponsibility = broken((p) => {
      const own = p.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"][1]["by-components"].find((b: Doc) => b.satisfied);
      own.satisfied[0]["responsibility-uuid"] = "00000000-0000-4000-8000-000000000000";
    });
    expect(undefinedResponsibility.map((e) => e.message).join("\n")).toContain("is not an export.responsibilities item of the SSP");
  });

  it("reports a responsibility whose provided-uuid is not an exported item of its by-component", () => {
    const errors = broken((p) => {
      const ir = p.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"][1];
      const provider = ir["by-components"].find((b: Doc) => b.export?.responsibilities);
      provider.export.responsibilities[0]["provided-uuid"] = "00000000-0000-4000-8000-000000000000";
    });
    expect(errors.map((e) => e.message).join("\n")).toContain("is not an export.provided item of the same by-component");
  });

  it("reports a duplicate export uuid", () => {
    const errors = broken((p) => {
      const irs = p.ssp["system-security-plan"]["control-implementation"]["implemented-requirements"];
      irs[1]["by-components"].find((b: Doc) => b.export).export.provided[0].uuid = irs[0]["by-components"][0].export.provided[0].uuid;
    });
    expect(errors.map((e) => e.message).join("\n")).toContain("is used twice in the SSP");
  });

  it("reports a Component Definition whose source, control or component does not resolve, naming the file", () => {
    const errors = broken((p) => {
      const ci = p.providerComponentDefinitions[0].document["component-definition"].components[0];
      ci["control-implementations"][0].source = "https://example.com/catalog.json";
      ci["control-implementations"][0]["implemented-requirements"][0]["control-id"] = "NOT-IN-CATALOG";
      p.organizationComponentDefinition["component-definition"].components[0].uuid = "00000000-0000-4000-8000-000000000000";
    });
    const messages = errors.map((e) => e.message).join("\n");
    expect(messages).toContain("does not resolve to catalog.json");
    expect(messages).toContain('control "NOT-IN-CATALOG" is not in the Catalog');
    expect(messages).toContain("is not a component of the SSP");
    expect(errors.filter((e) => e.document === "component-definition").every((e) => e.file !== undefined)).toBe(true);
    expect(errors.find((e) => e.message.includes("not in the Catalog"))!.file).toMatch(/^component-definition-provider-/);
  });

  it("reports a duplicate uuid across Component Definitions and a schema error with its file", () => {
    const duplicate = broken((p) => {
      const orgReq = p.organizationComponentDefinition["component-definition"].components[0]["control-implementations"][0]["implemented-requirements"][0];
      orgReq.uuid = p.providerComponentDefinitions[0].document["component-definition"].components[0]["control-implementations"][0]["implemented-requirements"][0].uuid;
    });
    expect(duplicate.map((e) => e.message).join("\n")).toContain("is used twice");
    const schema = broken((p) => {
      delete p.providerComponentDefinitions[0].document["component-definition"].components[0].title;
    });
    expect(schema[0]).toMatchObject({ layer: "schema", document: "component-definition" });
    expect(schema[0].file).toMatch(/^component-definition-provider-/);
  });

  it("checks NIST-namespace component props and types in a Component Definition", () => {
    const errors = broken((p) => {
      p.organizationComponentDefinition["component-definition"].components[0].props = [{ name: "not-a-nist-prop", value: "x" }];
    });
    expect(errors.some((e) => e.layer === "allowed-values" && e.document === "component-definition")).toBe(true);
    const pkg = clone(build(snapshot()));
    pkg.organizationComponentDefinition["component-definition"].components[0].type = "made-up";
    expect(packageExtensibleValueNotes(pkg).map((n) => n.message).join("\n")).toContain("component type");
  });

  it("serves only well-formed Component Definition file names from a release", () => {
    const zip = zipSync({ "component-definition-provider-x.json": strToU8("{}"), [ORGANIZATION_COMPONENT_DEFINITION_FILE]: strToU8("{}") });
    expect(releaseDocument(zip, "component-definition-provider-x.json")).toBeNull();
    expect(releaseDocument(zip, "component-definition-provider-../ssp.json")).toBeNull();
    expect(releaseDocument(zip, ORGANIZATION_COMPONENT_DEFINITION_FILE)).not.toBeNull();
    expect(isProviderComponentDefinitionFile("component-definition-provider-11111111-1111-4111-8111-111111111111.json")).toBe(true);
    expect(isProviderComponentDefinitionFile("component-definition-provider-11111111-1111-4111-8111-111111111111.json/")).toBe(false);
  });
});
