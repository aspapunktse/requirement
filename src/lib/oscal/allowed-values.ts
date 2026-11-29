/**
 * Third layer of the OSCAL validator (#463): the allowed values of NIST's Metaschema that the JSON Schema does not hold.
 *
 * What is where, in v1.2.3:
 *   - Closed lists on a flag or field (party `type`, finding target `type` and `status.state`, origin actor `type`, component and
 *     SSP `status.state`, task timing `unit`, ...) are already enforced by the pinned JSON Schema (`allOf` with an `enum`), so
 *     the schema layer reports them. They are not repeated here.
 *   - Lists marked `allow-other="yes"` (implementation-status `state`, risk `status`, observation `methods` and `types`,
 *     `remediations[].lifecycle`, task `type`, role ids, link `rel`, ...) *permit* other values: the JSON Schema accepts any token,
 *     and so does this layer. Those are not errors. `extensibleValueNotes` lists the values outside NIST's list for the
 *     fields the app maps to NIST's own values, so a test can pin that the app only ever emits NIST's.
 *   - Constraints that target a `prop`'s `name` or `value` (or a `part`'s `name`) in one context, closed with `allow-other` absent,
 *     are Metaschema-only: the JSON Schema cannot express them. Those are the errors of `allowedValueErrors`.
 *
 * A name or value constraint applies only to a prop or part in NIST's namespace (`ns` absent or `http://csrc.nist.gov/ns/oscal`).
 * Anything with another `ns`, the app's `https://github.com/aspapunktse/requirement/ns/oscal` included, is never checked.
 *
 * Source of every list below: NIST OSCAL v1.2.3, `src/metaschema/oscal_<model>_metaschema.xml` and the `shared-constraints/*.ent`
 * files they include, from https://github.com/usnistgov/OSCAL/tree/v1.2.3/src/metaschema, named per list. Where two closed
 * constraints target the same node (for example the three `system-characteristics` prop name lists) the allowed names are their union.
 *
 * Deliberately not checked, with the reason:
 *   - `characterization` facets (risk characterizations: CVSS, FedRAMP, CVE): the app emits none, and the tables are large.
 *   - props in the RMF namespace (`http://csrc.nist.gov/ns/rmf`): the app emits none.
 *   - parts nested below a control's top-level parts, and `assessment-part`: the app emits only a `statement` part with no children,
 *     and NIST's nested-part constraints overlap in a way the Metaschema does not state how to combine.
 *   - `class` flags of props, `allow-other="yes"` link `rel`, role id and hash algorithm lists, `system-id` types, information
 *     type impact `base` (all open).
 */
import type { OscalDocumentName, OscalValidationError } from "./validate";

/** NIST's namespace, which a prop or part without an `ns` belongs to. */
export const NIST_OSCAL_NS = "http://csrc.nist.gov/ns/oscal";

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const inNistNamespace = (x: Json) => x.ns === undefined || x.ns === NIST_OSCAL_NS;

const YES_NO = ["yes", "no"];
/** Closed list of a mapping entry's `relationship` in NIST's namespace (oscal_mapping-common_metaschema.xml, define-assembly map). */
export const MAP_RELATIONSHIPS = ["equivalent-to", "equal-to", "subset-of", "superset-of", "intersects-with", "no-relationship"];
const METHODS = ["INTERVIEW", "EXAMINE", "TEST"];
const COMMON_PROPS = ["label", "sort-id", "alt-identifier"];

