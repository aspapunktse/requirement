/**
 * The OSCAL Package builder (#442, PRD #440, ADR 0017). Two halves:
 *
 * - `loadOscalPackage(systemId, user)` reads one consistent snapshot (a single RepeatableRead transaction, every query on `tx`)
 *   and applies the System visibility rule; it is the only part that knows the data model.
 * - `buildOscalPackage(snapshot, now)` turns plain rows into the three documents (Catalog, OSCAL Profile, System Security Plan)
 *   as plain objects. Pure apart from `randomUUID` for the document UUIDs, which a caller can replace.
 *
 * Each requirement carries the Control's EFFECTIVE status (#443): the same `inheritanceSourcesFor` + `resolveEffectiveStatus`
 * the System page runs, over inputs read inside the same snapshot, so the SSP can never disagree with the page.
 * People (#444) appear by name and role only, never by email: the System's owner and Business System Owner, and the user who
 * exported. Their party UUIDs derive from the User's id (`oscalUuid("User", id)`, one party per User whatever the roles).
 *
 * Components (UUIDs derive from stable record ids, ADR 0017):
 * - `this-system`: `oscalUuid("System", systemId)`;
 * - the Organization (one, always present): `oscalUuid("Organization", "organization")`;
 * - one per Provider the System depends on: `oscalUuid("System", providerId)`, the Provider's own System UUID, so the same
 *   record keeps one identity whichever package it appears in. A Provider is shown by name only (all a dependent may know).
 */
import { randomUUID } from "node:crypto";
import type { Prisma, ControlApplicability, ControlAssessmentStatus, DataLocation, ImpactLevel, OnboardingStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScope } from "@/lib/effective-framework-scope";
import { getApplicableControls } from "@/lib/control-assessments";
import {
  inheritanceSourcesFor,
  isSharedSource,
  resolveEffectiveStatus,
  sourceHalfMissing,
  type ProviderSource,
  type ResolvedSource,
} from "@/lib/effective-status";
import { loadOrganizationStatuses, loadProviderSources, toOwnAssessment } from "@/lib/effective-status-data";
import { DATA_LOCATION_LABELS } from "@/lib/vendor-detail-labels";
import {
  controlId,
  documentId,
  offeringDescription,
  OSCAL_APP_NS,
  oscalUuid,
  providerComponentDefinitionFile,
  ORGANIZATION_COMPONENT_DEFINITION_FILE,
  type DocumentKind,
} from "@/lib/oscal/ids";
import { effectiveExpiry, noteHasTextBeyondUrls } from "@/lib/evidence";
import { buildAssessmentDocuments, type AuditPerson, type OscalAuditSnapshot, type OscalRisk } from "@/lib/oscal/assessment-builder";
import { buildPoam, POAM_STATUSES, type OscalPoamRisk } from "@/lib/oscal/poam-builder";
import { safeHttpUrl } from "@/lib/check-up-response-rules";
import appPackage from "../../../package.json";

export type { OscalAuditSnapshot } from "@/lib/oscal/assessment-builder";

export const OSCAL_VERSION = "1.2.3";
/**
 * Where the documents sit in the zip, and what they call each other (relative, no `./`). The validator's in-package href
 * convention (`PACKAGE_FILES` in validate.ts) is the same; it is not imported here because it pulls in ajv, a dev dependency.
 */
export const PACKAGE_FILES = { catalog: "catalog.json", profile: "profile.json", ssp: "ssp.json", organizationComponentDefinition: ORGANIZATION_COMPONENT_DEFINITION_FILE, assessmentPlan: "assessment-plan.json", assessmentResults: "assessment-results.json", poam: "poam.json" } as const;
export { OSCAL_APP_NS };
/** The `scheme` of the app's `metadata.document-ids`: a URI under the app namespace. */
export const DOCUMENT_ID_SCHEME = `${OSCAL_APP_NS}/document-id`;
/** `metadata.version` of a document that is not a stored release (an on-demand download). The app's own version is the `exporter-version` prop, never this. */
export const UNRELEASED_DOCUMENT_VERSION = "unreleased";
/** A stored release of the package, for the releases of #453: its version and when it was published, and the releases before it (oldest first). */
export type OscalRelease = {
  version: string;
  published: Date;
  previous: Array<{ version: string; published: Date; lastModified: Date }>;
};
export const NO_DESCRIPTION_TEXT = "No implementation description recorded.";
/** What the commit prop says when the build does not know its commit (a local run, a test). One place, so it is never invented elsewhere. */
export const UNKNOWN_COMMIT = "unknown";
/** Responsible-party role ids and titles (the app's own role names). */
const ROLE = {
  owner: { id: "system-owner", title: "System Owner" },
  businessOwner: { id: "business-system-owner", title: "Business System Owner" },
  exporter: { id: "exporting-user", title: "Exporting user" },
} as const;
const IMPACT_NAMES: Record<ImpactLevel, string> = { LOW: "Low", MODERATE: "Moderate", HIGH: "High", CRITICAL: "Critical" };

/**
 * The authorization boundary text, generated from the System's record and saying so. Deployment Facets, Data Location and
 * Provider dependencies only; there is no stored boundary text.
 */
export function boundaryDescription(system: OscalSnapshot["system"], providers: { name: string }[]): string {
  const list = (items: string[], none: string) => (items.length > 0 ? items.join(", ") : none);
  const names = (xs: string[]) => [...xs].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return [
    "Generated from the System's record, not written by hand:",
    `Deployment Facets: ${list(names(system.deploymentFacets), "none declared")}.`,
    `Data Location: ${system.dataLocation ? DATA_LOCATION_LABELS[system.dataLocation] : "not declared"}.`,
    `Provider dependencies: ${list(names(providers.map((p) => p.name)), "none")}.`,
  ].join(" ");
}


