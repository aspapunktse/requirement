/**
 * The OSCAL Mapping Collection of one Published Framework version (#472): its reviewed Control Mappings, from the Control
 * Library's Catalog (the source) to that Framework's Catalog (the target, #471). A standalone document like the Framework Catalog,
 * never part of an OSCAL Package.
 *
 * What is exported (product owner, #472):
 *   - only Control ↔ Requirement mappings; no crosswalk between two Frameworks derived through shared Controls;
 *   - only **reviewed** mappings: those the Framework Owner signed off and that say the same now (`mapping-review.ts`). An
 *     unreviewed mapping (added, or changed in Coverage, relationship or rationale since the sign-off) is left out;
 *   - the relationship of a mapping is the person's override, else the default of its Coverage (Full `superset-of`, Partial
 *     `intersects-with`), with the matching rationale `semantic` and the method `human`.
 *
 * Ids: a source id is `controlId(Control.code)` as in the Control Library Catalog, a target id `controlId(Requirement.code)` as in
 * the Framework Catalog. The document follows ADR 0017: the root `uuid` is fresh for each generation, the stable identity of one
 * Framework's collection is its `document-ids` entry, the single `mapping` has a uuid derived from the Framework and each entry
 * (`map`) one from its Control Mapping, and no record id ever appears. The two Catalogs are referred to by the file names a
 * package uses (`catalog.json`) and the Framework Catalog download (`framework-catalog.json`), each with the stable document id
 * of the Catalog as a prop, so a recipient can bind them without relying on the file names.
 */
import { randomUUID } from "node:crypto";
import type { ControlCoverage } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { controlId, documentId, oscalUuid, OSCAL_APP_NS } from "@/lib/oscal/ids";
import { OSCAL_VERSION, UNKNOWN_COMMIT, DOCUMENT_ID_SCHEME, UNRELEASED_DOCUMENT_VERSION } from "@/lib/oscal/package-builder";
import { effectiveRelationship, RELATIONSHIP_TOKEN } from "@/lib/mapping-relationship";
import { isReviewed, REVIEWABLE_MAPPING_SELECT, signOffStatus, toReviewable, type ReviewableMapping } from "@/lib/mapping-review";
import appPackage from "../../../package.json";

/** The hrefs the collection gives its source and target Catalogs: the in-package name of the Control Library Catalog, and the Framework Catalog. */
export const MAPPING_SOURCE_HREF = "catalog.json";
export const MAPPING_TARGET_HREF = "framework-catalog.json";

/** The role id of the Framework Owner in the collection's metadata, who signs it off. */
export const FRAMEWORK_OWNER_ROLE = { id: "framework-owner", title: "Framework Owner" };

/** `coverage.target-coverage` per Coverage. Full is the whole Requirement. Partial has no measured share: 0.5 is a qualitative estimate, marked `arbitrary`. */
export const TARGET_COVERAGE: Record<ControlCoverage, number> = { FULL: 1, PARTIAL: 0.5 };

export type MappingCollectionInput = {
  framework: { id: string; name: string; version: string };
  /** Every Control Mapping of the Framework; the builder exports those that are reviewed. */
  mappings: ReviewableMapping[];
  /** The latest sign-off, or null when never signed off. `by` is null if that User no longer exists. */
  signOff: { at: Date; by: { id: string; name: string } | null; current: boolean } | null;
};

const prop = (name: string, value: string) => ({ name, ns: OSCAL_APP_NS, value });
const byText = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/**
 * The Mapping Collection document (`{ mapping-collection: … }`), as of `now`; null when no mapping is reviewed (a collection
 * needs at least one entry, so there is nothing to export).
 */