/** Allowed NIST-namespace prop names per kind of node (the node that holds the `props`). */
const PROP_NAMES: Record<string, string[]> = {
  // oscal_metadata_metaschema.xml
  metadata: ["keywords"],
  party: ["mail-stop", "office", "job-title"],
  location: ["type"],
  resource: ["type", "version", "published"],
  // oscal_catalog_metaschema.xml (catalog/metadata adds two), oscal_control-common_metaschema.xml
  "catalog-metadata": ["keywords", "resolution-tool", "source-profile-uuid"],
  group: COMMON_PROPS,
  control: [...COMMON_PROPS, "status"],
  part: [...COMMON_PROPS, "method"],
  parameter: [...COMMON_PROPS, "alt-label"],
  // oscal_ssp_metaschema.xml
  "system-characteristics": [
    "identity-assurance-level", "authenticator-assurance-level", "federation-assurance-level", "cloud-deployment-model", "cloud-service-model",
  ],
  "system-information": ["privacy-designation"],
  "implemented-requirement": ["control-origination"],
  statement: ["control-origination"],
  "by-component": ["control-origination"],
  // oscal_implementation-common_metaschema.xml (the union of the per-component-type lists)
  component: [
    "implementation-point", "leveraged-authorization-uuid", "inherited-uuid", "asset-type", "asset-id", "asset-tag", "public", "virtual", "vlan-id",
    "network-id", "label", "sort-id", "baseline-configuration-name", "allows-authenticated-scan", "function", "hardware-model", "model", "os-name",
    "os-version", "software-name", "software-version", "software-patch-level", "version", "patch-level", "release-date", "validation-type",
    "validation-reference", "vendor-name", "software-identifier", "isa-title", "isa-date", "isa-remote-system-name", "ipv4-address", "ipv6-address",
    "direction", "uri", "fqdn",
  ],
  "inventory-item": [
    "ipv4-address", "ipv6-address", "fqdn", "uri", "serial-number", "netbios-name", "mac-address", "physical-location", "is-scanned", "asset-type",
    "asset-id", "asset-tag", "public", "virtual", "vlan-id", "network-id", "label", "sort-id", "baseline-configuration-name",
    "allows-authenticated-scan", "function", "hardware-model", "model", "os-name", "os-version", "software-name", "software-version",
    "software-patch-level", "vendor-name",
  ],
  "system-user": ["type", "privilege-level"],
  // oscal_assessment-common_metaschema.xml
  activity: ["method"],
  risk: ["false-positive", "accepted", "risk-adjusted", "priority"],
  "risk-log-entry": ["type"],
  response: ["type"],
};

// A defined component of a Component Definition takes the same props as an SSP component (same Metaschema list, oscal_component-definition_metaschema.xml).
PROP_NAMES["defined-component"] = PROP_NAMES.component;

/** Allowed values of a NIST-namespace prop of a given name, per kind of node. Only the closed lists; open ones are in `OPEN_PROP_VALUES`. */
const PROP_VALUES: Record<string, Record<string, string[]>> = {
  // oscal_metadata_metaschema.xml
  resource: {
    type: [
      "logo", "image", "screen-shot", "law", "regulation", "standard", "external-guidance", "acronyms", "citation", "policy", "procedure", "system-guide",
      "users-guide", "administrators-guide", "rules-of-behavior", "plan", "artifact", "evidence", "tool-output", "raw-data", "interview-notes",
      "questionnaire", "report", "agreement",
    ],
  },
  // oscal_control-common_metaschema.xml, oscal_catalog_metaschema.xml (the method of an assessment part)
  part: { method: METHODS },
  // oscal_ssp_metaschema.xml
  "system-characteristics": {
    "identity-assurance-level": ["1", "2", "3"],
    "authenticator-assurance-level": ["1", "2", "3"],
    "federation-assurance-level": ["1", "2", "3"],
    "cloud-deployment-model": ["public-cloud", "private-cloud", "community-cloud", "hybrid-cloud", "government-only-cloud", "other"],
    "cloud-service-model": ["saas", "paas", "iaas", "other"],
  },
  "system-information": { "privacy-designation": YES_NO },
  "implemented-requirement": { "control-origination": ["organization", "system-specific", "customer-configured", "customer-provided", "inherited"] },
  statement: { "control-origination": ["organization", "system-specific", "customer-configured", "customer-provided", "inherited"] },
  "by-component": { "control-origination": ["organization", "system-specific", "customer-configured", "customer-provided", "inherited"] },
  // oscal_implementation-common_metaschema.xml
  component: {
    "allows-authenticated-scan": YES_NO,
    public: YES_NO,
    virtual: YES_NO,
    "implementation-point": ["internal", "external"],
    direction: ["incoming", "outgoing"],
  },
  "defined-component": {
    "allows-authenticated-scan": YES_NO,
    public: YES_NO,
    virtual: YES_NO,
    "implementation-point": ["internal", "external"],
    direction: ["incoming", "outgoing"],
  },
  "inventory-item": { "is-scanned": YES_NO, "allows-authenticated-scan": YES_NO },
  "system-user": { type: ["internal", "external", "general-public"], "privilege-level": ["privileged", "non-privileged", "no-logical-access"] },
  // oscal_assessment-common_metaschema.xml
  activity: { method: METHODS },
  response: { type: ["avoid", "mitigate", "transfer", "accept", "share", "contingency", "none"] },
};

/** Allowed names of a NIST-namespace `part`, per kind of node that holds the `parts`. Top-level parts only. */
const PART_NAMES: Record<string, string[]> = {
  // oscal_catalog_metaschema.xml; a control's list is the union of `oscal-control-part-name` and `oscal-control-statement-part-name`,
  // whose `.//part` target also takes a control's own parts (assessment objectives may sit at the top level)
  group: ["overview", "instruction"],
  control: ["overview", "statement", "guidance", "example", "assessment", "assessment-method", "assessment-objective", "objective"],
  // oscal_assessment-common_metaschema.xml (local-objective), oscal_assessment-plan_metaschema.xml (terms-and-conditions)
  "local-objective": ["objective", "assessment", "assessment-objective", "assessment-method"],
  "terms-and-conditions": ["rules-of-engagement", "disclosures", "assessment-inclusions", "assessment-exclusions", "results-delivery", "assumptions", "methodology"],
};