/** One Evidence record and, for a DOCUMENT, what the System's document holds (never its bytes). */
export type OscalEvidence = {
  id: string;
  kind: "LINK" | "DOCUMENT";
  url: string | null;
  title: string | null;
  description: string | null;
  collectedAt: Date;
  expiresAt: Date | null;
  /** DOCUMENT: null when the document was deleted since. */
  document: { documentRequirementId: string; link: string | null; file: { fileName: string; contentType: string; sha256: string | null } | null } | null;
};

/** The rows the package is built from. */
export type OscalSnapshot = {
  system: {
    id: string;
    name: string;
    description: string | null;
    status: OnboardingStatus;
    informationTypes: { id: string; name: string; description: string | null; sensitivityLevel: number; sensitivityLabel: string }[];
    /** The names of the Deployment Facets the System declares. */
    deploymentFacets: string[];
    dataLocation: DataLocation | null;
    integrityImpactLevel: ImpactLevel | null;
    availabilityImpactLevel: ImpactLevel | null;
    /** By id and name only; never an email. */
    owner: { id: string; name: string };
    businessSystemOwner: { id: string; name: string } | null;
  };
  /** The user who exports, by id and name only; null if the user row is gone. */
  exportedBy: { id: string; name: string } | null;
  /** Every Control in the Control Library. */
  controls: { id: string; code: string; title: string; description: string; applicability: ControlApplicability; /** Months Evidence on it stays valid (#455); null = never expires. */ evidenceValidityMonths?: number | null }[];
  /** The ids of the Controls applicable to the System (a subset of `controls`). */
  applicableControlIds: string[];
  /** The System's own Control Assessments. A Control without one reads as untouched Not Started. */
  assessments: {
    id: string;
    controlId: string;
    status: ControlAssessmentStatus;
    notes: string | null;
    evidence: string | null;
    /** The Assessment's Evidence records (#455). */
    evidenceItems?: OscalEvidence[];
    /** A person set it (`assessedById` is not null); decides whether an inherited status is overridden. */
    personSet: boolean;
  }[];
  /** The Organization's implementation of each Control it has recorded one for (a Control with no row reads as Not Started). */
  organizationImplementations: { controlId: string; status: ControlAssessmentStatus; description: string | null }[];
  /**
   * Every Organization Control Implementation (not only the System's), for the Organization's Component Definition (#469): it is one
   * document for all Systems. Absent in a hand-built snapshot, which then has none.
   */
  organizationDefinitions?: { id: string; controlId: string; status: ControlAssessmentStatus; description: string | null }[];
  /** Every Control Offering of the Providers the System depends on, for each Provider's Component Definition (#469). Absent in a hand-built snapshot. */
  providerOfferings?: { id: string; providerId: string; controlId: string; type: "FULL" | "SHARED"; customerResponsibility: string | null }[];
  /** The Providers the System depends on, by name only. */
  providers: { id: string; name: string; onboarded: boolean }[];
  /** The Offerings that reach the System, as `loadProviderSources` gives them. */
  providerSources: { controlId: string; source: ProviderSource }[];
  /** The Risks auto-opened from a Control Assessment of the System (`Risk.controlAssessmentId` set). */
  assessmentRisks: { id: string; controlAssessmentId: string; createdAt: Date }[];
  /** The System's most recent closed Internal Audit (or the one a release names) with its Check-ups (#454); absent when it has none, and then the package has no Assessment Plan or Assessment Results. */
  audit?: OscalAuditSnapshot;
  /** The System's OPEN and ACCEPTED Risks with deadline, milestones and status history (#456); the POA&M is made from them, and absent when there are none. */
  poamRisks?: OscalPoamRisk[];
};

/** The documents, as plain objects: the Catalog, Profile and SSP, the Organization's Component Definition and one per Provider with Control Offerings (#469), plus an Assessment Plan and Assessment Results when the snapshot has a closed Internal Audit (#454) and a POA&M when it has an OPEN or ACCEPTED Risk (#456). */
export type OscalPackage = ReturnType<typeof buildOscalPackage>;

export type OscalPackageResult =
  | { kind: "ok"; system: { id: string; name: string }; pkg: OscalPackage }
  | { kind: "not-found" }
  | { kind: "closed"; status: OnboardingStatus };

/** OSCAL `implementation-status` per Control Assessment status; Not Started and Waived have none (never a claim that doesn't exist). */
export const IMPLEMENTATION_STATE: Record<ControlAssessmentStatus, string | null> = {
  FULFILLED: "implemented",
  IN_PROGRESS: "partial",
  NOT_APPLICABLE: "not-applicable",
  NOT_STARTED: null,
  WAIVED: null,
};

/** SSP `status.state`: Onboarded is operational; Draft, In Review and Approved are still under development. */
export function systemState(status: OnboardingStatus): "operational" | "under-development" {
  return status === "ONBOARDED" ? "operational" : "under-development";
}

const prop = (name: string, value: string) => ({ name, ns: OSCAL_APP_NS, value });

type Person = { id: string; name: string; roles: (typeof ROLE)[keyof typeof ROLE][] };

/** Parties, roles and responsible parties for `people`: one party per User (UUID from the User's id), name only. Empty when nobody. */
function peopleMetadata(people: Person[]) {
  if (people.length === 0) return {};
  const roles = [...new Map(people.flatMap((p) => p.roles).map((r) => [r.id, r])).values()];
  return {
    roles: roles.map((r) => ({ id: r.id, title: r.title })),
    parties: people.map((p) => ({ uuid: oscalUuid("User", p.id), type: "person", name: p.name })),
    "responsible-parties": roles.map((r) => ({
      "role-id": r.id,
      "party-uuids": people.filter((p) => p.roles.some((x) => x.id === r.id)).map((p) => oscalUuid("User", p.id)),
    })),
  };
}

