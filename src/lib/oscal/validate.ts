/**
 * OSCAL package validator (#441, PRD #440). Used by tests and CI, not on the request path.
 *
 * A package is three documents: a Catalog, an OSCAL Profile and a System Security Plan; when the System has a closed Internal
 * Audit (#454) it also holds an Assessment Plan and Assessment Results, which are checked the same way. A Mapping Collection (#472) is a standalone document checked against its two Catalogs (`validateMappingCollection`).
 * Three layers, because the JSON schema does not catch broken links or the Metaschema's allowed values:
 *   1. schema: each document against NIST's pinned OSCAL v1.2.3 schema, using the per-model
 *      definition rather than the schema root (a `oneOf` over every model).
 *   2. reference: links between and inside the documents (see `referenceErrors`).
 *   3. allowed values: the closed lists of NIST's Metaschema that the schema cannot hold (see `allowed-values.ts`).
 * The reference and allowed-value layers only run when every document passes the schema, so they can rely on shape.
 *
 * In-package href convention: `catalog.json` and `profile.json`, with or without a leading `./`.
 * The Profile imports `catalog.json`; the SSP's import-profile is `profile.json`. Any other href
 * (an http URL, `../x`, `#uuid`) points outside the package and is an error.
 */
import Ajv, { type ValidateFunction } from "ajv";
import addFormats from "ajv-formats";
import oscalSchema from "./schema/oscal_complete_schema.json";
import { OSCAL_APP_NS, ORGANIZATION_COMPONENT_DEFINITION_FILE } from "./ids";
import { allowedValueErrors, extensibleValueNotes } from "./allowed-values";

export type OscalDocumentName = "catalog" | "profile" | "ssp" | "component-definition" | "assessment-plan" | "assessment-results" | "poam" | "mapping-collection";
export type OscalValidationError = {
  layer: "schema" | "reference" | "allowed-values";
  document: OscalDocumentName;
  /** Which file, when the package holds several documents of this name (a Provider's Component Definition, #469). */
  file?: string;
  /** JSON pointer into the document file, starting at its root key (e.g. `/profile/imports/0`). */
  path: string;
  message: string;
};
/** The Organization's Component Definition and the Providers' (a document each, with its file name), when the package has them (#469). */
export type ProviderComponentDefinition = { file: string; document: unknown };
export type OscalPackage = { catalog: unknown; profile: unknown; ssp: unknown; organizationComponentDefinition?: unknown; providerComponentDefinitions?: ProviderComponentDefinition[]; assessmentPlan?: unknown; assessmentResults?: unknown; poam?: unknown };

const ROOT_KEY: Record<OscalDocumentName, string> = {
  catalog: "catalog",
  profile: "profile",
  ssp: "system-security-plan",
  "component-definition": "component-definition",
  "assessment-plan": "assessment-plan",
  "assessment-results": "assessment-results",
  poam: "plan-of-action-and-milestones",
  "mapping-collection": "mapping-collection",
};
const MODEL_DEFINITION: Record<OscalDocumentName, string> = {
  catalog: "oscal-complete-oscal-catalog:catalog",
  profile: "oscal-complete-oscal-profile:profile",
  ssp: "oscal-complete-oscal-ssp:system-security-plan",
  "component-definition": "oscal-complete-oscal-component-definition:component-definition",
  "assessment-plan": "oscal-complete-oscal-ap:assessment-plan",
  "assessment-results": "oscal-complete-oscal-ar:assessment-results",
  poam: "oscal-complete-oscal-poam:plan-of-action-and-milestones",
  "mapping-collection": "oscal-complete-oscal-mapping:mapping-collection",
};
/** Package file name (without `./`) of each in-package document. */
export const PACKAGE_FILES = { catalog: "catalog.json", profile: "profile.json", ssp: "ssp.json", "component-definition": ORGANIZATION_COMPONENT_DEFINITION_FILE, "assessment-plan": "assessment-plan.json", poam: "poam.json" } as const;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

let validators: (Record<OscalDocumentName, ValidateFunction> & { directive: ValidateFunction }) | undefined;
function getValidators() {
  if (!validators) {
    const ajv = new Ajv({ strict: false, allErrors: true });
    addFormats(ajv);
    ajv.addSchema(oscalSchema);
    const id = (oscalSchema as { $id: string }).$id;
    const get = (name: OscalDocumentName) => {
      const fn = ajv.getSchema(`${id}#/definitions/${MODEL_DEFINITION[name]}`);
      if (!fn) throw new Error(`OSCAL schema definition ${MODEL_DEFINITION[name]} not found`);
      return fn;
    };
    const directive = ajv.getSchema(`${id}#/definitions/json-schema-directive`);
    if (!directive) throw new Error("OSCAL schema definition json-schema-directive not found");
    validators = {
      catalog: get("catalog"),
      profile: get("profile"),
      ssp: get("ssp"),
      "component-definition": get("component-definition"),
      "assessment-plan": get("assessment-plan"),
      "assessment-results": get("assessment-results"),
      poam: get("poam"),
      "mapping-collection": get("mapping-collection"),
      directive,
    };
  }
  return validators;
}

export function schemaErrors(document: OscalDocumentName, doc: unknown): OscalValidationError[] {
  const root = ROOT_KEY[document];
  if (!isObject(doc) || !(root in doc)) {
    return [{ layer: "schema", document, path: "", message: `must be an object with a "${root}" property` }];
  }
  const extra = Object.keys(doc).filter((k) => k !== root && k !== "$schema");
  const errors: OscalValidationError[] = extra.map((k) => ({
    layer: "schema",
    document,
    path: `/${k}`,
    message: `must not have the property "${k}"`,
  }));
  const { directive, ...models } = getValidators();
  if ("$schema" in doc && !directive(doc.$schema)) {
    for (const e of directive.errors ?? []) {
      errors.push({ layer: "schema", document, path: "/$schema", message: e.message ?? "is invalid" });
    }
  }
  const validate = models[document];
  if (!validate(doc[root])) {
    for (const e of validate.errors ?? []) {
      const extraProperty = e.keyword === "additionalProperties" ? ` (${JSON.stringify(e.params.additionalProperty)})` : "";
      errors.push({
        layer: "schema",
        document,
        path: `/${root}${e.instancePath}`,
        message: `${e.message ?? "is invalid"}${extraProperty}`,
      });
    }
  }
  return errors;
}