/** Which kind of node a key leads to, per kind of node. Keys not listed lead to nodes with no constraint of this layer. */
const CHILDREN: Record<string, Record<string, string>> = {
  catalog: { metadata: "catalog-metadata", groups: "group", controls: "control", params: "parameter", "back-matter": "back-matter" },
  profile: { metadata: "metadata", "back-matter": "back-matter" },
  "system-security-plan": {
    metadata: "metadata", "system-characteristics": "system-characteristics", "system-implementation": "system-implementation",
    "control-implementation": "control-implementation", "back-matter": "back-matter",
  },
  "component-definition": { metadata: "metadata", components: "defined-component", "back-matter": "back-matter" },
  "assessment-plan": { metadata: "metadata", "local-definitions": "local-definitions", "terms-and-conditions": "terms-and-conditions", tasks: "task", "back-matter": "back-matter" },
  "assessment-results": { metadata: "metadata", results: "result", "back-matter": "back-matter" },
  "plan-of-action-and-milestones": {
    metadata: "metadata", "local-definitions": "local-definitions", observations: "observation", risks: "risk", findings: "finding", "back-matter": "back-matter",
  },
  "mapping-collection": { metadata: "metadata", mappings: "mapping", "back-matter": "back-matter" },
  mapping: { maps: "map" },
  metadata: { parties: "party", locations: "location" },
  "catalog-metadata": { parties: "party", locations: "location" },
  "back-matter": { resources: "resource" },
  group: { groups: "group", controls: "control", params: "parameter", parts: "part" },
  control: { controls: "control", params: "parameter", parts: "part" },
  part: { parts: "part" },
  "system-characteristics": { "system-information": "system-information" },
  "system-implementation": { components: "component", users: "system-user", "inventory-items": "inventory-item" },
  "control-implementation": { "implemented-requirements": "implemented-requirement" },
  "defined-component": {},
  "implemented-requirement": { statements: "statement", "by-components": "by-component" },
  statement: { "by-components": "by-component" },
  "local-definitions": { activities: "activity", "objectives-and-methods": "local-objective" },
  result: { "local-definitions": "local-definitions", observations: "observation", risks: "risk", findings: "finding" },
  task: { tasks: "task" },
  risk: { remediations: "response", "risk-log": "risk-log" },
  "risk-log": { entries: "risk-log-entry" },
  response: { tasks: "task" },
  finding: {},
};

/** Document name to the kind of its root node. */
const ROOT: Record<OscalDocumentName, string> = {
  catalog: "catalog",
  profile: "profile",
  ssp: "system-security-plan",
  "component-definition": "component-definition",
  "assessment-plan": "assessment-plan",
  "assessment-results": "assessment-results",
  poam: "plan-of-action-and-milestones",
  "mapping-collection": "mapping-collection",
};

/** Calls `visit(kind, node, path)` for every object node of a kind the tables know, depth first. */
function walk(document: OscalDocumentName, doc: unknown, visit: (kind: string, node: Json, path: string) => void) {
  const rootKey = ROOT[document];
  if (!isObject(doc) || !isObject(doc[rootKey])) return;
  const go = (kind: string, node: Json, path: string) => {
    visit(kind, node, path);
    for (const [key, child] of Object.entries(CHILDREN[kind] ?? {})) {
      const value = node[key];
      if (Array.isArray(value)) value.forEach((v, i) => isObject(v) && go(child, v, `${path}/${key}/${i}`));
      else if (isObject(value)) go(child, value, `${path}/${key}`);
    }
  };
  go(rootKey, doc[rootKey] as Json, `/${rootKey}`);
}

const list = (values: string[]) => values.map((v) => JSON.stringify(v)).join(", ");

/**
 * The closed-list errors: a NIST-namespace prop whose name or value, or a NIST-namespace part whose name, is not in the
 * Metaschema's closed list for where it sits. Expects documents that passed the schema layer.
 */
