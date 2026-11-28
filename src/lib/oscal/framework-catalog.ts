/**
 * The OSCAL Catalog of one Published Framework version (#471): its Requirements as controls, its sections as groups. A second
 * Catalog next to the Control Library's, never part of an OSCAL Package.
 *
 * Licensing decides what a Requirement carries (product owner, #471): a PARAPHRASE_ONLY Framework (the default; a licensed
 * standard such as ISO/IEC 27001) gives code and title only, no text, not even the app's own paraphrase; a QUOTABLE one (the
 * organization's own, or a public standard) gives full text. The level is recorded in the Catalog's metadata (`licensing` prop).
 *
 * The builder is pure given its clock and uuid generator. Identifiers follow ADR 0017: the root `uuid` is fresh for each
 * generation (`newUuid`, as for the documents of a package), the stable identity of one Framework version is its `document-ids`
 * entry (derived from the Framework's id, which never appears), and a Requirement's control id comes from its code.
 */
import { randomUUID } from "node:crypto";
import type { FrameworkLicensing } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { controlId, documentId, OSCAL_APP_NS } from "@/lib/oscal/ids";
import { OSCAL_VERSION, UNKNOWN_COMMIT, DOCUMENT_ID_SCHEME } from "@/lib/oscal/package-builder";
import appPackage from "../../../package.json";

/** The `licensing` prop values: what a Requirement in the Catalog carries. */
export const CATALOG_LICENSING_LEVEL: Record<FrameworkLicensing, "codes-and-titles" | "full-text"> = {
  PARAPHRASE_ONLY: "codes-and-titles",
  QUOTABLE: "full-text",
};

export type FrameworkCatalogInput = {
  id: string;
  name: string;
  version: string;
  licensing: FrameworkLicensing;
  requirements: { code: string; section: string; title: string; text: string }[];
};

const prop = (name: string, value: string) => ({ name, ns: OSCAL_APP_NS, value });
const byText = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/** The Catalog document (`{ catalog: … }`) of one Framework version, as of `now`. */
export function buildFrameworkCatalog(framework: FrameworkCatalogInput, now: Date, newUuid: () => string = randomUUID) {
  const full = framework.licensing === "QUOTABLE";
  const control = (r: FrameworkCatalogInput["requirements"][number]) => ({
    id: controlId(r.code),
    title: r.title,
    props: [{ name: "label", value: r.code }],
    ...(full && r.text.trim() !== "" && { parts: [{ id: `${controlId(r.code)}_smt`, name: "statement", prose: r.text }] }),
  });

  const requirements = [...framework.requirements].sort((a, b) => byText(a.section, b.section) || byText(a.code, b.code));
  const sections = new Map<string, FrameworkCatalogInput["requirements"]>();
  for (const r of requirements) sections.set(r.section.trim(), [...(sections.get(r.section.trim()) ?? []), r]);

  // A group id comes from its section name, escaped like a code, and never equals a control's id.
  const taken = new Set(requirements.map((r) => controlId(r.code)));
  const groupId = (section: string) => {
    let id = controlId(`section ${section}`);
    while (taken.has(id)) id += "_g";
    taken.add(id);
    return id;
  };
  const groups = [...sections].filter(([section]) => section !== "").map(([section, items]) => ({ id: groupId(section), title: section, controls: items.map(control) }));
  const ungrouped = (sections.get("") ?? []).map(control);

  return {
    catalog: {
      uuid: newUuid(),
      metadata: {
        title: `${framework.name} ${framework.version}`,
        "last-modified": now.toISOString(),
        version: framework.version,
        "oscal-version": OSCAL_VERSION,
        props: [
          prop("exporter", "requirement"),
          prop("exporter-version", appPackage.version),
          prop("app-commit", process.env.VERCEL_GIT_COMMIT_SHA || UNKNOWN_COMMIT),
          prop("framework-name", framework.name),
          prop("framework-version", framework.version),
          prop("licensing", CATALOG_LICENSING_LEVEL[framework.licensing]),
        ],
        "document-ids": [{ scheme: DOCUMENT_ID_SCHEME, identifier: documentId("framework-catalog", framework.id) }],
      },
      ...(groups.length > 0 && { groups }),
      ...(ungrouped.length > 0 && { controls: ungrouped }),
    },
  };
}

export type FrameworkCatalog = ReturnType<typeof buildFrameworkCatalog>;

/** Loads a Published Framework and its Requirements in one snapshot; null for an unknown or Draft Framework. */
export async function loadFrameworkCatalog(id: string, now: Date): Promise<{ framework: { name: string; version: string }; catalog: FrameworkCatalog } | null> {
  const framework = await prisma.$transaction(
    (tx) =>
      tx.framework.findFirst({
        where: { id, status: "PUBLISHED" },
        select: { id: true, name: true, version: true, licensing: true, requirements: { select: { code: true, section: true, title: true, text: true } } },
      }),
    READ_SNAPSHOT,
  );
  if (!framework) return null;
  return { framework, catalog: buildFrameworkCatalog(framework, now) };
}
