import { readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";

const SECTIONS = {
  "how-it-works": {
    label: "How it works",
    groups: [{ label: "System lifecycle", slugs: ["system-lifecycle"] }],
  },
  tasks: {
    label: "Task guides",
    groups: [
      { label: "Start a System", slugs: ["create-system", "compare-candidates"] },
      { label: "Assess and prepare", slugs: ["assess-controls", "provide-documents", "run-risk-analysis"] },
      { label: "Review and decide", slugs: ["identify-review-flow", "submit-staged-work", "give-review-input", "decide-onboarding-gate", "classic-review", "mark-onboarded", "review-system-changes"] },
      { label: "Maintain compliance", slugs: ["renew-evidence", "request-waiver-approval", "rate-risks", "export-boundary-statement", "publish-leadership-report"] },
      { label: "Audit and verify", slugs: ["plan-and-document-audits", "answer-check-up", "evaluate-check-up", "verify-corrective-action"] },
      { label: "Manage operational records", slugs: ["review-critical-vendor", "manage-policies", "record-processing-activity", "maintain-business-service"] },
      { label: "Configure the app", slugs: ["manage-users", "manage-review-groups", "enable-staged-evaluation"] },
      { label: "Maintain the requirement database", slugs: ["publish-framework", "maintain-controls", "mark-first-round-controls"] },
    ],
  },
  roles: {
    label: "Role guides",
    groups: [
      { label: "App roles", slugs: ["system-owner", "reviewer", "risk-owner", "risk-facilitator", "business-risk-owner", "compliance-manager", "internal-auditor", "admin", "viewer"] },
      { label: "Responsibilities you can be assigned", slugs: ["systems-owner", "business-system-owner", "review-group-member", "framework-owner", "control-owner", "boundary-owner", "risk-assignee", "privacy-review-group-member", "processing-activity-owner", "business-service-owner", "vendor-relationship-owner", "policy-owner", "corrective-action-assignee"] },
    ],
  },
};

type HelpSection = keyof typeof SECTIONS;

export type HelpLink = { title: string; href: string };
type HelpGroup = { label: string; guides: HelpLink[] };
export type HelpCatalog = { section: HelpSection; title: string; href: string; groups: HelpGroup[] }[];
type HelpGuide = HelpLink & { markdown: string };

export function resolveHelpPath([section, slug, ...rest]: string[]) {
  if (!Object.hasOwn(SECTIONS, section) || rest.length > 0) return null;
  const key = section as HelpSection;
  if (slug === undefined) return { section: key, slug: null };
  return SECTIONS[key].groups.some((group) => group.slugs.includes(slug))
    ? { section: key, slug }
    : null;
}

export const loadHelpGuide = cache(async (section: HelpSection, slug: string): Promise<HelpGuide> => {
  if (!resolveHelpPath([section, slug])) throw new Error("Unknown Help guide");
  const source = await readFile(path.join(process.cwd(), "docs/help", section, `${slug}.md`), "utf8");
  const heading = /^# (.+)\r?\n/.exec(source);
  if (!heading) throw new Error(`Missing Help guide heading in ${section}/${slug}.md`);
  return { title: heading[1].trim(), href: `/help/${section}/${slug}`, markdown: source.slice(heading[0].length).trimStart() };
});

export const loadHelpCatalog = cache(async (): Promise<HelpCatalog> => Promise.all(
  (Object.keys(SECTIONS) as HelpSection[]).map(async (section) => ({
    section,
    title: SECTIONS[section].label,
    href: `/help/${section}`,
    groups: await Promise.all(SECTIONS[section].groups.map(async (group) => ({
      label: group.label,
      guides: await Promise.all(group.slugs.map(async (slug) => {
        const { title, href } = await loadHelpGuide(section, slug);
        return { title, href };
      })),
    }))),
  })),
));

/** Point relative Markdown links at the same guides in the app and in the repository. */
export function helpMarkdownHref(href: string, section: HelpSection) {
  const match = /^([^:/?#][^:?#]*\.md)(#.*)?$/.exec(href);
  if (!match) return href;
  const [targetSection, targetFile, ...rest] = path.posix.normalize(`${section}/${match[1]}`).split("/");
  if (!targetFile || rest.length > 0 || !resolveHelpPath([targetSection, targetFile.slice(0, -3)])) return "";
  return `/help/${targetSection}/${targetFile.slice(0, -3)}${match[2] ?? ""}`;
}
