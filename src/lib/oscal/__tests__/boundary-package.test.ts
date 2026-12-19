// @vitest-environment node
import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { ORGANIZATION_COMPONENT_DEFINITION_FILE, providerComponentDefinitionFile } from "@/lib/oscal/ids";
import { jsonBytes, zipFiles } from "@/lib/oscal/package-zip";
import { buildBoundaryPackage, statementHtml, systemFolder } from "@/lib/oscal/boundary-package";
import { sha256Hex } from "@/lib/oscal/releases";
import type { ExportHeader } from "@/lib/boundary-statement-export";

const providerFile = providerComponentDefinitionFile("11111111-1111-4111-8111-111111111111");
const cd = (title: string) => jsonBytes({ "component-definition": { uuid: `uuid-${title}`, metadata: { title, version: "7", published: "x", "last-modified": "y" }, components: [] } });
/** A System's release zip as `createOscalRelease` stores it: the documents, with its copy of the shared definitions, and manifest.json. */
const systemZip = (label: string, withProvider: boolean) =>
  zipFiles({
    "catalog.json": strToU8(`catalog of ${label}`),
    "profile.json": strToU8(`profile of ${label}`),
    "ssp.json": strToU8(`ssp of ${label}`),
    [ORGANIZATION_COMPONENT_DEFINITION_FILE]: cd(`org of ${label}`),
    ...(withProvider && { [providerFile]: cd(`provider of ${label}`) }),
    "manifest.json": strToU8(`manifest of ${label}`),
  });
const release = (systemId: string, name: string, number: number, withProvider: boolean) => {
  const zip = systemZip(systemId, withProvider);
  return { systemId, name, number, sha256: sha256Hex(zip), zip };
};

describe("buildBoundaryPackage", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  // Built once: a zip carries the time it was made (2-second resolution), so zipping the same files again can hash differently.
  const systems = [release("sys-1", "Payroll", 2, true), release("sys-2", "Payroll", 5, false)];
  const build = () =>
    buildBoundaryPackage({
      boundaryName: "ISMS scope",
      number: 4,
      now,
      systems,
      statementCsv: "csv",
      statementHtml: "<html></html>",
    });

  it("keeps each System's documents, the shared Component Definitions once, and hashes every file", () => {
    const { files, manifest, zip } = build();
    const unzipped = unzipSync(zip);
    expect(Object.keys(unzipped).sort()).toEqual([...Object.keys(files), "manifest.json"].sort());
    const names = Object.keys(files);
    expect(names.filter((n) => n.includes("component-definition"))).toEqual([ORGANIZATION_COMPONENT_DEFINITION_FILE, providerFile]);
    // The first System's copy is the one kept, with the Boundary release's version.
    const org = JSON.parse(strFromU8(files[ORGANIZATION_COMPONENT_DEFINITION_FILE]))["component-definition"];
    expect(org.uuid).toBe("uuid-org of sys-1");
    expect(org.metadata).toMatchObject({ version: "4", published: now.toISOString(), "last-modified": now.toISOString() });
    expect(strFromU8(files["catalog.json"])).toBe("catalog of sys-1");
    // Two Systems with one name get two folders, each holding the documents byte for byte, and its release manifest.
    expect(manifest.systems.map((s) => s.folder)).toEqual([systemFolder({ systemId: "sys-1", name: "Payroll" }), systemFolder({ systemId: "sys-2", name: "Payroll" })]);
    expect(new Set(manifest.systems.map((s) => s.folder)).size).toBe(2);
    expect(strFromU8(files[`${manifest.systems[1].folder}/ssp.json`])).toBe("ssp of sys-2");
    expect(strFromU8(files[`${manifest.systems[0].folder}/manifest.json`])).toBe("manifest of sys-1");
    expect(names.some((n) => n.startsWith("systems/") && n.includes("component-definition"))).toBe(false);
    for (const file of manifest.files) expect(sha256Hex(unzipped[file.name])).toBe(file.sha256);
    expect(manifest.files.map((f) => f.name)).not.toContain("manifest.json");
    expect(manifest.systems.map((s) => [s.release, s.releaseSha256])).toEqual([[2, systems[0].sha256], [5, systems[1].sha256]]);
  });

  it("refuses a package with no System", () => {
    expect(() => buildBoundaryPackage({ boundaryName: "x", number: 1, now, systems: [], statementCsv: "", statementHtml: "" })).toThrow();
  });
});

describe("statementHtml", () => {
  it("escapes everything it prints", () => {
    const header: ExportHeader = { boundaryName: "<b>Scope</b>", ownerName: 'O"wner', scope: "WHOLE", frameworks: ["F"], countedSystems: ["<script>x</script>"], notYetOperating: [], exportedOn: "2026-11-28" };
    const html = statementHtml(
      header,
      [{ framework: { id: "f", name: "F", version: "1", isBase: false }, met: 0, applicable: 0, percentage: null, waiverCounts: { pending: 0, current: 0, expired: 0 }, rows: [{ requirementId: "r", code: "A<1>", section: "A", title: "T&C", included: false, organizationStatus: null, organizationOnly: false, worstStatus: null, metCount: 0, appliesToCount: 0, systemStatuses: [], hiddenSystemCount: 0, waivers: [], justification: "<img src=x>", justificationMissing: false }] }],
      "Org & Co",
      "Olle",
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>Scope");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).toContain("Org &amp; Co");
    expect(html).toContain("T&amp;C");
  });
});