function metadata(title: string, now: Date, people: Person[], kind: DocumentKind, subjectId: string, release?: OscalRelease) {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA || UNKNOWN_COMMIT;
  return {
    title,
    ...(release && { published: release.published.toISOString() }),
    "last-modified": now.toISOString(),
    version: release?.version ?? UNRELEASED_DOCUMENT_VERSION,
    ...(release && release.previous.length > 0 && {
      revisions: release.previous.map((r) => ({ published: r.published.toISOString(), "last-modified": r.lastModified.toISOString(), version: r.version })),
    }),
    "oscal-version": OSCAL_VERSION,
    props: [prop("exporter", "requirement"), prop("exporter-version", appPackage.version), prop("app-commit", commit)],
    "document-ids": [{ scheme: DOCUMENT_ID_SCHEME, identifier: documentId(kind, subjectId) }],
    ...peopleMetadata(people),
  };
}

/** What a Control Assessment says about the work: notes and evidence; null when it says nothing. A Not Applicable Control's notes are its rationale (remarks), not a description. */
function ownText(a: OscalSnapshot["assessments"][number] | undefined): string | null {
  if (!a) return null;
  // The Evidence note is printed only when it says something beyond URLs that are already Evidence records (those become
  // back-matter resources), so a backfilled link isn't printed twice.
  const note = a.evidence?.trim();
  const printsNote = note && noteHasTextBeyondUrls(note, (a.evidenceItems ?? []).flatMap((e) => (e.url ? [e.url] : [])));
  const parts = [a.status === "NOT_APPLICABLE" ? null : a.notes?.trim(), printsNote ? `Evidence: ${note}` : null].filter(Boolean);
  return parts.length > 0 ? parts.join("\n\n") : null;
}

/** The back-matter resource of one Evidence record: stable UUID, title, collected and expiry props, and its link (with media type and SHA-256 for a stored file). */
function evidenceResource(systemId: string, e: OscalEvidence, validityMonths: number | null) {
  const expiry = effectiveExpiry(e, validityMonths);
  const file = e.document?.file;
  const href =
    e.kind === "LINK" ? e.url : file ? `/api/systems/${systemId}/documents/${e.document!.documentRequirementId}/file` : (e.document?.link ?? null);
  return {
    uuid: oscalUuid("Evidence", e.id),
    title: e.title?.trim() || e.url || "Evidence",
    ...(e.description?.trim() && { description: e.description.trim() }),
    props: [prop("evidence-kind", e.kind), prop("collected", e.collectedAt.toISOString()), ...(expiry ? [prop("expires", expiry.toISOString())] : [])],
    ...(href && {
      rlinks: [
        {
          href,
          ...(file && { "media-type": file.contentType }),
          ...(file?.sha256 && { hashes: [{ algorithm: "SHA-256", value: file.sha256 }] }),
        },
      ],
    }),
  };
}

/** The Provider's half of an Offering as an OSCAL state: satisfied is implemented; a Fulfilled half that is pending (Provider not Onboarded, Control no longer applies) is only planned. */
function providerHalfState(source: ProviderSource): string | null {
  if (sourceHalfMissing(source) === null) return "implemented";
  const state = IMPLEMENTATION_STATE[source.status];
  return state === "implemented" ? "planned" : state;
}

/** The Risk of a Waived Control: of those linked to its Assessment the oldest (`createdAt`, then id), whatever its status. */
export function riskOfAssessment(risks: OscalSnapshot["assessmentRisks"], assessmentId: string): string | undefined {
  return risks
    .filter((r) => r.controlAssessmentId === assessmentId)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0]?.id;
}

const SHARED_RESPONSIBILITY_TEXT = "The dependent System implements the rest of this Control.";

type Inherited = { uuid: string; "provided-uuid": string; description: string };
type Satisfied = { uuid: string; "responsibility-uuid": string; description: string };
type Exported = { provided: { uuid: string; description: string }[]; responsibilities?: { uuid: string; description: string; "provided-uuid": string }[] };

/**
 * The OSCAL uuids of the linkage (#469, ADR 0017), derived from the record ids. The SSP's `inherited.provided-uuid` and
 * `satisfied.responsibility-uuid` must name an `export.provided` / `export.responsibilities` item of the leveraged system (the NIST
 * metaschema), so the Provider's and the Organization's by-component in the System's SSP carries an `export`, and these are its
 * uuids: `providedUuid` for a Control Offering, `responsibilityUuid` for the responsibility of a Shared one, `organizationProvidedUuid`
 * for an Organization Control Implementation. The Component Definition keeps its own uuids (`...DefinitionUuid`) for the same records.
 */
export const providedUuid = (offeringId: string): string => oscalUuid("ControlOfferingProvided", offeringId);
export const responsibilityUuid = (offeringId: string): string => oscalUuid("ControlOfferingResponsibility", offeringId);
export const organizationProvidedUuid = (implementationId: string): string => oscalUuid("OrganizationControlImplementationProvided", implementationId);
export const providedDefinitionUuid = (offeringId: string): string => oscalUuid("ControlOffering", offeringId);
export const responsibilityDefinitionUuid = (offeringId: string): string => oscalUuid("ControlOfferingResponsibilityStatement", offeringId);
export const organizationDefinitionUuid = (implementationId: string): string => oscalUuid("OrganizationControlImplementation", implementationId);