/** Strips one leading `./` and returns the in-package document an href names, if any. */
export function packageDocumentForHref(href: string): "catalog" | "profile" | "ssp" | "assessment-plan" | undefined {
  const name = href.startsWith("./") ? href.slice(2) : href;
  if (name === PACKAGE_FILES.catalog) return "catalog";
  if (name === PACKAGE_FILES.profile) return "profile";
  if (name === PACKAGE_FILES.ssp) return "ssp";
  if (name === PACKAGE_FILES["assessment-plan"]) return "assessment-plan";
  return undefined;
}

/** Ids of every control in a Catalog document, including controls nested in groups and enhancements. */
export function catalogControlIds(catalog: unknown): Set<string> {
  const ids = new Set<string>();
  const walkControl = (c: unknown) => {
    if (!isObject(c)) return;
    if (typeof c.id === "string") ids.add(c.id);
    asArray(c.controls).forEach(walkControl);
  };
  const walkGroup = (g: unknown) => {
    if (!isObject(g)) return;
    asArray(g.controls).forEach(walkControl);
    asArray(g.groups).forEach(walkGroup);
  };
  const root = isObject(catalog) && isObject(catalog.catalog) ? catalog.catalog : {};
  asArray(root.controls).forEach(walkControl);
  asArray(root.groups).forEach(walkGroup);
  return ids;
}

/**
 * Resolves a Profile against its Catalog. Supports only `include-controls` with `with-ids`; every
 * other way of selecting or changing controls is reported as unsupported, not guessed at.
 * Returns the selected control ids (in order, no duplicates) and the problems found.
 */
export function resolveProfile(
  profile: unknown,
  catalog: unknown,
): { ids: string[]; errors: Omit<OscalValidationError, "layer" | "document">[] } {
  const ids = new Set<string>();
  const errors: { path: string; message: string }[] = [];
  const root = isObject(profile) && isObject(profile.profile) ? profile.profile : {};
  const have = catalogControlIds(catalog);
  const unsupported = (path: string, what: string) =>
    errors.push({ path, message: `unsupported: ${what} (only include-controls with with-ids is supported)` });

  if (root.merge !== undefined) unsupported("/profile/merge", "merge");
  if (root.modify !== undefined) unsupported("/profile/modify", "modify");

  asArray(root.imports).forEach((imp, i) => {
    if (!isObject(imp)) return;
    const base = `/profile/imports/${i}`;
    if (imp["include-all"] !== undefined) unsupported(`${base}/include-all`, "include-all");
    if (imp["exclude-controls"] !== undefined) unsupported(`${base}/exclude-controls`, "exclude-controls");
    const includes = asArray(imp["include-controls"]);
    if (imp["include-all"] === undefined && includes.length === 0) {
      errors.push({ path: base, message: "import selects no controls: expected include-controls with with-ids" });
    }
    includes.forEach((inc, j) => {
      if (!isObject(inc)) return;
      const ip = `${base}/include-controls/${j}`;
      if (inc.matching !== undefined) unsupported(`${ip}/matching`, "matching");
      if (inc["with-child-controls"] === "yes") unsupported(`${ip}/with-child-controls`, "with-child-controls");
      if (inc["with-ids"] === undefined && inc.matching === undefined) {
        errors.push({ path: ip, message: "include-controls without with-ids" });
      }
      asArray(inc["with-ids"]).forEach((id, k) => {
        if (typeof id !== "string") return;
        if (have.has(id)) ids.add(id);
        else errors.push({ path: `${ip}/with-ids/${k}`, message: `control "${id}" is not in the Catalog` });
      });
    });
  });
  return { ids: [...ids], errors };
}

function hrefError(
  hasTarget: boolean,
  document: OscalDocumentName,
  path: string,
  href: unknown,
  expected: "catalog" | "profile" | "ssp" | "assessment-plan",
): OscalValidationError | undefined {
  const target = typeof href === "string" ? packageDocumentForHref(href) : undefined;
  if (target === expected && hasTarget) return undefined;
  return {
    layer: "reference",
    document,
    path,
    message: `href ${JSON.stringify(href)} does not resolve to ${PACKAGE_FILES[expected]} inside the package${hasTarget ? "" : ` (the package has no ${expected})`}`,
  };
}

/** Every uuid and id the SSP defines, for checking the references made to them. */
function sspDefinitions(ssp: Json) {
  const metadata = isObject(ssp.metadata) ? ssp.metadata : {};
  const impl = isObject(ssp["system-implementation"]) ? ssp["system-implementation"] : {};
  const pick = (list: unknown, key: string) =>
    new Set(asArray(list).flatMap((x) => (isObject(x) && typeof x[key] === "string" ? [x[key] as string] : [])));
  return {
    components: pick(impl.components, "uuid"),
    roles: pick(metadata.roles, "id"),
    parties: pick(metadata.parties, "uuid"),
    resources: pick((isObject(ssp["back-matter"]) ? ssp["back-matter"] : {}).resources, "uuid"),
  };
}

