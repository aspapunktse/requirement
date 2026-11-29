/**
 * The bytes of a Boundary package (#470, ADR 0018). Pure: no database, no clock. A Boundary release stores one.
 *
 * Layout of the zip:
 * - `manifest.json`: the SHA-256 of every other file, and each counted System's release.
 * - `statement-of-applicability.csv` and `statement-of-applicability.html`: the Boundary's Statement of Applicability, the same
 *   rows as the page (the HTML is self-contained and prints on A4).
 * - `component-definition-organization.json` and one `component-definition-provider-<uuid>.json` per Provider any counted System
 *   depends on: the shared Component Definitions, once each. They are the copy of the first counted System's release (by name)
 *   with the document's version and dates set to the Boundary release (one Boundary-level document, not one System's).
 * - `catalog.json`: the Control Library, once, at the root. A Component Definition's `source` is `catalog.json`, so this is the
 *   file it resolves to. It is a byte copy of the first counted System's Catalog.
 * - `systems/<name>-<uuid8>/`: each counted System's own release documents, byte for byte as in its OSCAL Release (Catalog,
 *   Profile, SSP, and when it has them the Assessment Plan, Assessment Results and POA&M), with its release `manifest.json`
 *   (which keeps the Evidence file digests). A folder is self-contained, so the SSP's references to its Profile and Catalog
 *   resolve inside it; its SSP's components are the ones the shared Component Definitions define, by uuid.
 *
 * All the Systems' releases and the shared documents come from one transaction's snapshot, so a Provider's or the Organization's
 * definition says the same in every System's SSP.
 */
import { strFromU8, strToU8, unzipSync } from "fflate";
import { frameworkLabel } from "@/lib/framework-label";
import { describeMetOn, STATEMENT_STATUS_LABEL, type BoundaryStatementSection } from "@/lib/boundary-statement-rules";
import type { ExportHeader } from "@/lib/boundary-statement-export";
import { formatCompliancePercentage } from "@/lib/requirement-status-rules";
import { isProviderComponentDefinitionFile, ORGANIZATION_COMPONENT_DEFINITION_FILE, oscalUuid } from "@/lib/oscal/ids";
import { jsonBytes, zipFiles } from "@/lib/oscal/package-zip";
import { MANIFEST_FILE, sha256Hex } from "@/lib/oscal/releases";

export const STATEMENT_CSV_FILE = "statement-of-applicability.csv";
export const STATEMENT_HTML_FILE = "statement-of-applicability.html";
const CATALOG_FILE = "catalog.json";

export type BoundaryReleaseManifest = {
  boundary: string;
  /** The Boundary release number. */
  release: number;
  /** SHA-256 (hex) of every other file in the zip. */
  files: { name: string; sha256: string }[];
  /** The counted Systems: the folder holding its documents, the number of its OSCAL Release cut for this Boundary release, and that release zip's SHA-256. */
  systems: { name: string; uuid: string; folder: string; release: number; releaseSha256: string }[];
};

/** One counted System's just-cut OSCAL Release. */
export type BoundarySystemRelease = { systemId: string; name: string; number: number; sha256: string; zip: Uint8Array };

const slugOf = (name: string) => name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "system";

/** `systems/<name>-<first 8 of the System's OSCAL UUID>`: readable, and unique for two Systems with one name. */
export const systemFolder = (system: { systemId: string; name: string }): string => `systems/${slugOf(system.name)}-${oscalUuid("System", system.systemId).slice(0, 8)}`;

const isSharedDefinition = (name: string) => name === ORGANIZATION_COMPONENT_DEFINITION_FILE || isProviderComponentDefinitionFile(name);

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The Statement of Applicability as one self-contained HTML document for the print dialog: the content of the print page, with its own styles. */
export function statementHtml(header: ExportHeader, sections: BoundaryStatementSection[], organizationName: string | null, generatedByName: string): string {
  const counted = header.countedSystems;
  const fact = (label: string, value: string) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`;
  const tables = sections
    .map((section) => {
      const included = section.rows.filter((row) => row.included).length;
      const rows = section.rows
        .map((row) => {
          const status = row.worstStatus ? `${escapeHtml(STATEMENT_STATUS_LABEL[row.worstStatus])}<div class="faint">${escapeHtml(describeMetOn(row))}</div>` : `<span class="faint">-</span>`;
          const justification = row.included ? `<span class="faint">-</span>` : row.justification ? escapeHtml(row.justification) : "<strong>Justification missing</strong>";
          return `<tr><td><strong>${escapeHtml(row.code)}</strong> ${escapeHtml(row.title)}</td><td>${row.included ? "Included" : "Excluded"}</td><td>${status}</td><td>${justification}</td></tr>`;
        })
        .join("\n");
      return `<section><h2>${escapeHtml(frameworkLabel(section.framework))}</h2><p class="faint">${included} included, ${section.rows.length - included} excluded · ${escapeHtml(formatCompliancePercentage(section.percentage))}</p>
<table><thead><tr><th scope="col">Requirement</th><th scope="col">In the statement</th><th scope="col">Worst status</th><th scope="col">Exclusion justification</th></tr></thead>
<tbody>${rows || `<tr><td colspan="4">This Framework has no Requirements.</td></tr>`}</tbody></table></section>`;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Statement of Applicability - ${escapeHtml(header.boundaryName)}</title>
<style>
body { font: 13px/1.4 system-ui, sans-serif; color: black; background: white; max-width: 210mm; margin: 0 auto; padding: 24px; }
h1 { font-size: 24px; margin: 0 0 2px; } h2 { font-size: 17px; margin: 0 0 2px; }
.faint { color: dimgray; } header { margin-bottom: 20px; padding-bottom: 14px; border-bottom: 2px solid black; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 14px 0; } dt { font-weight: 700; } dd { margin: 0; }
section { margin-bottom: 22px; } table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid gray; padding: 5px 7px; text-align: left; vertical-align: top; } th { background: gainsboro; font-size: 12px; }
tr { break-inside: avoid; } thead { display: table-header-group; }
@page { size: A4; margin: 16mm 14mm 18mm; }
</style></head><body>
<header><h1>Statement of Applicability</h1><p class="faint">${escapeHtml(header.boundaryName)}</p>
<dl>${organizationName ? fact("Organization", organizationName) : ""}${fact("Compliance Boundary", header.boundaryName)}${fact("Boundary Owner", header.ownerName ?? "None")}${fact(header.scope === "WHOLE" ? "Frameworks" : "Framework", header.frameworks.length > 0 ? header.frameworks.join("; ") : "None")}${fact("Counted Systems", counted.length > 0 ? `${counted.length}: ${counted.join(", ")}` : "None yet")}${header.notYetOperating.length > 0 ? fact("Not yet operating", `${header.notYetOperating.join(", ")} (not counted)`) : ""}${fact("Exported", `${header.exportedOn} by ${generatedByName}`)}</dl>
<p class="faint">Part of a Boundary release: a stored, unchanged record. The Statement is as it was on ${escapeHtml(header.exportedOn)}.</p></header>
${tables}
</body></html>
`;
}