/** Row data to the documents. */
export function buildOscalPackage(snapshot: OscalSnapshot, now: Date, newUuid: () => string = randomUUID, release?: OscalRelease) {
  const { system } = snapshot;
  const systemUuid = oscalUuid("System", system.id);
  const state = systemState(system.status);
  const byId = new Map(snapshot.controls.map((c) => [c.id, c]));
  const assessmentByControl = new Map(snapshot.assessments.map((a) => [a.controlId, a]));
  const applicable = snapshot.applicableControlIds.map((id) => byId.get(id)).filter((c): c is OscalSnapshot["controls"][number] => c !== undefined);

  /** Merge a person into the list: the same User in two roles is one party with both. */
  const people: Person[] = [];
  const addPerson = (who: { id: string; name: string } | null, role: Person["roles"][number]) => {
    if (!who) return;
    const existing = people.find((p) => p.id === who.id);
    if (existing) existing.roles.push(role);
    else people.push({ id: who.id, name: who.name, roles: [role] });
  };
  addPerson(system.owner, ROLE.owner);
  addPerson(system.businessSystemOwner, ROLE.businessOwner);
  const exporter: Person[] = snapshot.exportedBy ? [{ ...snapshot.exportedBy, roles: [ROLE.exporter] }] : [];
  addPerson(snapshot.exportedBy, ROLE.exporter);

  const organizationUuid = oscalUuid("Organization", "organization");
  const organizationDefinitionByControl = new Map((snapshot.organizationDefinitions ?? []).map((o) => [o.controlId, o]));
  const offeringOf = new Map((snapshot.providerOfferings ?? []).map((o) => [`${o.providerId}|${o.controlId}`, o]));
  const organizationByControl = new Map(snapshot.organizationImplementations.map((o) => [o.controlId, o]));
  const providerSourcesByControl = new Map<string, ProviderSource[]>();
  for (const { controlId: id, source } of snapshot.providerSources) providerSourcesByControl.set(id, [...(providerSourcesByControl.get(id) ?? []), source]);
  const providers = [...snapshot.providers].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  /** The Risks the SSP cites for Waived Controls: the Assessment Results must be able to resolve each (#454). */
  const referencedRiskIds = new Set<string>();
  const components = [
    { uuid: systemUuid, type: "this-system", title: system.name, description: system.description?.trim() || system.name, status: { state } },
    {
      uuid: organizationUuid,
      type: "policy",
      title: "Organization",
      description: "The Organization's own implementation of Controls, inherited by every System the Control applies to.",
      status: { state: "operational" },
    },
    ...providers.map((p) => ({
      uuid: oscalUuid("System", p.id),
      type: "service",
      title: p.name,
      description: `Provider "${p.name}", a System this System depends on.`,
      status: { state: p.onboarded ? "operational" : "under-development" },
    })),
  ];

  /** One by-component entry; `key` keeps its UUID stable per (System, Control, component). */
  const entry = (
    c: { id: string },
    componentUuid: string,
    key: string | null,
    description: string,
    state: string | null,
    props: ReturnType<typeof prop>[],
    remarks?: string,
    linkage: { inherited?: Inherited[]; satisfied?: Satisfied[]; export?: Exported } = {},
  ) => ({
    "component-uuid": componentUuid,
    uuid: oscalUuid("ImplementedBy", ...(key === null ? [system.id, c.id] : [system.id, c.id, key])),
    description,
    props,
    ...(state && { "implementation-status": { state } }),
    ...(linkage.export && { export: linkage.export }),
    ...(linkage.inherited && linkage.inherited.length > 0 && { inherited: linkage.inherited }),
    ...(linkage.satisfied && linkage.satisfied.length > 0 && { satisfied: linkage.satisfied }),
    ...(remarks && { remarks }),
  });

  function implementedRequirement(c: OscalSnapshot["controls"][number]) {
    const assessment = assessmentByControl.get(c.id);
    const organization = organizationByControl.get(c.id);
    const effective = resolveEffectiveStatus(
      assessment ? toOwnAssessment({ status: assessment.status, assessedById: assessment.personSet ? "person" : null }) : null,
      inheritanceSourcesFor(c, organization?.status, providerSourcesByControl.get(c.id)),
    );
    const ownStatus: ControlAssessmentStatus = assessment?.status ?? "NOT_STARTED";
    const byComponents: ReturnType<typeof entry>[] = [];

    /** The System's own work: its Assessment's notes and evidence, else (a Shared half) what the Offering leaves to the customer. */
    const ownPart = (shared: (ResolvedSource & ProviderSource)[]) => {
      const responsibilities = shared.map((s) => s.customerResponsibility?.trim()).filter(Boolean);
      const fallback = responsibilities.length > 0 ? `Customer responsibility: ${responsibilities.join(" ")}` : null;
      const risk = effective.status === "WAIVED" && assessment ? riskOfAssessment(snapshot.assessmentRisks, assessment.id) : undefined;
      if (risk) referencedRiskIds.add(risk);
      const remarks = ownStatus === "NOT_APPLICABLE" && assessment?.notes?.trim() ? assessment.notes.trim() : undefined;
      // The customer's half, once done, satisfies the Provider's responsibility of each Shared Offering (#469); an open half satisfies nothing.
      const satisfied = shared.flatMap((s): Satisfied[] => {
        const offering = s.customerHalfDone ? offeringOf.get(`${s.provider.id}|${c.id}`) : undefined;
        return offering
          ? [{ uuid: oscalUuid("Satisfied", system.id, c.id, offering.id), "responsibility-uuid": responsibilityUuid(offering.id), description: `The System's own half of the Shared Offering of Provider "${s.provider.name}" is done.` }]
          : [];
      });
      return entry(
        c,
        systemUuid,
        null,
        ownText(assessment) ?? fallback ?? NO_DESCRIPTION_TEXT,
        IMPLEMENTATION_STATE[ownStatus],
        [
          prop("control-assessment-status", ownStatus),
          ...(risk ? [prop("risk", oscalUuid("Risk", risk))] : []),
        ],
        remarks,
        { satisfied },
      );
    };
    const providerPart = (s: ResolvedSource & ProviderSource) => {
      const offering = offeringOf.get(`${s.provider.id}|${c.id}`);
      const description = offeringDescription(s.provider.name, s.type, s.customerResponsibility);
      return entry(
        c,
        oscalUuid("System", s.provider.id),
        `provider:${s.provider.id}`,
        description,
        providerHalfState(s),
        [prop("provider-status", s.status)],
        undefined,
        offering
          ? {
              export: {
                provided: [{ uuid: providedUuid(offering.id), description }],
                ...(offering.type === "SHARED" && {
                  responsibilities: [{ uuid: responsibilityUuid(offering.id), description: offering.customerResponsibility?.trim() || SHARED_RESPONSIBILITY_TEXT, "provided-uuid": providedUuid(offering.id) }],
                }),
              },
              inherited: [{ uuid: oscalUuid("Inherited", system.id, c.id, offering.id), "provided-uuid": providedUuid(offering.id), description }],
            }
          : {},
      );
    };

    const decided = effective.source;
    const shared = effective.sources.filter(isSharedSource);
    if (decided.kind === "ORGANIZATION") {
      const definition = organizationDefinitionByControl.get(c.id);
      const description = organization?.description?.trim() || NO_DESCRIPTION_TEXT;
      byComponents.push(
        entry(
          c,
          organizationUuid,
          "organization",
          description,
          IMPLEMENTATION_STATE[organization?.status ?? "NOT_STARTED"],
          [prop("organization-status", organization?.status ?? "NOT_STARTED")],
          undefined,
          definition
            ? {
                export: { provided: [{ uuid: organizationProvidedUuid(definition.id), description }] },
                inherited: [{ uuid: oscalUuid("Inherited", system.id, c.id, "organization"), "provided-uuid": organizationProvidedUuid(definition.id), description }],
              }
            : {},
        ),
      );
    } else if (decided.kind === "PROVIDER" && decided.type === "FULL") {
      byComponents.push(providerPart(decided as ResolvedSource & ProviderSource));
    } else if (shared.length > 0) {
      // A Shared Offering: the Provider's half and the System's own (customer) half, both visible; an open customer half stays owed.
      for (const s of shared) byComponents.push(providerPart(s));
      byComponents.push(ownPart(shared));
    } else {
      byComponents.push(ownPart([]));
    }

    const evidence = assessment?.evidenceItems ?? [];
    return {
      uuid: oscalUuid("ImplementedRequirement", system.id, c.id),
      "control-id": controlId(c.code),
      props: [
        prop("effective-status", effective.status),
        prop("effective-source", decided.kind === "ORGANIZATION_DIRECT" ? "ORGANIZATION" : decided.kind),
        ...(effective.overridesInherited ? [prop("overrides-inherited", "true")] : []),
      ],
      ...(evidence.length > 0 && { links: evidence.map((e) => ({ href: `#${oscalUuid("Evidence", e.id)}`, rel: "evidence" })) }),
      "by-components": byComponents,
    };
  }

  const catalog = {
    catalog: {
      uuid: newUuid(),
      metadata: metadata("Control Library", now, exporter, "catalog", "", release),
      controls: snapshot.controls.map((c) => ({
        id: controlId(c.code),
        title: c.title,
        props: [{ name: "label", value: c.code }],
        parts: [{ id: `${controlId(c.code)}_smt`, name: "statement", prose: c.description }],
      })),
    },
  };

  const profile = {
    profile: {
      uuid: newUuid(),
      metadata: metadata(`OSCAL Profile of ${system.name}`, now, exporter, "profile", system.id, release),
      imports: [{ href: PACKAGE_FILES.catalog, "include-controls": [{ "with-ids": applicable.map((c) => controlId(c.code)) }] }],
    },
  };

  const informationTypes =
    system.informationTypes.length > 0
      ? system.informationTypes.map((t) => ({
          uuid: oscalUuid("InformationType", t.id),
          title: t.name,
          description: t.description?.trim() || t.name,
          // App naming throughout, never `fips-199-*`. Integrity and Availability are the System's own levels (the app records
          // them on the System, not per type), so every type carries the same; left out when the System has not set one.
          "confidentiality-impact": {
            props: [prop("sensitivity-level", String(t.sensitivityLevel))],
            base: t.sensitivityLabel,
          },
          ...(system.integrityImpactLevel && { "integrity-impact": { base: IMPACT_NAMES[system.integrityImpactLevel] } }),
          ...(system.availabilityImpactLevel && { "availability-impact": { base: IMPACT_NAMES[system.availabilityImpactLevel] } }),
        }))
      : [
          {
            uuid: oscalUuid("SystemInformation", system.id),
            title: "No Information Type declared",
            description: "The System has not declared any Information Type.",
            "confidentiality-impact": { base: "not-classified" },
          },
        ];

  // One resource per Evidence record of an applicable Control's Assessment, in Control order then collected date (a stable order).
  const evidenceResources = applicable.flatMap((c) =>
    (assessmentByControl.get(c.id)?.evidenceItems ?? []).map((e) => evidenceResource(system.id, e, c.evidenceValidityMonths ?? null)),
  );

  const ssp = {
    "system-security-plan": {
      uuid: newUuid(),
      metadata: metadata(`System Security Plan of ${system.name}`, now, people, "ssp", system.id, release),
      "import-profile": { href: PACKAGE_FILES.profile },
      "system-characteristics": {
        "system-ids": [{ "identifier-type": OSCAL_APP_NS, id: systemUuid }],
        "system-name": system.name,
        description: system.description?.trim() || system.name,
        props: [prop("onboarding-status", system.status)],
        "system-information": { "information-types": informationTypes },
        status: { state },
        "authorization-boundary": { description: boundaryDescription(system, providers) },
        "responsible-parties": [ROLE.owner, ROLE.businessOwner].flatMap((r) => {
          const uuids = people.filter((p) => p.roles.some((x) => x.id === r.id)).map((p) => oscalUuid("User", p.id));
          return uuids.length > 0 ? [{ "role-id": r.id, "party-uuids": uuids }] : [];
        }),
      },
      "system-implementation": { components },
      "control-implementation": {
        description: `Controls of the System's OSCAL Profile, with the effective status of each (after inheritance from the Organization and Providers).`,
        "implemented-requirements": applicable.map((c) => implementedRequirement(c)),
      },
      ...(evidenceResources.length > 0 && { "back-matter": { resources: evidenceResources } }),
    },
  };

  // The Component Definitions (#469): what the Organization and each Provider publish once for every System that depends on them.
  // A component keeps the uuid it has in the SSP. Each Control's requirement carries the item the SSP's by-component inherits.
  const codeOf = (id: string) => byId.get(id)?.code ?? id;
  const byControlCode = <T extends { controlId: string; id: string }>(rows: T[]): T[] =>
    rows
      .filter((r) => byId.has(r.controlId))
      .sort((a, b) => (codeOf(a.controlId) < codeOf(b.controlId) ? -1 : codeOf(a.controlId) > codeOf(b.controlId) ? 1 : a.id < b.id ? -1 : 1));
  const componentDefinition = (title: string, subjectId: string, defined: Record<string, unknown>) => ({
    "component-definition": {
      uuid: newUuid(),
      metadata: metadata(title, now, exporter, "component-definition", subjectId, release && { ...release, previous: [] }),
      components: [defined],
    },
  });
  const organizationRequirements = byControlCode(snapshot.organizationDefinitions ?? []).map((o) => ({
    uuid: organizationDefinitionUuid(o.id),
    "control-id": controlId(codeOf(o.controlId)),
    description: o.description?.trim() || NO_DESCRIPTION_TEXT,
    props: [prop("organization-status", o.status)],
  }));
  const organizationComponentDefinition = componentDefinition("Component Definition of the Organization", "organization", {
    uuid: organizationUuid,
    type: "policy",
    title: "Organization",
    description: "The Organization's own implementation of Controls, inherited by every System the Control applies to.",
    // OSCAL needs at least one requirement in a control-implementation: with none recorded, the component stands alone.
    ...(organizationRequirements.length > 0 && {
      "control-implementations": [
        {
          uuid: oscalUuid("ControlImplementation", "organization"),
          source: PACKAGE_FILES.catalog,
          description: "The Organization's implementation of each Control it has recorded one for, with its status.",
          "implemented-requirements": organizationRequirements,
        },
      ],
    }),
  });
  const providerComponentDefinitions = providers.flatMap((p) => {
    const offerings = byControlCode((snapshot.providerOfferings ?? []).filter((o) => o.providerId === p.id));
    if (offerings.length === 0) return [];
    const providerUuid = oscalUuid("System", p.id);
    return [
      {
        file: providerComponentDefinitionFile(providerUuid),
        document: componentDefinition(`Component Definition of ${p.name}`, p.id, {
          uuid: providerUuid,
          type: "service",
          title: p.name,
          description: `Provider "${p.name}", a System this System depends on.`,
          "control-implementations": [
            {
              uuid: oscalUuid("ControlImplementation", p.id),
              source: PACKAGE_FILES.catalog,
              description: `The Control Offerings of Provider "${p.name}": what it implements for the Systems that depend on it.`,
              "implemented-requirements": offerings.map((o) => {
                const id = controlId(codeOf(o.controlId));
                return {
                  uuid: providedDefinitionUuid(o.id),
                  "control-id": id,
                  description: offeringDescription(p.name, o.type, o.customerResponsibility),
                  // A Shared Offering leaves work to the dependent System: that is the responsibility, a statement of the Control.
                  ...(o.type === "SHARED" && {
                    statements: [{ "statement-id": `${id}_smt`, uuid: responsibilityDefinitionUuid(o.id), description: o.customerResponsibility?.trim() || SHARED_RESPONSIBILITY_TEXT }],
                  }),
                };
              }),
            },
          ],
        }),
      },
    ];
  });

  const base = { catalog, profile, ssp, organizationComponentDefinition, providerComponentDefinitions };
  const documentMetadata = (release: OscalRelease | undefined) => (title: string, kind: DocumentKind, subjectId: string, people: AuditPerson[]) =>
    metadata(title, now, people as Person[], kind, subjectId, release && { ...release, previous: [] });
  // These documents are new with this audit (or this plan), so they list no earlier release as a revision.
  const documents = snapshot.audit
    ? buildAssessmentDocuments({
        audit: snapshot.audit,
        system: { id: system.id, name: system.name, owner: system.owner },
        controls: byId,
        referencedRiskIds,
        exporter: exporter as AuditPerson[],
        newUuid,
        now,
        metadata: documentMetadata(release),
      })
    : null;
  const poam = buildPoam({
    system: { id: system.id, name: system.name },
    risks: (snapshot.poamRisks ?? []).filter((r) => POAM_STATUSES.includes(r.status)),
    linked: documents?.forPoam ?? new Map(),
    linkedPeople: documents ? documents.people : [],
    exporter: exporter as AuditPerson[],
    newUuid,
    metadata: documentMetadata(release),
  });
  const optional: {
    assessmentPlan?: NonNullable<typeof documents>["assessmentPlan"];
    assessmentResults?: NonNullable<typeof documents>["assessmentResults"];
    poam?: NonNullable<typeof poam>;
  } = {
    ...(documents && { assessmentPlan: documents.assessmentPlan, assessmentResults: documents.assessmentResults }),
    ...(poam && { poam }),
  };
  return { ...base, ...optional };
}

