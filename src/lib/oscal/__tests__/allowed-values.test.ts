// @vitest-environment node
import { describe, expect, it } from "vitest";
import { allowedValueErrors, extensibleValueNotes, NIST_OSCAL_NS } from "../allowed-values";
import { OSCAL_APP_NS } from "../ids";
import { validateOscalPackage, type OscalDocumentName } from "../validate";
import { goodPackage } from "./fixtures";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;
const pkg = () => goodPackage() as Doc;
const root = (p: Doc) => p.ssp["system-security-plan"] as Doc;
const UUID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const only = (errors: ReturnType<typeof allowedValueErrors>, path: string, message: RegExp) => {
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatchObject({ layer: "allowed-values", path });
  expect(errors[0].message).toMatch(message);
};
const check = (document: OscalDocumentName, doc: Doc) => allowedValueErrors(document, doc);

/** Hand-written minimal documents: `allowedValueErrors` expects documents that already passed the schema, so these carry only what it reads. */
const ar = (risk: Doc) => ({ "assessment-results": { results: [{ risks: [risk] }] } });

describe("allowedValueErrors: closed lists the JSON Schema cannot hold", () => {
  it("accepts the good package, including a NIST-namespace label prop on a control", () => {
    const p = pkg();
    p.catalog.catalog.controls[0].props = [{ name: "label", value: "A.8.5" }];
    expect(validateOscalPackage(p as never)).toEqual([]);
  });

  it("catalog: a NIST-namespace prop name outside the closed list is one error, with its path", () => {
    const p = pkg();
    p.catalog.catalog.controls[0].props = [{ name: "colour", value: "red" }];
    const errors = validateOscalPackage(p as never);
    only(errors, "/catalog/controls/0/props/0/name", /prop name "colour" is not one of NIST's allowed names/);
    expect(errors[0].document).toBe("catalog");
  });

  it("an explicit NIST ns is checked like no ns, and the app's namespace (or any other) never is", () => {
    const p = pkg();
    p.catalog.catalog.controls[0].props = [
      { name: "colour", ns: OSCAL_APP_NS, value: "red" },
      { name: "colour", ns: "https://example.com/ns", value: "red" },
      { name: "label", ns: NIST_OSCAL_NS, value: "A.8.5" },
    ];
    expect(validateOscalPackage(p as never)).toEqual([]);
    p.catalog.catalog.controls[0].props.push({ name: "colour", ns: NIST_OSCAL_NS, value: "red" });
    only(validateOscalPackage(p as never), "/catalog/controls/0/props/3/name", /"colour"/);
  });

  it("catalog: a control part named outside NIST's list", () => {
    const p = pkg();
    p.catalog.catalog.controls[0].parts = [{ name: "summary", prose: "x" }];
    only(validateOscalPackage(p as never), "/catalog/controls/0/parts/0/name", /part name "summary"/);
    p.catalog.catalog.controls[0].parts = [{ name: "summary", ns: OSCAL_APP_NS, prose: "x" }, { name: "statement", prose: "x" }];
    expect(validateOscalPackage(p as never)).toEqual([]);
  });

  it("catalog: a control's top-level assessment objective is allowed, in either spelling", () => {
    const p = pkg();
    p.catalog.catalog.controls[0].parts = [{ name: "assessment-objective", prose: "x" }, { name: "objective", prose: "x" }];
    expect(validateOscalPackage(p as never)).toEqual([]);
  });

  it("catalog: a group prop and a nested part's prop", () => {
    const p = pkg();
    p.catalog.catalog.groups[0].props = [{ name: "colour", value: "red" }];
    only(validateOscalPackage(p as never), "/catalog/groups/0/props/0/name", /"colour"/);
    delete p.catalog.catalog.groups[0].props;
    p.catalog.catalog.controls[0].parts = [{ name: "statement", parts: [{ name: "item", props: [{ name: "colour", value: "red" }] }] }];
    only(validateOscalPackage(p as never), "/catalog/controls/0/parts/0/parts/0/props/0/name", /"colour"/);
  });

  it("metadata: a party prop name and a back-matter resource's type value", () => {
    const p = pkg();
    root(p).metadata.parties[0].props = [{ name: "colour", value: "red" }];
    const errors = validateOscalPackage(p as never);
    only(errors, "/system-security-plan/metadata/parties/0/props/0/name", /"colour"/);
    expect(errors[0].document).toBe("ssp");
    delete root(p).metadata.parties[0].props;
    root(p)["back-matter"] = { resources: [{ uuid: UUID, props: [{ name: "type", value: "memo" }] }] };
    only(validateOscalPackage(p as never), "/system-security-plan/back-matter/resources/0/props/0/value", /value "memo" of prop "type"/);
    root(p)["back-matter"].resources[0].props[0].value = "policy";
    expect(validateOscalPackage(p as never)).toEqual([]);
  });

  it("ssp: system-characteristics prop value (cloud model) and name", () => {
    const p = pkg();
    const characteristics = root(p)["system-characteristics"];
    characteristics.props = [{ name: "cloud-service-model", value: "caas" }];
    only(validateOscalPackage(p as never), "/system-security-plan/system-characteristics/props/0/value", /"caas"/);
    characteristics.props = [{ name: "cloud-service-model", value: "saas" }, { name: "colour", value: "red" }];
    only(validateOscalPackage(p as never), "/system-security-plan/system-characteristics/props/1/name", /"colour"/);
  });

  it("ssp: a component prop value (yes/no) and a control-origination value on a by-component", () => {
    const p = pkg();
    root(p)["system-implementation"].components[0].props = [{ name: "public", value: "maybe" }];
    only(validateOscalPackage(p as never), "/system-security-plan/system-implementation/components/0/props/0/value", /"maybe"/);
    delete root(p)["system-implementation"].components[0].props;
    const requirements = root(p)["control-implementation"]["implemented-requirements"];
    requirements[2].statements[0]["by-components"][0].props = [{ name: "control-origination", value: "outsourced" }];
    only(validateOscalPackage(p as never), "/system-security-plan/control-implementation/implemented-requirements/2/statements/0/by-components/0/props/0/value", /"outsourced"/);
    requirements[2].statements[0]["by-components"][0].props = [{ name: "control-origination", value: "inherited" }];
    expect(validateOscalPackage(p as never)).toEqual([]);
  });

  it("ssp: a user prop and an inventory item prop name", () => {
    const p = pkg();
    root(p)["system-implementation"].users[0].props = [{ name: "type", value: "contractor" }];
    only(validateOscalPackage(p as never), "/system-security-plan/system-implementation/users/0/props/0/value", /"contractor"/);
    delete root(p)["system-implementation"].users[0].props;
    root(p)["system-implementation"]["inventory-items"] = [{ uuid: UUID, description: "A server", props: [{ name: "colour", value: "red" }] }];
    only(validateOscalPackage(p as never), "/system-security-plan/system-implementation/inventory-items/0/props/0/name", /"colour"/);
  });

  it("assessment results: a risk's prop name, a remediation's type value, and an activity's method value", () => {
    only(check("assessment-results", ar({ uuid: UUID, props: [{ name: "risk-status", value: "open" }] })), "/assessment-results/results/0/risks/0/props/0/name", /"risk-status"/);
    expect(check("assessment-results", ar({ uuid: UUID, props: [{ name: "risk-status", ns: OSCAL_APP_NS, value: "open" }, { name: "priority", value: "high" }] }))).toEqual([]);
    only(
      check("assessment-results", ar({ uuid: UUID, remediations: [{ uuid: UUID, props: [{ name: "type", value: "ignore" }] }] })),
      "/assessment-results/results/0/risks/0/remediations/0/props/0/value",
      /"ignore"/,
    );
    only(
      check("assessment-plan", { "assessment-plan": { "local-definitions": { activities: [{ uuid: UUID, props: [{ name: "method", value: "OBSERVE" }] }] } } }),
      "/assessment-plan/local-definitions/activities/0/props/0/value",
      /"OBSERVE"/,
    );
  });

  it("assessment plan: a terms-and-conditions part name; POA&M: a risk prop name", () => {
    const only1 = check("assessment-plan", { "assessment-plan": { "terms-and-conditions": { parts: [{ name: "methodology" }, { name: "scope" }] } } });
    only(only1, "/assessment-plan/terms-and-conditions/parts/1/name", /part name "scope"/);
    const errors = check("poam", { "plan-of-action-and-milestones": { risks: [{ uuid: UUID, props: [{ name: "likelihood", value: "low" }] }] } });
    only(errors, "/plan-of-action-and-milestones/risks/0/props/0/name", /"likelihood"/);
    expect(errors[0].document).toBe("poam");
  });
});

describe("open lists (allow-other) are not errors, and extensibleValueNotes lists the values outside NIST's", () => {
  it("an implementation-status state of the app's own passes validation and is noted", () => {
    const p = pkg();
    root(p)["control-implementation"]["implemented-requirements"][0]["by-components"][0]["implementation-status"].state = "not-started";
    expect(validateOscalPackage(p as never)).toEqual([]);
    const notes = extensibleValueNotes("ssp", p.ssp);
    expect(notes).toHaveLength(1);
    expect(notes[0].path).toBe("/system-security-plan/control-implementation/implemented-requirements/0/by-components/0/implementation-status/state");
  });

  it("the good package has no notes; a risk status, observation method and type, lifecycle, task type and finding reason are checked", () => {
    expect(extensibleValueNotes("ssp", pkg().ssp)).toEqual([]);
    const results = {
      "assessment-results": {
        results: [
          {
            risks: [{ uuid: UUID, status: "deviation-approvd", remediations: [{ uuid: UUID, lifecycle: "planed", tasks: [{ uuid: UUID, type: "milestone" }, { uuid: UUID, type: "step" }] }] }],
            observations: [{ uuid: UUID, methods: ["EXAMINE", "LOOK"], types: ["finding", "guess"] }],
            findings: [{ uuid: UUID, target: { status: { reason: "good" } } }],
          },
        ],
      },
    };
    expect(extensibleValueNotes("assessment-results", results).map((n) => n.path)).toEqual([
      "/assessment-results/results/0/observations/0/methods/1",
      "/assessment-results/results/0/observations/0/types/1",
      "/assessment-results/results/0/risks/0/status",
      "/assessment-results/results/0/risks/0/remediations/0/lifecycle",
      "/assessment-results/results/0/risks/0/remediations/0/tasks/1/type",
      "/assessment-results/results/0/findings/0/target/status/reason",
    ]);
  });
});