export function referenceErrors(pkg: OscalPackage): OscalValidationError[] {
  const errors: OscalValidationError[] = [];
  const add = (document: OscalDocumentName, path: string, message: string) =>
    errors.push({ layer: "reference", document, path, message });
  const profileDoc = pkg.profile as Json;
  const sspDoc = (pkg.ssp as Json)[ROOT_KEY.ssp] as Json;

  // Links between the documents.
  const profileRoot = profileDoc.profile as Json;
  asArray(profileRoot.imports).forEach((imp, i) => {
    const e = hrefError(true, "profile", `/profile/imports/${i}/href`, (imp as Json).href, "catalog");
    if (e) errors.push(e);
  });
  const sspImportError = hrefError(
    true,
    "ssp",
    "/system-security-plan/import-profile/href",
    (sspDoc["import-profile"] as Json | undefined)?.href,
    "profile",
  );
  if (sspImportError) errors.push(sspImportError);

  // The Profile: only the supported subset, every id in the Catalog.
  const resolved = resolveProfile(pkg.profile, pkg.catalog);
  for (const e of resolved.errors) add("profile", e.path, e.message);
  const selected = new Set(resolved.ids);

  // The SSP: controls in the selected set, and every referenced uuid or id defined.
  asArray((sspDoc["control-implementation"] as Json | undefined)?.["implemented-requirements"]).forEach((ir, i) => {
    const id = (ir as Json)["control-id"];
    if (typeof id === "string" && !selected.has(id)) {
      add(
        "ssp",
        `/system-security-plan/control-implementation/implemented-requirements/${i}/control-id`,
        `control "${id}" is not in the set selected by the Profile`,
      );
    }
  });

  const defs = sspDefinitions(sspDoc);
  const check = (path: string, value: unknown, defined: Set<string>, what: string) => {
    if (typeof value === "string" && !defined.has(value)) add("ssp", path, `${what} "${value}" is not defined in the SSP`);
  };
  const walk = (node: unknown, path: string) => {
    if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${path}/${i}`));
    if (!isObject(node)) return;
    for (const [key, value] of Object.entries(node)) {
      const p = `${path}/${key}`;
      if (key === "component-uuid") check(p, value, defs.components, "component");
      else if (key === "role-id") check(p, value, defs.roles, "role");
      else if (key === "role-ids") asArray(value).forEach((v, i) => check(`${p}/${i}`, v, defs.roles, "role"));
      else if (key === "links")
        asArray(value).forEach((link, i) => {
          const href = isObject(link) ? link.href : undefined;
          // A `#<uuid>` link points at a back-matter resource of this SSP.
          if (typeof href === "string" && href.startsWith("#")) check(`${p}/${i}/href`, href.slice(1), defs.resources, "resource");
        });
      else if (key === "party-uuid") check(p, value, defs.parties, "party");
      else if (key === "party-uuids" || key === "member-of-organizations")
        asArray(value).forEach((v, i) => check(`${p}/${i}`, v, defs.parties, "party"));
      else walk(value, p);
    }
  };
  walk(sspDoc, "/system-security-plan");
  errors.push(...componentDefinitionReferenceErrors(pkg, sspDoc, defs.components));
  errors.push(...assessmentReferenceErrors(pkg, defs.components));
  errors.push(...poamReferenceErrors(pkg));
  return errors;
}


/**
 * Component Definitions and the inheritance linkage (#469). In a Component Definition: the control-implementation's `source` must be
 * the package's Catalog, every control-id in it, and every uuid (components, control-implementations, implemented-requirements,
 * statements) unique across the package; a defined component must be a component of the SSP. In the SSP, following the NIST
 * metaschema: an `inherited` `provided-uuid` must be an `export.provided` item of the leveraged component's by-component, for the
 * same Control; a `satisfied` `responsibility-uuid` must be an `export.responsibilities` item for the same Control; a
 * responsibility's own `provided-uuid` must be an `export.provided` item of the same by-component; export uuids are unique.
 */