/** Sets the version and dates of a shared Component Definition to the Boundary release's: it is one document of the Boundary package, not of the System whose copy it was. */
function asBoundaryDocument(bytes: Uint8Array, number: number, now: Date): Uint8Array {
  const doc = JSON.parse(strFromU8(bytes)) as { "component-definition": { metadata: Record<string, unknown> } };
  const metadata = doc["component-definition"].metadata;
  metadata.version = String(number);
  metadata.published = now.toISOString();
  metadata["last-modified"] = now.toISOString();
  return jsonBytes(doc);
}

/**
 * The package's files and manifest from the counted Systems' just-cut releases (at least one) and the Statement. `systems` are
 * ordered by name (the first one's copy of the shared documents is the one kept). Returns the files in zip order, the manifest and
 * the zip; `manifest.json` is last and is the only file the manifest doesn't hash.
 */
export function buildBoundaryPackage(input: {
  boundaryName: string;
  number: number;
  now: Date;
  systems: BoundarySystemRelease[];
  statementCsv: string;
  statementHtml: string;
}): { files: Record<string, Uint8Array>; manifest: BoundaryReleaseManifest; zip: Uint8Array } {
  if (input.systems.length === 0) throw new Error("buildBoundaryPackage: a Boundary package needs at least one System");
  const unzipped = input.systems.map((system) => ({ system, files: unzipSync(system.zip) }));

  const files: Record<string, Uint8Array> = {
    [STATEMENT_CSV_FILE]: strToU8(input.statementCsv),
    [STATEMENT_HTML_FILE]: strToU8(input.statementHtml),
    [CATALOG_FILE]: unzipped[0].files[CATALOG_FILE],
  };
  // The shared Component Definitions, once each: the first System that has the document supplies it.
  const shared = new Map<string, Uint8Array>();
  for (const { files: systemFiles } of unzipped) {
    for (const [name, bytes] of Object.entries(systemFiles)) if (isSharedDefinition(name) && !shared.has(name)) shared.set(name, bytes);
  }
  const sharedNames = [...shared.keys()].sort((a, b) => (a === ORGANIZATION_COMPONENT_DEFINITION_FILE ? -1 : b === ORGANIZATION_COMPONENT_DEFINITION_FILE ? 1 : a < b ? -1 : 1));
  for (const name of sharedNames) files[name] = asBoundaryDocument(shared.get(name)!, input.number, input.now);

  const manifestSystems: BoundaryReleaseManifest["systems"] = [];
  for (const { system, files: systemFiles } of unzipped) {
    const folder = systemFolder(system);
    for (const [name, bytes] of Object.entries(systemFiles)) if (!isSharedDefinition(name)) files[`${folder}/${name}`] = bytes;
    manifestSystems.push({ name: system.name, uuid: oscalUuid("System", system.systemId), folder, release: system.number, releaseSha256: system.sha256 });
  }

  const manifest: BoundaryReleaseManifest = {
    boundary: input.boundaryName,
    release: input.number,
    files: Object.entries(files).map(([name, bytes]) => ({ name, sha256: sha256Hex(bytes) })),
    systems: manifestSystems,
  };
  const zip = zipFiles({ ...files, [MANIFEST_FILE]: jsonBytes(manifest) });
  return { files, manifest, zip };
}

/** `boundary-release-<n>-<boundary>-<yyyy-mm-dd>.zip`. */
export function boundaryReleaseFileName(boundaryName: string, date: Date, number: number): string {
  return `boundary-release-${number}-${slugOf(boundaryName)}-${date.toISOString().slice(0, 10)}.zip`;
}
