import type { UserRole } from "@prisma/client";
import type { HomeIconKey } from "@/components/home-types";
import { canReadInternalAudits } from "@/lib/internal-audit-rules";
import { canReadCorrectiveAction } from "@/lib/corrective-action-rules";

/**
 * The app header's main navigation (#256): which items there are, which of them a role may open, which one a
 * path belongs to and what the Ctrl+K palette lists under "Go to". Pure data and functions, so the header, the
 * palette and the tests share them. The role rules come from the same modules the pages use.
 */

export type NavKey =
  | "home"
  | "systems"
  | "information-types"
  | "document-requirements"
  | "controls"
  | "risks"
  | "check-ups"
  | "internal-audits"
  | "corrective-actions"
  | "soa"
  | "boundaries"
  | "frameworks"
  | "help"
  | "business-risk-owner"
  | "admin";

export type NavItem = {
  key: NavKey;
  label: string;
  /** The full name, shown as the tooltip and in the narrow menu, when the label is short. */
  title?: string;
  icon: HomeIconKey;
  /** The route; absent for Admin, which opens a menu of the Admin pages. */
  href?: string;
  /** Path prefixes (whole segments) that mark this item current. */
  prefixes: string[];
  /** Whether the acting role may open the page. Items a role can't open are hidden, not greyed out. */
  allows: (role: UserRole) => boolean;
};

const everyone = () => true;

/** In order, as in the design's header (`public/design/shared/appbar.js`), then the two role-only items. */
export const NAV_ITEMS: NavItem[] = [
  { key: "home", label: "Home", icon: "home", href: "/home", prefixes: ["/home"], allows: everyone },
  // Comparisons (#373) and the Vendor register (#561) sit under Systems, not as items of their own: their pages mark Systems as current.
  { key: "systems", label: "Systems", icon: "system", href: "/systems", prefixes: ["/systems", "/comparisons", "/vendors", "/waiver-approvals", "/admin/legacy-vendors", "/admin/vendor-review-template"], allows: everyone },
  // Everyone reads the catalogue, so it sits beside Systems for every role (#302, #303).
  { key: "information-types", label: "Information Types", icon: "infotype", href: "/information-types", prefixes: ["/information-types"], allows: everyone },
  // The Document Requirement catalogue (#323) sits beside the Information Types one: everyone reads it.
  { key: "document-requirements", label: "Document Requirements", icon: "doc", href: "/document-requirements", prefixes: ["/document-requirements"], allows: everyone },
  { key: "controls", label: "Controls", icon: "control", href: "/controls", prefixes: ["/controls", "/organization/policies"], allows: everyone },
  // The Risk register (#322): every role sees the Risks on the Systems it can see. Organization Risks sit behind it for the three roles that read them.
  { key: "risks", label: "Risks", icon: "risk", href: "/risks", prefixes: ["/risks"], allows: everyone },
  { key: "check-ups", label: "Check-ups", icon: "checkup", href: "/check-ups", prefixes: ["/check-ups"], allows: everyone },
  { key: "internal-audits", label: "Internal Audits", icon: "audit", href: "/internal-audits", prefixes: ["/internal-audits", "/audit-plans"], allows: (role) => canReadInternalAudits({ role }) },
  // The Corrective Action queue (#595): the audit team's work, so only the Internal Auditor's header has it. Anyone else who can read an action reaches the page from My tasks or the action page.
  { key: "corrective-actions", label: "Corrective actions", icon: "audit", href: "/corrective-actions", prefixes: ["/corrective-actions"], allows: (role) => canReadCorrectiveAction({ role }) },
  { key: "soa", label: "SoA", title: "Statement of Applicability", icon: "doc", href: "/statement-of-applicability", prefixes: ["/statement-of-applicability"], allows: everyone },
  // Compliance Boundaries (#418): every signed-in role reads them, so the item sits beside SoA for everyone.
  // Leadership Reports (#644) sit under Boundaries, not as an item of their own (product-owner decision on #644): their pages mark Boundaries as current.
  { key: "boundaries", label: "Boundaries", title: "Compliance Boundaries", icon: "layers", href: "/compliance-boundaries", prefixes: ["/compliance-boundaries", "/leadership-reports"], allows: everyone },
  { key: "frameworks", label: "Frameworks", icon: "layers", href: "/frameworks", prefixes: ["/frameworks"], allows: everyone },
  { key: "help", label: "Help", icon: "book", href: "/help", prefixes: ["/help"], allows: everyone },
  // Product-owner decision 1a on #256: only the role whose page it is. The page admits an Admin too, but the item shows to a Business Risk Owner only.
  { key: "business-risk-owner", label: "My Business Risks", icon: "chart", href: "/business-risk-owner", prefixes: ["/business-risk-owner"], allows: (role) => role === "BUSINESS_RISK_OWNER" },
  { key: "admin", label: "Admin", icon: "stack", prefixes: ["/admin"], allows: (role) => role === "ADMIN" },
];

/**
 * The Admin pages, one per folder under `src/app/admin`, labelled by their page heading and ordered as Home's
 * Admin shortcuts where they overlap (product-owner decision 3b on #256). Add a new Admin page here.
 */
export const ADMIN_PAGES: { label: string; href: string }[] = [
  { label: "Deployment Facets", href: "/admin/deployment-facets" },
  { label: "Review Groups", href: "/admin/review-groups" },
  { label: "Business Units", href: "/admin/business-units" },
  { label: "Business Areas", href: "/admin/business-areas" },
  { label: "Users", href: "/admin/users" },
  { label: "Business Risk Owners", href: "/admin/business-risk-owners" },
  // Also open to a Compliance Manager (who has no Admin menu): it is linked from the Vendors page and listed in the palette for them (#562).
  { label: "Legacy vendors", href: "/admin/legacy-vendors" },
  // A Compliance Manager edits it, an Admin reads it; the Compliance Manager gets it from the palette and the Vendors page (#569).
  { label: "Vendor review questions", href: "/admin/vendor-review-template" },
  { label: "Settings", href: "/admin/settings" },
];