function componentDefinitionReferenceErrors(pkg: OscalPackage, ssp: Json, sspComponents: Set<string>): OscalValidationError[] {
  const errors: OscalValidationError[] = [];
  const catalogIds = catalogControlIds(pkg.catalog);
  const seen = new Set<string>();

  for (const { file, doc } of componentDefinitions(pkg)) {
    const root = isObject(doc) && isObject(doc["component-definition"]) ? (doc["component-definition"] as Json) : {};
    const add = (path: string, message: string) => errors.push({ layer: "reference", document: "component-definition", file, path, message });
    const unique = (path: string, uuid: unknown) => {
      if (typeof uuid !== "string") return;
      if (seen.has(uuid)) add(path, `uuid "${uuid}" is used twice in the package's Component Definitions`);
      seen.add(uuid);
    };
    unique("/component-definition/uuid", root.uuid);
    asArray(root.components).forEach((component, i) => {
      if (!isObject(component)) return;
      const cp = `/component-definition/components/${i}`;
      const componentUuid = typeof component.uuid === "string" ? component.uuid : "";
      unique(`${cp}/uuid`, component.uuid);
      if (componentUuid && !sspComponents.has(componentUuid)) add(`${cp}/uuid`, `component "${componentUuid}" is not a component of the SSP`);
      asArray(component["control-implementations"]).forEach((ci, j) => {
        if (!isObject(ci)) return;
        const ip = `${cp}/control-implementations/${j}`;
        unique(`${ip}/uuid`, ci.uuid);
        const source = typeof ci.source === "string" ? (ci.source.startsWith("./") ? ci.source.slice(2) : ci.source) : undefined;
        if (source !== PACKAGE_FILES.catalog) add(`${ip}/source`, `source ${JSON.stringify(ci.source)} does not resolve to ${PACKAGE_FILES.catalog} inside the package`);
        asArray(ci["implemented-requirements"]).forEach((req, k) => {
          if (!isObject(req)) return;
          const rp = `${ip}/implemented-requirements/${k}`;
          const control = typeof req["control-id"] === "string" ? req["control-id"] : "";
          unique(`${rp}/uuid`, req.uuid);
          if (control && !catalogIds.has(control)) add(`${rp}/control-id`, `control "${control}" is not in the Catalog`);
          asArray(req.statements).forEach((st, m) => {
            if (!isObject(st)) return;
            unique(`${rp}/statements/${m}/uuid`, st.uuid);
          });
        });
      });
    });
  }

  const requirements = asArray((isObject(ssp["control-implementation"]) ? ssp["control-implementation"] : {})["implemented-requirements"]);
  const sspPath = "/system-security-plan/control-implementation/implemented-requirements";
  const sspError = (path: string, message: string) => errors.push({ layer: "reference", document: "ssp", path, message });

  // First every export of the SSP, so a reference resolves wherever the item sits.
  /** export.provided uuid -> its component and Control; export.responsibilities uuid -> the same. */
  const provided = new Map<string, { component: unknown; control: string }>();
  const responsibilities = new Map<string, { component: unknown; control: string }>();
  const exportUuids = new Set<string>();
  const uniqueExport = (path: string, uuid: unknown) => {
    if (typeof uuid !== "string") return;
    if (exportUuids.has(uuid)) sspError(path, `export uuid "${uuid}" is used twice in the SSP`);
    exportUuids.add(uuid);
  };
  requirements.forEach((ir, i) => {
    if (!isObject(ir)) return;
    const control = typeof ir["control-id"] === "string" ? ir["control-id"] : "";
    asArray(ir["by-components"]).forEach((bc, j) => {
      if (!isObject(bc) || !isObject(bc.export)) return;
      const ep = `${sspPath}/${i}/by-components/${j}/export`;
      const own = new Set<string>();
      asArray(bc.export.provided).forEach((item, k) => {
        if (!isObject(item) || typeof item.uuid !== "string") return;
        uniqueExport(`${ep}/provided/${k}/uuid`, item.uuid);
        provided.set(item.uuid, { component: bc["component-uuid"], control });
        own.add(item.uuid);
      });
      asArray(bc.export.responsibilities).forEach((item, k) => {
        if (!isObject(item) || typeof item.uuid !== "string") return;
        uniqueExport(`${ep}/responsibilities/${k}/uuid`, item.uuid);
        responsibilities.set(item.uuid, { component: bc["component-uuid"], control });
        const link = item["provided-uuid"];
        if (typeof link === "string" && !own.has(link)) {
          sspError(`${ep}/responsibilities/${k}/provided-uuid`, `provided item "${link}" is not an export.provided item of the same by-component`);
        }
      });
    });
  });

  requirements.forEach((ir, i) => {
    if (!isObject(ir)) return;
    const control = typeof ir["control-id"] === "string" ? ir["control-id"] : "";
    asArray(ir["by-components"]).forEach((bc, j) => {
      if (!isObject(bc)) return;
      const bp = `${sspPath}/${i}/by-components/${j}`;
      asArray(bc.inherited).forEach((inh, k) => {
        if (!isObject(inh) || typeof inh["provided-uuid"] !== "string") return;
        const target = provided.get(inh["provided-uuid"]);
        const path = `${bp}/inherited/${k}/provided-uuid`;
        if (!target) sspError(path, `provided item "${inh["provided-uuid"]}" is not an export.provided item of the SSP`);
        else if (target.component !== bc["component-uuid"]) sspError(path, `provided item "${inh["provided-uuid"]}" is exported by another component than the by-component's`);
        else if (target.control !== control) sspError(path, `provided item "${inh["provided-uuid"]}" is for control "${target.control}", not "${control}"`);
      });
      asArray(bc.satisfied).forEach((sat, k) => {
        if (!isObject(sat) || typeof sat["responsibility-uuid"] !== "string") return;
        const target = responsibilities.get(sat["responsibility-uuid"]);
        const path = `${bp}/satisfied/${k}/responsibility-uuid`;
        if (!target) sspError(path, `responsibility "${sat["responsibility-uuid"]}" is not an export.responsibilities item of the SSP`);
        else if (target.control !== control) sspError(path, `responsibility "${sat["responsibility-uuid"]}" is for control "${target.control}", not "${control}"`);
      });
    });
  });
  return errors;
}

/** The statement ids of a Catalog (every part named `statement`), and the control each belongs to. */
function catalogStatements(catalog: unknown): Map<string, string> {
  const statements = new Map<string, string>();
  const walkParts = (parts: unknown, owner: string) =>
    asArray(parts).forEach((part) => {
      if (!isObject(part)) return;
      if (part.name === "statement" && typeof part.id === "string") statements.set(part.id, owner);
      walkParts(part.parts, owner);
    });
  const walkControl = (c: unknown) => {
    if (!isObject(c)) return;
    if (typeof c.id === "string") walkParts(c.parts, c.id);
    asArray(c.controls).forEach(walkControl);
  };
  const walkGroup = (g: unknown) => {
    if (!isObject(g)) return;
    asArray(g.controls).forEach(walkControl);
    asArray(g.groups).forEach(walkGroup);
  };
  const root = isObject(catalog) && isObject(catalog.catalog) ? catalog.catalog : {};
  asArray(root.controls).forEach(walkControl);
  asArray(root.groups).forEach(walkGroup);
  return statements;
}

/** Control ids a `reviewed-controls` block includes (only `include-controls` is supported, as for Profiles). */
function reviewedControlIds(reviewed: unknown, path: string, add: (path: string, message: string) => void) {
  const controls = new Set<string>();
  const selections = isObject(reviewed) ? asArray(reviewed["control-selections"]) : [];
  selections.forEach((sel, i) => {
    if (!isObject(sel)) return;
    if (sel["include-all"] !== undefined) add(`${path}/control-selections/${i}/include-all`, "unsupported: include-all (only include-controls is supported)");
    asArray(sel["include-controls"]).forEach((inc) => {
      if (isObject(inc) && typeof inc["control-id"] === "string") controls.add(inc["control-id"]);
    });
  });
  return controls;
}