export function buildMappingCollection(input: MappingCollectionInput, now: Date, newUuid: () => string = randomUUID) {
  const { framework, signOff } = input;
  const reviewed = input.mappings
    .filter(isReviewed)
    .sort((a, b) => byText(a.requirementCode, b.requirementCode) || byText(a.controlCode, b.controlCode));
  if (reviewed.length === 0) return null;
  const complete = signOff?.current === true && reviewed.length === input.mappings.length;
  const label = `${framework.name} ${framework.version}`;

  const map = (m: ReviewableMapping) => ({
    uuid: oscalUuid("MappingEntry", m.id),
    relationship: RELATIONSHIP_TOKEN[effectiveRelationship(m)],
    sources: [{ type: "control", "id-ref": controlId(m.controlCode) }],
    targets: [{ type: "control", "id-ref": controlId(m.requirementCode) }],
    coverage: { ...(m.coverage === "PARTIAL" && { "generation-method": "arbitrary" }), "target-coverage": TARGET_COVERAGE[m.coverage] },
    props: [prop("coverage", m.coverage === "FULL" ? "full" : "partial"), prop("relationship-source", m.relationshipOverride ? "override" : "default")],
    ...(m.rationale?.trim() && { remarks: m.rationale.trim() }),
  });

  const owner = signOff?.by ?? null;
  const description =
    `Mappings from the controls of the Control Library catalog to the requirements of ${label}. Each entry is a Control Mapping that the ` +
    `Framework Owner has signed off. The relationship is set-theoretic, from the control (source) to the requirement (target): ` +
    `superset-of where the control covers the whole requirement, intersects-with where it covers part of it, unless a person chose ` +
    `another relationship (the relationship-source prop says which). Mappings added or changed since the sign-off are not included.`;

  return {
    "mapping-collection": {
      uuid: newUuid(),
      metadata: {
        title: `${label}: Control Library mapping`,
        "last-modified": now.toISOString(),
        version: UNRELEASED_DOCUMENT_VERSION,
        "oscal-version": OSCAL_VERSION,
        props: [
          prop("exporter", "requirement"),
          prop("exporter-version", appPackage.version),
          prop("app-commit", process.env.VERCEL_GIT_COMMIT_SHA || UNKNOWN_COMMIT),
          prop("framework-name", framework.name),
          prop("framework-version", framework.version),
        ],
        "document-ids": [{ scheme: DOCUMENT_ID_SCHEME, identifier: documentId("mapping-collection", framework.id) }],
        ...(owner && {
          roles: [FRAMEWORK_OWNER_ROLE],
          parties: [{ uuid: oscalUuid("User", owner.id), type: "person", name: owner.name }],
        }),
      },
      provenance: {
        method: "human",
        "matching-rationale": "semantic",
        status: complete ? "complete" : "not-complete",
        "mapping-description": description,
        ...(owner && { "responsible-parties": [{ "role-id": FRAMEWORK_OWNER_ROLE.id, "party-uuids": [oscalUuid("User", owner.id)] }] }),
        props: [
          prop("sign-off", signOff ? (signOff.current ? "current" : "changed-since-sign-off") : "none"),
          ...(signOff ? [prop("signed-off-at", signOff.at.toISOString())] : []),
          prop("mappings-exported", String(reviewed.length)),
          prop("mappings-not-reviewed", String(input.mappings.length - reviewed.length)),
        ],
      },
      mappings: [
        {
          uuid: oscalUuid("Mapping", framework.id),
          method: "human",
          "matching-rationale": "semantic",
          status: complete ? "complete" : "not-complete",
          "source-resource": { type: "catalog", href: MAPPING_SOURCE_HREF, props: [prop("document-id", documentId("catalog"))] },
          "target-resource": { type: "catalog", href: MAPPING_TARGET_HREF, props: [prop("document-id", documentId("framework-catalog", framework.id))] },
          maps: reviewed.map(map),
        },
      ],
    },
  };
}

export type MappingCollection = NonNullable<ReturnType<typeof buildMappingCollection>>;

export type MappingCollectionResult =
  | { found: false }
  | { found: true; framework: { name: string; version: string }; collection: MappingCollection | null };

/** Loads a Published Framework, its Control Mappings and its sign-off in one snapshot and builds its collection; `found: false` for an unknown or Draft Framework. */
export async function loadMappingCollection(id: string, now: Date): Promise<MappingCollectionResult> {
  const loaded = await prisma.$transaction(async (tx) => {
    const framework = await tx.framework.findFirst({
      where: { id, status: "PUBLISHED" },
      select: {
        id: true,
        name: true,
        version: true,
        mappingsSignedOffAt: true,
        mappingsSignedOffDigest: true,
        mappingsSignedOffBy: { select: { id: true, name: true } },
      },
    });
    if (!framework) return null;
    const rows = await tx.controlMapping.findMany({ where: { requirement: { frameworkId: id } }, select: REVIEWABLE_MAPPING_SELECT });
    return { framework, mappings: rows.map(toReviewable) };
  }, READ_SNAPSHOT);
  if (!loaded) return { found: false };
  const { framework, mappings } = loaded;
  const status = signOffStatus(framework, mappings);
  const collection = buildMappingCollection(
    {
      framework,
      mappings,
      signOff: framework.mappingsSignedOffAt ? { at: framework.mappingsSignedOffAt, by: framework.mappingsSignedOffBy, current: status === "current" } : null,
    },
    now,
  );
  return { found: true, framework, collection };
}