/** The items the role may open, in order. */
export function navItemsFor(role: UserRole | null | undefined): NavItem[] {
  return role ? NAV_ITEMS.filter((item) => item.allows(role)) : [];
}

/**
 * The item a path belongs to among those the role sees, sub-pages included (`/systems/abc` is Systems,
 * `/admin/settings` is Admin). Admin is tried first, so an Admin's `/admin/users` marks Admin, while a role
 * without the Admin item has no item there.
 */
export function currentNavKey(pathname: string, role: UserRole | null | undefined): NavKey | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const visible = navItemsFor(role).sort((a, b) => Number(b.key === "admin") - Number(a.key === "admin"));
  const item = visible.find((candidate) => candidate.prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)));
  return item?.key ?? null;
}

/**
 * The named groups of the navigation while the new Home is on (#721): the header's menus and the new Home's "All
 * areas" map share them. Every `NAV_ITEMS` key is in exactly one place; a place without a label is a single link.
 */
export const NAV_LAYOUT: { label?: string; keys: NavKey[] }[] = [
  { keys: ["home"] },
  { label: "Systems and data", keys: ["systems", "information-types", "document-requirements"] },
  { label: "Rules we follow", keys: ["frameworks", "controls", "soa", "boundaries"] },
  { label: "Risks and checks", keys: ["risks", "check-ups", "internal-audits", "corrective-actions", "business-risk-owner"] },
  { keys: ["help"] },
  { keys: ["admin"] },
];

export type NavSection = { label?: string; items: NavItem[] };

/** `NAV_LAYOUT` with the items the role may open; the role rules stay those of `navItemsFor`. Empty places are left out. */
export function navSectionsFor(role: UserRole | null | undefined): NavSection[] {
  const allowed = navItemsFor(role);
  return NAV_LAYOUT.map(({ label, keys }) => ({
    ...(label && { label }),
    items: keys.flatMap((key) => allowed.filter((item) => item.key === key)),
  })).filter((section) => section.items.length > 0);
}

/** The group name of the navigation pages in the Ctrl+K palette. */
export const GO_TO_GROUP = "Go to";

/** Pages that sit under a main item (named by `parent`): listed in the palette, but with no item of their own in the header. */
const SUB_PAGES: { parent: NavKey; label: string; href: string; icon: HomeIconKey; allows?: (role: UserRole) => boolean }[] = [
  // Organization Policies (#610): every role opens the page, which lists only the policies it may read.
  { parent: "controls", label: "Policies", href: "/organization/policies", icon: "doc" },
  { parent: "systems", label: "Comparisons", href: "/comparisons", icon: "layers" },
  { parent: "systems", label: "Vendors", href: "/vendors", icon: "stack" },
  // The processing register (#646, #557): under Systems, no main item of its own. Every role opens it; it lists only what the role may read.
  { parent: "systems", label: "Processing Activities", href: "/systems/processing-activities", icon: "doc" },
  // The Business Service register (#650, #558): under Systems, no main item of its own (product-owner decision on #649). Every role opens
  // it; it lists only what the role may read.
  { parent: "systems", label: "Business Services", href: "/systems/business-services", icon: "layers" },
  // The Waiver Approval queue (#606): every role opens it, and it lists only the Systems the role may read.
  { parent: "systems", label: "Waiver Approvals", href: "/waiver-approvals", icon: "control" },
  // The Audit Plan (#638): only the two roles that read it.
  { parent: "internal-audits", label: "Audit Plans", href: "/audit-plans", icon: "audit", allows: (role) => role === "INTERNAL_AUDITOR" || role === "ADMIN" },
  // An Admin gets it from the Admin menu; a Compliance Manager, who has no Admin item, from here (#562).
  { parent: "systems", label: "Legacy vendors", href: "/admin/legacy-vendors", icon: "stack", allows: (role) => role === "COMPLIANCE_MANAGER" },
  { parent: "systems", label: "Vendor review questions", href: "/admin/vendor-review-template", icon: "stack", allows: (role) => role === "COMPLIANCE_MANAGER" },
];

export type NavPaletteItem = { group: string; icon: HomeIconKey; label: string; meta: string; href: string };

/** The "Go to" entries for the palette: the role's navigation pages and, for an Admin, the Admin pages, leaving out the page the user is on. */
export function goToPaletteItems(role: UserRole | null | undefined, pathname = ""): NavPaletteItem[] {
  const items: NavPaletteItem[] = [];
  const currentKey = currentNavKey(pathname, role);
  const on = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  for (const item of navItemsFor(role)) {
    if (item.href) {
      if (item.key !== currentKey) items.push({ group: GO_TO_GROUP, icon: item.icon, label: item.title ?? item.label, meta: item.title ? item.label : "", href: item.href });
      // A sub-page follows its parent, except on its own pages.
      for (const page of SUB_PAGES) {
        if (page.parent === item.key && (!page.allows || (role && page.allows(role))) && !on(page.href)) items.push({ group: GO_TO_GROUP, icon: page.icon, label: page.label, meta: item.label, href: page.href });
      }
    }
    else if (item.key === "admin") {
      for (const page of ADMIN_PAGES) if (!on(page.href)) items.push({ group: GO_TO_GROUP, icon: item.icon, label: page.label, meta: "Admin", href: page.href });
    }
  }
  return items;
}