/**
 * Reference checks of the Assessment Plan and Assessment Results (#454), run when the package holds them:
 * `import-ssp` is the package's `ssp.json` and `import-ap` its `assessment-plan.json`; every reviewed control and finding target
 * exists in the Catalog (a finding's statement belongs to a control the result reviewed); subjects name an SSP component; activities,
 * observations, risks and parties that are referred to are defined where they are referred to; and every Risk the SSP cites for
 * a Waived Control resolves to a risk of the Assessment Results.
 */
function assessmentReferenceErrors(pkg: OscalPackage, components: Set<string>): OscalValidationError[] {
  const errors: OscalValidationError[] = [];
  const hasPlan = pkg.assessmentPlan !== undefined;
  const hasResults = pkg.assessmentResults !== undefined;
  if (!hasPlan && !hasResults) return errors;
  const add = (document: OscalDocumentName, path: string, message: string) => errors.push({ layer: "reference", document, path, message });
  const catalogIds = catalogControlIds(pkg.catalog);
  const statements = catalogStatements(pkg.catalog);
  const resolvedControls = (document: OscalDocumentName, reviewed: unknown, path: string): Set<string> => {
    const ids = reviewedControlIds(reviewed, path, (p, m) => add(document, p, m));
    asArray(isObject(reviewed) ? reviewed["control-selections"] : undefined).forEach((sel, i) =>
      asArray(isObject(sel) ? sel["include-controls"] : undefined).forEach((inc, j) => {
        if (!isObject(inc)) return;
        const base = `${path}/control-selections/${i}/include-controls/${j}`;
        if (typeof inc["control-id"] === "string" && !catalogIds.has(inc["control-id"])) add(document, `${base}/control-id`, `control "${inc["control-id"]}" is not in the Catalog`);
        asArray(inc["statement-ids"]).forEach((sid, k) => {
          if (typeof sid !== "string") return;
          if (!statements.has(sid)) add(document, `${base}/statement-ids/${k}`, `statement "${sid}" is not in the Catalog`);
          else if (statements.get(sid) !== inc["control-id"]) add(document, `${base}/statement-ids/${k}`, `statement "${sid}" does not belong to control "${String(inc["control-id"])}"`);
        });
      }),
    );
    return ids;
  };
  const checkSubjects = (document: OscalDocumentName, subjects: unknown, path: string) =>
    asArray(subjects).forEach((subject, i) =>
      asArray(isObject(subject) ? subject["include-subjects"] : undefined).forEach((ref, j) => {
        if (isObject(ref) && ref.type === "component" && typeof ref["subject-uuid"] === "string" && !components.has(ref["subject-uuid"])) {
          add(document, `${path}/${i}/include-subjects/${j}/subject-uuid`, `component "${ref["subject-uuid"]}" is not defined in the SSP`);
        }
      }),
    );

  if (hasPlan) {
    const plan = (pkg.assessmentPlan as Json)["assessment-plan"] as Json;
    const e = hrefError(true, "assessment-plan", "/assessment-plan/import-ssp/href", (plan["import-ssp"] as Json | undefined)?.href, "ssp");
    if (e) errors.push(e);
    resolvedControls("assessment-plan", plan["reviewed-controls"], "/assessment-plan/reviewed-controls");
    checkSubjects("assessment-plan", plan["assessment-subjects"], "/assessment-plan/assessment-subjects");
    const activities = new Set(
      asArray(isObject(plan["local-definitions"]) ? plan["local-definitions"].activities : undefined).flatMap((a) => (isObject(a) && typeof a.uuid === "string" ? [a.uuid] : [])),
    );
    const walkTasks = (tasks: unknown, path: string) =>
      asArray(tasks).forEach((task, i) => {
        if (!isObject(task)) return;
        const tp = `${path}/${i}`;
        asArray(task["associated-activities"]).forEach((assoc, j) => {
          if (!isObject(assoc)) return;
          if (typeof assoc["activity-uuid"] === "string" && !activities.has(assoc["activity-uuid"])) {
            add("assessment-plan", `${tp}/associated-activities/${j}/activity-uuid`, `activity "${assoc["activity-uuid"]}" is not defined in the plan`);
          }
          checkSubjects("assessment-plan", assoc.subjects, `${tp}/associated-activities/${j}/subjects`);
        });
        checkSubjects("assessment-plan", task.subjects, `${tp}/subjects`);
        walkTasks(task.tasks, `${tp}/tasks`);
      });
    walkTasks(plan.tasks, "/assessment-plan/tasks");
  }

  if (hasResults) {
    const results = (pkg.assessmentResults as Json)["assessment-results"] as Json;
    const e = hrefError(hasPlan, "assessment-results", "/assessment-results/import-ap/href", (results["import-ap"] as Json | undefined)?.href, "assessment-plan");
    if (e) errors.push(e);
    const metadata = isObject(results.metadata) ? results.metadata : {};
    const parties = new Set(asArray(metadata.parties).flatMap((p) => (isObject(p) && typeof p.uuid === "string" ? [p.uuid] : [])));
    const riskUuids = new Set<string>();
    asArray(results.results).forEach((result, i) => {
      if (!isObject(result)) return;
      const rp = `/assessment-results/results/${i}`;
      const reviewed = resolvedControls("assessment-results", result["reviewed-controls"], `${rp}/reviewed-controls`);
      const observations = new Set(asArray(result.observations).flatMap((o) => (isObject(o) && typeof o.uuid === "string" ? [o.uuid] : [])));
      const risks = new Set(asArray(result.risks).flatMap((r) => (isObject(r) && typeof r.uuid === "string" ? [r.uuid] : [])));
      risks.forEach((u) => riskUuids.add(u));
      const checkOrigins = (origins: unknown, path: string) =>
        asArray(origins).forEach((origin, a) =>
          asArray(isObject(origin) ? origin.actors : undefined).forEach((actor, b) => {
            if (isObject(actor) && actor.type === "party" && typeof actor["actor-uuid"] === "string" && !parties.has(actor["actor-uuid"])) {
              add("assessment-results", `${path}/${a}/actors/${b}/actor-uuid`, `party "${actor["actor-uuid"]}" is not defined in the results' metadata`);
            }
          }),
        );
      const checkObservationRefs = (refs: unknown, path: string) =>
        asArray(refs).forEach((ref, j) => {
          if (isObject(ref) && typeof ref["observation-uuid"] === "string" && !observations.has(ref["observation-uuid"])) {
            add("assessment-results", `${path}/${j}/observation-uuid`, `observation "${ref["observation-uuid"]}" is not in this result`);
          }
        });
      asArray(result.observations).forEach((o, j) => {
        if (!isObject(o)) return;
        checkOrigins(o.origins, `${rp}/observations/${j}/origins`);
        asArray(o.subjects).forEach((s, k) => {
          if (isObject(s) && s.type === "component" && typeof s["subject-uuid"] === "string" && !components.has(s["subject-uuid"])) {
            add("assessment-results", `${rp}/observations/${j}/subjects/${k}/subject-uuid`, `component "${s["subject-uuid"]}" is not defined in the SSP`);
          }
        });
      });
      asArray(result.risks).forEach((r, j) => {
        if (!isObject(r)) return;
        checkOrigins(r.origins, `${rp}/risks/${j}/origins`);
        checkObservationRefs(r["related-observations"], `${rp}/risks/${j}/related-observations`);
      });
      asArray(result.findings).forEach((f, j) => {
        if (!isObject(f)) return;
        const fp = `${rp}/findings/${j}`;
        checkOrigins(f.origins, `${fp}/origins`);
        checkObservationRefs(f["related-observations"], `${fp}/related-observations`);
        asArray(f["related-risks"]).forEach((ref, k) => {
          if (isObject(ref) && typeof ref["risk-uuid"] === "string" && !risks.has(ref["risk-uuid"])) add("assessment-results", `${fp}/related-risks/${k}/risk-uuid`, `risk "${ref["risk-uuid"]}" is not in this result`);
        });
        const target = isObject(f.target) ? f.target : {};
        const id = target["target-id"];
        if (target.type === "statement-id" && typeof id === "string") {
          if (!statements.has(id)) add("assessment-results", `${fp}/target/target-id`, `statement "${id}" is not in the Catalog`);
          else if (!reviewed.has(statements.get(id)!)) add("assessment-results", `${fp}/target/target-id`, `statement "${id}" belongs to a control this result did not review`);
        }
      });
    });

    // Every Risk the SSP cites for a Waived Control must be one of the results' risks.
    const sspRoot = (pkg.ssp as Json)[ROOT_KEY.ssp] as Json;
    asArray((sspRoot["control-implementation"] as Json | undefined)?.["implemented-requirements"]).forEach((ir, i) =>
      asArray(isObject(ir) ? ir["by-components"] : undefined).forEach((bc, j) =>
        asArray(isObject(bc) ? bc.props : undefined).forEach((p, k) => {
          if (isObject(p) && p.name === "risk" && p.ns === OSCAL_APP_NS && typeof p.value === "string" && !riskUuids.has(p.value)) {
            add("ssp", `/system-security-plan/control-implementation/implemented-requirements/${i}/by-components/${j}/props/${k}/value`, `risk "${p.value}" (a Waived Control's Risk) is not a risk of the Assessment Results`);
          }
        }),
      ),
    );
  }
  return errors;
}