export function allowedValueErrors(document: OscalDocumentName, doc: unknown): OscalValidationError[] {
  const errors: OscalValidationError[] = [];
  const add = (path: string, message: string) => errors.push({ layer: "allowed-values", document, path, message });
  walk(document, doc, (kind, node, path) => {
    const names = PROP_NAMES[kind];
    asArray(node.props).forEach((p, i) => {
      if (!names || !isObject(p) || !inNistNamespace(p) || typeof p.name !== "string") return;
      const at = `${path}/props/${i}`;
      if (!names.includes(p.name)) {
        add(`${at}/name`, `prop name "${p.name}" is not one of NIST's allowed names here (${list(names)}); use the app's namespace for the app's own props`);
        return;
      }
      const values = PROP_VALUES[kind]?.[p.name];
      if (values && typeof p.value === "string" && !values.includes(p.value)) {
        add(`${at}/value`, `value "${p.value}" of prop "${p.name}" is not one of NIST's allowed values (${list(values)})`);
      }
    });
    // oscal_mapping-common_metaschema.xml: a map's relationship, closed for NIST's namespace (the map's own `ns`; absent means NIST's).
    if (kind === "map" && inNistNamespace(node) && typeof node.relationship === "string" && !MAP_RELATIONSHIPS.includes(node.relationship)) {
      add(`${path}/relationship`, `relationship "${node.relationship}" is not one of NIST's allowed values (${list(MAP_RELATIONSHIPS)}); give the map its own ns to use another`);
    }
    const partNames = PART_NAMES[kind];
    if (partNames) {
      asArray(node.parts).forEach((p, i) => {
        if (isObject(p) && inNistNamespace(p) && typeof p.name === "string" && !partNames.includes(p.name)) {
          add(`${path}/parts/${i}/name`, `part name "${p.name}" is not one of NIST's allowed names here (${list(partNames)})`);
        }
      });
    }
  });
  return errors;
}

/** NIST's lists for fields that allow other values (`allow-other="yes"`), for the fields the app fills from them. */
export const EXTENSIBLE_VALUES = {
  // oscal_implementation-common_metaschema.xml
  "implementation-status state": ["implemented", "partial", "planned", "alternative", "not-applicable"],
  "component type": [
    "this-system", "system", "interconnection", "software", "hardware", "service", "policy", "physical", "process-procedure", "plan", "guidance", "standard",
    "validation", "region", "zone", "resource-container", "network",
  ],
  // oscal_assessment-common_metaschema.xml
  "risk status": ["open", "investigating", "remediating", "deviation-requested", "deviation-approved", "closed"],
  "observation method": ["EXAMINE", "INTERVIEW", "TEST", "UNKNOWN"],
  "observation type": ["ssp-statement-issue", "control-objective", "mitigation", "finding", "discovery", "historic"],
  "remediation lifecycle": ["recommendation", "planned", "completed"],
  "task type": ["milestone", "action"],
  "finding target reason": ["pass", "fail", "other"],
} as const;

/**
 * The values outside NIST's lists for fields where the Metaschema allows other values. Not validation errors: any token is
 * valid there. The app maps its own statuses onto NIST's values for these fields, so a test asserts there are none, which
 * catches a typo that the schema and the Metaschema would both let through.
 */
export function extensibleValueNotes(document: OscalDocumentName, doc: unknown): OscalValidationError[] {
  const notes: OscalValidationError[] = [];
  const check = (path: string, field: keyof typeof EXTENSIBLE_VALUES, value: unknown) => {
    if (value === undefined) return;
    const known: readonly string[] = EXTENSIBLE_VALUES[field];
    if (typeof value !== "string" || !known.includes(value)) {
      notes.push({ layer: "allowed-values", document, path, message: `${field} ${JSON.stringify(value)} is not one of NIST's listed values (${list([...known])}); other values are allowed` });
    }
  };
  const status = (path: string, node: Json) => {
    if (isObject(node["implementation-status"])) check(`${path}/implementation-status/state`, "implementation-status state", node["implementation-status"].state);
  };
  walk(document, doc, (kind, node, path) => {
    if (kind === "implemented-requirement" || kind === "statement" || kind === "by-component") status(path, node);
    if (kind === "component" || kind === "defined-component") check(`${path}/type`, "component type", node.type);
    if (kind === "risk") check(`${path}/status`, "risk status", node.status);
    if (kind === "risk-log-entry" && node["status-change"] !== undefined) check(`${path}/status-change`, "risk status", node["status-change"]);
    if (kind === "response") check(`${path}/lifecycle`, "remediation lifecycle", node.lifecycle);
    if (kind === "task") check(`${path}/type`, "task type", node.type);
    if (kind === "observation") {
      asArray(node.methods).forEach((m, i) => check(`${path}/methods/${i}`, "observation method", m));
      asArray(node.types).forEach((t, i) => check(`${path}/types/${i}`, "observation type", t));
    }
    if (kind === "finding" && isObject(node.target) && isObject(node.target.status)) check(`${path}/target/status/reason`, "finding target reason", node.target.status.reason);
  });
  return notes;
}