/**
 * One System's package for `user`, from one RepeatableRead snapshot. `not-found` when the System doesn't exist or the user may
 * not see it (the same answer, so nothing reveals it); `closed` for a Rejected or Not selected System.
 */
export async function loadOscalPackage(systemId: string, user: { id: string; role: UserRole }, now: Date = new Date()): Promise<OscalPackageResult> {
  const snapshot = await prisma.$transaction((tx) => loadOscalSnapshot(tx, systemId, user), READ_SNAPSHOT);

  if (snapshot === null) return { kind: "not-found" };
  if ("closed" in snapshot) return { kind: "closed", status: snapshot.closed };
  return { kind: "ok", system: { id: snapshot.system.id, name: snapshot.system.name }, pkg: buildOscalPackage(snapshot, now) };
}

/**
 * The snapshot of one System's package rows, read on `tx` (the caller owns the transaction, and should make it RepeatableRead so
 * the reads agree). `null` when the System doesn't exist or `user` may not see it; `{ closed }` for a Rejected or Not selected
 * one. `skipVisibility` is for a caller that has already decided who may act (a release, #453). Shared by the live download and by `createOscalRelease` (#453), so a release is built from exactly what the page shows.
 */
export async function loadOscalSnapshot(tx: Prisma.TransactionClient, systemId: string, user: { id: string; role: UserRole }, options: { skipVisibility?: boolean; internalAuditId?: string | null } = {}): Promise<OscalSnapshot | { closed: OnboardingStatus } | null> {
  {
    const where = options.skipVisibility ? {} : await visibleSystemsWhere(user, tx);
    const row = await tx.system.findFirst({
      where: { id: systemId, ...where },
      include: {
        deploymentFacets: { select: { id: true, name: true } },
        owner: { select: { id: true, name: true } },
        businessSystemOwner: { select: { id: true, name: true } },
        ...EFFECTIVE_SCOPE_SELECT,
        informationTypes: { select: { id: true, name: true, description: true, sensitivityLevel: true, sensitivity: { select: { label: true } } }, orderBy: { name: "asc" } },
      },
    });
    if (!row) return null;
    if (row.status === "REJECTED" || row.status === "NOT_SELECTED" || row.evaluationClosedAt) return { closed: row.status };

    const classification = withEffectiveScope(row);
    const controls = await tx.control.findMany({ select: { id: true, code: true, title: true, description: true, applicability: true, evidenceValidityMonths: true }, orderBy: { code: "asc" } });
    const applicable = await getApplicableControls(classification, {}, tx);
    const assessmentRows = await tx.controlAssessment.findMany({ where: { systemId: row.id }, select: {
        id: true,
        controlId: true,
        status: true,
        notes: true,
        evidence: true,
        assessedById: true,
        evidenceItems: {
          select: {
            id: true,
            kind: true,
            url: true,
            title: true,
            description: true,
            collectedAt: true,
            expiresAt: true,
            systemDocument: { select: { documentRequirementId: true, link: true, file: { select: { fileName: true, contentType: true, sha256: true } } } },
          },
          orderBy: [{ collectedAt: "asc" }, { id: "asc" }],
        },
      },
    });

    // The inheritance inputs, read the way the System page reads them (same loaders, same `tx`); sequential, a transaction has one connection.
    const bothIds = applicable.filter((c) => c.applicability === "BOTH").map((c) => c.id);
    const organizationStatuses = await loadOrganizationStatuses(bothIds, tx);
    const organizationRows = bothIds.length === 0 ? [] : await tx.organizationControlImplementation.findMany({ where: { controlId: { in: bothIds } }, select: { controlId: true, description: true } });
    const organizationDescriptions = new Map(organizationRows.map((o) => [o.controlId, o.description]));
    const providerSources = (await loadProviderSources([row.id], applicable.map((c) => c.id), tx)).get(row.id);
    const dependencies = await tx.providerDependency.findMany({
      where: { dependentId: row.id },
      select: { provider: { select: { id: true, name: true, status: true } } },
      orderBy: { id: "asc" },
    });
    const organizationDefinitions = await tx.organizationControlImplementation.findMany({ select: { id: true, controlId: true, status: true, description: true }, orderBy: { id: "asc" } });
    const providerOfferings = await tx.controlOffering.findMany({
      where: { providerId: { in: dependencies.map((d) => d.provider.id) } },
      select: { id: true, providerId: true, controlId: true, type: true, customerResponsibility: true },
      orderBy: { id: "asc" },
    });
    const risks = await tx.risk.findMany({
      where: { systemId: row.id, controlAssessmentId: { not: null } },
      select: { id: true, controlAssessmentId: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const exportedBy = await tx.user.findUnique({ where: { id: user.id }, select: { id: true, name: true } });
    const audit = await loadAuditSnapshot(tx, row.id, options.internalAuditId ?? undefined);
    const poamRisks = await loadPoamRisks(tx, row.id);
    return {
      ...(audit && { audit }),
      ...(poamRisks.length > 0 && { poamRisks }),
      exportedBy,
      system: {
        id: row.id,
        name: row.name,
        description: row.description,
        status: row.status,
        informationTypes: row.informationTypes.map((t) => ({ id: t.id, name: t.name, description: t.description, sensitivityLevel: t.sensitivityLevel, sensitivityLabel: t.sensitivity.label })),
        deploymentFacets: row.deploymentFacets.map((f) => f.name),
        dataLocation: row.dataLocation,
        integrityImpactLevel: row.integrityImpactLevel,
        availabilityImpactLevel: row.availabilityImpactLevel,
        owner: row.owner,
        businessSystemOwner: row.businessSystemOwner,
      },
      controls,
      organizationDefinitions,
      providerOfferings,
      applicableControlIds: applicable.map((c) => c.id),
      assessments: assessmentRows.map(({ assessedById, evidenceItems, ...a }) => ({ ...a, evidenceItems: evidenceItems.map(({ systemDocument, ...e }) => ({ ...e, document: systemDocument })), personSet: assessedById !== null })),
      organizationImplementations: [...organizationStatuses].map(([id, status]) => ({ controlId: id, status, description: organizationDescriptions.get(id) ?? null })),
      providers: dependencies.map((d) => ({ id: d.provider.id, name: d.provider.name, onboarded: d.provider.status === "ONBOARDED" })),
      providerSources: [...(providerSources ?? [])].flatMap(([id, sources]) => sources.map((source) => ({ controlId: id, source }))),
      assessmentRisks: risks.flatMap((r) => (r.controlAssessmentId === null ? [] : [{ id: r.id, controlAssessmentId: r.controlAssessmentId, createdAt: r.createdAt }])),
    };
  }
}


/**
 * The System's closed Internal Audit for the assessment documents (#454): the one named by `internalAuditId` (an audit-close release),
 * else the most recently closed one that has a Check-up on the System. `undefined` when there is none, or when the named audit
 * is not closed or has no Check-up on the System. Read on `tx`, in the caller's snapshot.
 */
async function loadAuditSnapshot(tx: Prisma.TransactionClient, systemId: string, internalAuditId?: string): Promise<OscalAuditSnapshot | undefined> {
  const audit = await tx.internalAudit.findFirst({
    where: { status: "CLOSED", closedAt: { not: null }, checkUps: { some: { systemId } }, ...(internalAuditId && { id: internalAuditId }) },
    orderBy: [{ closedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      scopeDescription: true,
      dueDate: true,
      launchedAt: true,
      closedAt: true,
      frequency: true,
      periodStart: true,
      checkUps: {
        where: { systemId },
        orderBy: { id: "asc" },
        select: {
          id: true,
          controlId: true,
          questions: { select: { id: true, position: true, text: true, guidance: true }, orderBy: { position: "asc" } },
          response: {
            select: {
              respondedAt: true,
              evidenceLinks: true,
              respondedBy: { select: { id: true, name: true } },
              answers: { select: { questionId: true, answer: true, description: true } },
            },
          },
          evaluation: { select: { outcome: true, comment: true, evaluatedAt: true, evaluatedBy: { select: { id: true, name: true } } } },
          withdrawal: { select: { reason: true, withdrawnAt: true, withdrawnBy: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  if (!audit || !audit.closedAt) return undefined;
  const closedAt = audit.closedAt;
  const checkUpIds = audit.checkUps.map((c) => c.id);
  const risks: OscalRisk[] = await tx.risk.findMany({
    where: { systemId, OR: [{ checkUpId: { in: checkUpIds } }, { controlAssessmentId: { not: null } }] },
    select: { id: true, title: true, description: true, severity: true, likelihood: true, status: true, source: true, mitigationPlan: true, checkUpId: true },
    orderBy: { id: "asc" },
  });
  const answers = await tx.controlAssessment.findMany({
    where: { systemId, selfAssessmentAnswer: { not: null } },
    select: { id: true, controlId: true, selfAssessmentAnswer: true, control: { select: { question: true } } },
    orderBy: { id: "asc" },
  });
  return {
    id: audit.id,
    title: audit.title,
    scopeDescription: audit.scopeDescription,
    dueDate: audit.dueDate,
    launchedAt: audit.launchedAt ?? closedAt,
    closedAt,
    recurrence: audit.frequency && audit.periodStart ? { frequency: audit.frequency, periodStart: audit.periodStart } : null,
    checkUps: audit.checkUps.map((c) => ({
      ...c,
      response: c.response && { ...c.response, evidenceLinks: c.response.evidenceLinks.flatMap((link) => safeHttpUrl(link) ?? []) },
    })),
    risks,
    selfAssessments: answers.flatMap((a) =>
      a.selfAssessmentAnswer === null ? [] : [{ assessmentId: a.id, controlId: a.controlId, answer: a.selfAssessmentAnswer, question: a.control.question }],
    ),
  };
}


/** The System's OPEN and ACCEPTED Risks with deadline, milestones and status history (#456), read on `tx` in the caller's snapshot. */
async function loadPoamRisks(tx: Prisma.TransactionClient, systemId: string): Promise<OscalPoamRisk[]> {
  const risks = await tx.risk.findMany({
    where: { systemId, status: { in: POAM_STATUSES } },
    select: {
      id: true,
      title: true,
      description: true,
      severity: true,
      likelihood: true,
      status: true,
      source: true,
      mitigationPlan: true,
      checkUpId: true,
      deadline: true,
      milestones: { select: { id: true, title: true, plannedDate: true, completedDate: true }, orderBy: [{ plannedDate: "asc" }, { id: "asc" }] },
    },
    orderBy: { id: "asc" },
  });
  if (risks.length === 0) return [];
  const history = await tx.statusChange.findMany({
    where: { subjectType: "RISK", subjectId: { in: risks.map((r) => r.id) } },
    select: { id: true, subjectId: true, changedAt: true, fromStatus: true, toStatus: true, actor: { select: { id: true, name: true } } },
    orderBy: [{ changedAt: "asc" }, { id: "asc" }],
  });
  return risks.map((r) => ({ ...r, history: history.filter((h) => h.subjectId === r.id) }));
}