const poamRoot = (pkg: OscalPackage): Json | undefined =>
  pkg.poam !== undefined && isObject(pkg.poam) && isObject(pkg.poam[ROOT_KEY.poam]) ? (pkg.poam[ROOT_KEY.poam] as Json) : undefined;

/**
 * Reference checks of the POA&M (#456), run when the package holds one: `import-ssp` is the package's `ssp.json`; `system-id` is the
 * SSP's system id; every item relates to risks, findings and observations the POA&M defines; parties named in `origins` and
 * `logged-by` and roles named in `logged-by` are defined in its metadata; a risk whose uuid is also a risk of the Assessment Results
 * says the same status there (the same Risk can't be both open and closed in one package); no two entries share a uuid.
 */
function poamReferenceErrors(pkg: OscalPackage): OscalValidationError[] {
  const root = poamRoot(pkg);
  if (!root) return [];
  const errors: OscalValidationError[] = [];
  const add = (path: string, message: string) => errors.push({ layer: "reference", document: "poam", path, message });
  const base = "/plan-of-action-and-milestones";
  const e = hrefError(true, "poam", `${base}/import-ssp/href`, (root["import-ssp"] as Json | undefined)?.href, "ssp");
  if (e) errors.push(e);

  const sspRoot = (pkg.ssp as Json)[ROOT_KEY.ssp] as Json;
  const sspIds = asArray(isObject(sspRoot["system-characteristics"]) ? sspRoot["system-characteristics"]["system-ids"] : undefined).flatMap((x) =>
    isObject(x) && typeof x.id === "string" ? [x.id] : [],
  );
  const systemId = isObject(root["system-id"]) ? root["system-id"].id : undefined;
  if (typeof systemId === "string" && !sspIds.includes(systemId)) add(`${base}/system-id/id`, `system id "${systemId}" is not a system id of the SSP`);

  const metadata = isObject(root.metadata) ? root.metadata : {};
  const parties = new Set(asArray(metadata.parties).flatMap((p) => (isObject(p) && typeof p.uuid === "string" ? [p.uuid] : [])));
  const roles = new Set(asArray(metadata.roles).flatMap((r) => (isObject(r) && typeof r.id === "string" ? [r.id] : [])));
  const uuidsOf = (list: unknown) => new Set(asArray(list).flatMap((x) => (isObject(x) && typeof x.uuid === "string" ? [x.uuid] : [])));
  const risks = uuidsOf(root.risks);
  const findings = uuidsOf(root.findings);
  const observations = uuidsOf(root.observations);

  const seen = new Set<string>();
  const unique = (path: string, uuid: unknown) => {
    if (typeof uuid !== "string") return;
    if (seen.has(uuid)) add(path, `uuid "${uuid}" is used more than once in the POA&M`);
    seen.add(uuid);
  };
  const checkOrigins = (origins: unknown, path: string) =>
    asArray(origins).forEach((origin, a) =>
      asArray(isObject(origin) ? origin.actors : undefined).forEach((actor, b) => {
        if (isObject(actor) && actor.type === "party" && typeof actor["actor-uuid"] === "string" && !parties.has(actor["actor-uuid"])) {
          add(`${path}/${a}/actors/${b}/actor-uuid`, `party "${actor["actor-uuid"]}" is not defined in the POA&M's metadata`);
        }
      }),
    );
  const checkRefs = (list: unknown, key: string, defined: Set<string>, path: string, what: string) =>
    asArray(list).forEach((ref, i) => {
      if (isObject(ref) && typeof ref[key] === "string" && !defined.has(ref[key] as string)) add(`${path}/${i}/${key}`, `${what} "${ref[key]}" is not defined in the POA&M`);
    });

  const arRisks = new Map<string, unknown>();
  const results = pkg.assessmentResults !== undefined && isObject(pkg.assessmentResults) && isObject(pkg.assessmentResults["assessment-results"]) ? (pkg.assessmentResults["assessment-results"] as Json) : undefined;
  for (const result of asArray(results?.results)) for (const r of asArray(isObject(result) ? result.risks : undefined)) if (isObject(r) && typeof r.uuid === "string") arRisks.set(r.uuid, r.status);

  asArray(root.observations).forEach((o, i) => {
    if (!isObject(o)) return;
    unique(`${base}/observations/${i}/uuid`, o.uuid);
    checkOrigins(o.origins, `${base}/observations/${i}/origins`);
  });
  asArray(root.findings).forEach((f, i) => {
    if (!isObject(f)) return;
    unique(`${base}/findings/${i}/uuid`, f.uuid);
    checkOrigins(f.origins, `${base}/findings/${i}/origins`);
    checkRefs(f["related-observations"], "observation-uuid", observations, `${base}/findings/${i}/related-observations`, "observation");
    checkRefs(f["related-risks"], "risk-uuid", risks, `${base}/findings/${i}/related-risks`, "risk");
  });
  asArray(root.risks).forEach((r, i) => {
    if (!isObject(r)) return;
    const rp = `${base}/risks/${i}`;
    unique(`${rp}/uuid`, r.uuid);
    checkOrigins(r.origins, `${rp}/origins`);
    checkRefs(r["related-observations"], "observation-uuid", observations, `${rp}/related-observations`, "observation");
    if (typeof r.uuid === "string" && arRisks.has(r.uuid) && arRisks.get(r.uuid) !== r.status) {
      add(`${rp}/status`, `risk "${r.uuid}" is "${String(r.status)}" here but "${String(arRisks.get(r.uuid))}" in the Assessment Results`);
    }
    asArray(r.remediations).forEach((rem, j) => {
      if (!isObject(rem)) return;
      unique(`${rp}/remediations/${j}/uuid`, rem.uuid);
      asArray(rem.tasks).forEach((t, k) => isObject(t) && unique(`${rp}/remediations/${j}/tasks/${k}/uuid`, t.uuid));
    });
    const log = isObject(r["risk-log"]) ? r["risk-log"] : {};
    asArray(log.entries).forEach((entry, j) => {
      if (!isObject(entry)) return;
      const ep = `${rp}/risk-log/entries/${j}`;
      unique(`${ep}/uuid`, entry.uuid);
      asArray(entry["logged-by"]).forEach((by, k) => {
        if (!isObject(by)) return;
        if (typeof by["party-uuid"] === "string" && !parties.has(by["party-uuid"])) add(`${ep}/logged-by/${k}/party-uuid`, `party "${by["party-uuid"]}" is not defined in the POA&M's metadata`);
        if (typeof by["role-id"] === "string" && !roles.has(by["role-id"])) add(`${ep}/logged-by/${k}/role-id`, `role "${by["role-id"]}" is not defined in the POA&M's metadata`);
      });
    });
  });
  asArray(root["poam-items"]).forEach((item, i) => {
    if (!isObject(item)) return;
    const ip = `${base}/poam-items/${i}`;
    unique(`${ip}/uuid`, item.uuid);
    checkRefs(item["related-risks"], "risk-uuid", risks, `${ip}/related-risks`, "risk");
    checkRefs(item["related-findings"], "finding-uuid", findings, `${ip}/related-findings`, "finding");
    checkRefs(item["related-observations"], "observation-uuid", observations, `${ip}/related-observations`, "observation");
  });
  return errors;
}

/** The Component Definitions of a package, each with its file name: the Organization's, then the Providers' (#469). */
const componentDefinitions = (pkg: OscalPackage): { file: string; doc: unknown }[] => [
  ...(pkg.organizationComponentDefinition === undefined ? [] : [{ file: ORGANIZATION_COMPONENT_DEFINITION_FILE, doc: pkg.organizationComponentDefinition }]),
  ...(pkg.providerComponentDefinitions ?? []).map((p) => ({ file: p.file, doc: p.document })),
];

const packageDocuments = (pkg: OscalPackage): { name: OscalDocumentName; doc: unknown; file?: string }[] =>
  [
    { name: "catalog", doc: pkg.catalog },
    { name: "profile", doc: pkg.profile },
    { name: "ssp", doc: pkg.ssp },
    ...componentDefinitions(pkg).map(({ file, doc }) => ({ name: "component-definition" as const, doc, file })),
    { name: "assessment-plan", doc: pkg.assessmentPlan },
    { name: "assessment-results", doc: pkg.assessmentResults },
    { name: "poam", doc: pkg.poam },
  ].filter((d) => d.doc !== undefined) as { name: OscalDocumentName; doc: unknown; file?: string }[];

const withFile = (file: string | undefined) => (e: OscalValidationError): OscalValidationError => (file === undefined ? e : { ...e, file });

/** Validates a package. Reference and allowed-value checks run only if every document passes the schema. */
export function validateOscalPackage(pkg: OscalPackage): OscalValidationError[] {
  const schema = [
    ...(["catalog", "profile", "ssp"] as const).flatMap((name) => schemaErrors(name, pkg[name])),
    ...componentDefinitions(pkg).flatMap(({ file, doc }) => schemaErrors("component-definition", doc).map(withFile(file))),
    ...(pkg.assessmentPlan === undefined ? [] : schemaErrors("assessment-plan", pkg.assessmentPlan)),
    ...(pkg.assessmentResults === undefined ? [] : schemaErrors("assessment-results", pkg.assessmentResults)),
    ...(pkg.poam === undefined ? [] : schemaErrors("poam", pkg.poam)),
  ];
  if (schema.length > 0) return schema;
  return [...referenceErrors(pkg), ...packageDocuments(pkg).flatMap(({ name, doc, file }) => allowedValueErrors(name, doc).map(withFile(file)))];
}

/**
 * Values outside NIST's lists in fields where the Metaschema allows other values (not errors; see `allowed-values.ts`).
 * The app fills these fields from NIST's own values, so tests on built packages expect none.
 */
export function packageExtensibleValueNotes(pkg: OscalPackage): OscalValidationError[] {
  return packageDocuments(pkg).flatMap(({ name, doc, file }) => extensibleValueNotes(name, doc).map(withFile(file)));
}

/** The catalogs a Mapping Collection refers to, as documents (`{ catalog: … }`). */
export type MappingCollectionCatalogs = { source: unknown; target: unknown };

/** Reference checks of a Mapping Collection (#472): its catalogs, its ids and its parties. Expects a document that passed the schema. */
export function mappingCollectionReferenceErrors(doc: unknown, catalogs: MappingCollectionCatalogs): OscalValidationError[] {
  const errors: OscalValidationError[] = [];
  const add = (path: string, message: string) => errors.push({ layer: "reference", document: "mapping-collection", path, message });
  const root = isObject(doc) && isObject(doc["mapping-collection"]) ? doc["mapping-collection"] : {};
  const base = "/mapping-collection";
  const sourceIds = catalogControlIds(catalogs.source);
  const targetIds = catalogControlIds(catalogs.target);
  const metadata = isObject(root.metadata) ? root.metadata : {};
  const parties = new Set(asArray(metadata.parties).flatMap((p) => (isObject(p) && typeof p.uuid === "string" ? [p.uuid] : [])));
  const roles = new Set(asArray(metadata.roles).flatMap((r) => (isObject(r) && typeof r.id === "string" ? [r.id] : [])));

  const provenance = isObject(root.provenance) ? root.provenance : {};
  asArray(provenance["responsible-parties"]).forEach((rp, i) => {
    if (!isObject(rp)) return;
    const p = `${base}/provenance/responsible-parties/${i}`;
    if (typeof rp["role-id"] === "string" && !roles.has(rp["role-id"])) add(`${p}/role-id`, `role "${rp["role-id"]}" is not defined in the metadata`);
    asArray(rp["party-uuids"]).forEach((u, j) => typeof u === "string" && !parties.has(u) && add(`${p}/party-uuids/${j}`, `party "${u}" is not defined in the metadata`));
  });

  const seen = new Set<string>();
  const unique = (path: string, uuid: unknown) => {
    if (typeof uuid !== "string") return;
    if (seen.has(uuid)) add(path, `uuid "${uuid}" is used more than once in the Mapping Collection`);
    seen.add(uuid);
  };
  const mappings = Array.isArray(root.mappings) ? root.mappings : root.mappings === undefined ? [] : [root.mappings];
  mappings.forEach((mapping, m) => {
    if (!isObject(mapping)) return;
    const mp = `${base}/mappings/${m}`;
    unique(`${mp}/uuid`, mapping.uuid);
    for (const [key, expected, who] of [["source-resource", "catalog.json", "source"], ["target-resource", "framework-catalog.json", "target"]] as const) {
      const ref = isObject(mapping[key]) ? mapping[key] : {};
      if (ref.type !== "catalog") add(`${mp}/${key}/type`, `the ${who} resource must be a catalog (a profile is not supported)`);
      if (ref.href !== expected) add(`${mp}/${key}/href`, `href ${JSON.stringify(ref.href)} must be ${JSON.stringify(expected)}, the ${who} catalog's file name`);
    }
    asArray(mapping.maps).forEach((entry, e) => {
      if (!isObject(entry)) return;
      const ep = `${mp}/maps/${e}`;
      unique(`${ep}/uuid`, entry.uuid);
      for (const [key, ids, where] of [["sources", sourceIds, "source"], ["targets", targetIds, "target"]] as const) {
        asArray(entry[key]).forEach((item, i) => {
          if (!isObject(item)) return;
          if (item.type !== "control") add(`${ep}/${key}/${i}/type`, `unsupported: ${JSON.stringify(item.type)} (only control items are supported)`);
          else if (typeof item["id-ref"] === "string" && !ids.has(item["id-ref"])) add(`${ep}/${key}/${i}/id-ref`, `control "${item["id-ref"]}" is not in the ${where} catalog`);
        });
      }
    });
  });
  return errors;
}

/**
 * Validates a Mapping Collection (#472) against the pinned schema, the two catalogs it maps between, and the Metaschema's allowed
 * values. Reference and allowed-value checks run only if the document passes the schema.
 */
export function validateMappingCollection(doc: unknown, catalogs: MappingCollectionCatalogs): OscalValidationError[] {
  const schema = schemaErrors("mapping-collection", doc);
  if (schema.length > 0) return schema;
  return [...mappingCollectionReferenceErrors(doc, catalogs), ...allowedValueErrors("mapping-collection", doc)];
}
