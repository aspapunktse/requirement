/**
 * The registry behind the role-aware help pages (#506, design proposal C of "access states"): one description per page of what it is,
 * who may open it, which Help guide explains the task and which navigation item it belongs to. `roles` always comes from the same rule
 * function or constant the page's own check uses, never a retyped list, so the person the help page suggests can really open the page.
 * Pure data: nothing here depends on a row, so nothing here can tell whether a record exists.
 */
import { UserRole } from "@prisma/client";
import type { NavKey } from "@/components/app-nav";
import { ROLES_ALLOWED_TO_READ_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { ROLES_ALLOWED_TO_MANAGE_CATALOG, ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE } from "@/lib/catalog";
import { ROLES_ALLOWED_TO_CURATE_BOUNDARIES } from "@/lib/compliance-boundary";
import { canEditControlLibrary } from "@/lib/control-library";
import { canSeeDraftFrameworks } from "@/lib/frameworks";
import {
  ROLES_ALLOWED_TO_READ_CONTROL_PACKS,
  ROLES_ALLOWED_TO_READ_INTERNAL_AUDITS,
  ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS,
} from "@/lib/internal-audit-rules";
import { canViewBusinessRiskOwnerDashboard } from "@/lib/business-risk-owner-rules";
import { canManageLeadershipReport } from "@/lib/leadership-report-rules";
import { ROLES_ALLOWED_TO_READ_ORGANIZATION_RISKS } from "@/lib/risk-roles";
import { ROLES_ALLOWED_TO_CREATE_SYSTEM } from "@/lib/system-permissions";
import { canReadReviewTemplate, canSeeVendorReviews } from "@/lib/vendor-review-rules";
import { canCurateVendors } from "@/lib/vendor-rules";

export const ALL_ROLES: UserRole[] = Object.values(UserRole);

/** The roles a rule function admits, asked one role at a time. */
export function rolesWhere(allows: (user: { id: string; role: UserRole }) => boolean): UserRole[] {
  return ALL_ROLES.filter((role) => allows({ id: "", role }));
}

/** The Help guides the pages link to, with their headings (kept here: a page that refuses doesn't read the guide's file). */
export const HELP_GUIDES = {
  "how-it-works/system-lifecycle": "The life of a System",
  "roles/admin": "Admin",
  "roles/business-risk-owner": "Business Risk Owner",
  "roles/compliance-manager": "Compliance Manager",
  "tasks/answer-check-up": "Answer a Check-up",
  "tasks/assess-controls": "Assess Controls and add evidence",
  "tasks/compare-candidates": "Compare Candidates",
  "tasks/create-system": "Create and classify a System",
  "tasks/export-boundary-statement": "Review and export a Boundary's Statement of Applicability",
  "tasks/identify-review-flow": "Identify your System’s review flow",
  "tasks/maintain-business-service": "Record and test recovery for a Business Service",
  "tasks/maintain-controls": "Maintain the Control Library",
  "tasks/manage-policies": "Publish, acknowledge and review a policy",
  "tasks/manage-review-groups": "Set up Review Groups",
  "tasks/manage-users": "Manage Users and roles",
  "tasks/plan-and-document-audits": "Plan an audit and prepare Workpapers",
  "tasks/provide-documents": "Provide required documents",
  "tasks/publish-framework": "Author and publish a Framework",
  "tasks/publish-leadership-report": "Prepare and share a Leadership Report",
  "tasks/rate-risks": "Rate a Risk and check it against appetite",
  "tasks/record-processing-activity": "Record and screen a Processing Activity",
  "tasks/renew-evidence": "Renew Control Evidence",
  "tasks/request-waiver-approval": "Request and decide a Waiver Approval",
  "tasks/review-critical-vendor": "Review a Critical Vendor",
  "tasks/verify-corrective-action": "Submit and verify a Corrective Action",
} as const;
type HelpGuide = keyof typeof HELP_GUIDES;

export type AccessPage = {
  /** The page's name, as its heading writes it. */
  title: string;
  /** What someone does there, after "you can't ..." and "I need to ...". */
  does: string;
  /** Who may open it. */
  roles: readonly UserRole[];
  /** The Help guide for the task, under `/help`. */
  help: HelpGuide;
  /** The header item the page sits under: left out of the "Meanwhile" links. */
  nav: NavKey;
  /** For a page everyone may open: whom to ask when a record is missing. */
  ask?: readonly UserRole[];
};

const page = (title: string, does: string, help: HelpGuide, nav: NavKey, roles: readonly UserRole[] = ALL_ROLES, ask?: readonly UserRole[]): AccessPage => ({
  title,
  does,
  help,
  nav,
  roles,
  ...(ask && { ask }),
});

const ADMINS = ROLES_ALLOWED_TO_MANAGE_CATALOG;
const AUDIT_READERS = ROLES_ALLOWED_TO_READ_INTERNAL_AUDITS;
const AUDIT_WRITERS = ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS;
const FRAMEWORK_CURATORS = rolesWhere(canSeeDraftFrameworks);
const VENDOR_REVIEW_READERS = rolesWhere((user) => canSeeVendorReviews(user, null));

export const ACCESS_PAGES = {
  "not-found": page("This page", "open the page", "how-it-works/system-lifecycle", "home"),
  home: page("Home", "see your tasks", "how-it-works/system-lifecycle", "home"),
  systems: page("Systems", "see Systems", "tasks/create-system", "systems"),
  system: page("System", "open this System", "how-it-works/system-lifecycle", "systems"),
  "system-new": page("New System", "create a System", "tasks/create-system", "systems", ROLES_ALLOWED_TO_CREATE_SYSTEM),
  "system-posture": page("Posture Brief", "read a System's Posture Brief", "tasks/assess-controls", "systems"),
  "system-processing": page("Personal data", "see a System's Processing Activities", "tasks/record-processing-activity", "systems"),
  "system-ai": page("AI use cases on a System", "see a System's AI use cases", "tasks/identify-review-flow", "systems"),
  "oscal-package": page("OSCAL Package", "review a System's OSCAL Package", "how-it-works/system-lifecycle", "systems"),
  "oscal-release": page("OSCAL Release", "read an OSCAL Release", "how-it-works/system-lifecycle", "systems"),
  "ai-use-cases": page("AI use cases", "see AI use cases", "tasks/identify-review-flow", "systems"),
  "ai-use-case-new": page("Register an AI use case", "register an AI use case", "tasks/identify-review-flow", "systems", ADMINS),
  "business-services": page("Business Services", "see Business Services", "tasks/maintain-business-service", "systems"),
  "processing-activities": page("Processing Activities", "see Processing Activities", "tasks/record-processing-activity", "systems"),
  comparisons: page("Comparisons", "see Comparisons", "tasks/compare-candidates", "systems"),
  "waiver-approvals": page("Waiver Approvals", "see Waiver Approvals", "tasks/request-waiver-approval", "systems"),
  vendors: page("Vendors", "see Vendors", "tasks/review-critical-vendor", "systems"),
  "vendor-review": page("Vendor review", "see this Vendor's reviews", "tasks/review-critical-vendor", "systems", VENDOR_REVIEW_READERS),
  "legacy-vendors": page("Legacy vendors", "link legacy vendor details", "tasks/review-critical-vendor", "systems", rolesWhere(canCurateVendors)),
  "vendor-review-template": page("Vendor review questions", "open the Vendor review questionnaire", "tasks/review-critical-vendor", "systems", rolesWhere(canReadReviewTemplate)),
  "information-types": page("Information Types", "see Information Types", "tasks/identify-review-flow", "information-types"),
  "document-requirements": page("Document Requirements", "see Document Requirements", "tasks/provide-documents", "document-requirements"),
  controls: page("Controls", "see the Control Library", "tasks/maintain-controls", "controls"),
  "control-new": page("New Control", "create a Control", "tasks/maintain-controls", "controls", ROLES_ALLOWED_TO_MANAGE_REQUIREMENT_DATABASE),
  "control-edit": page("Edit Control", "edit a Control", "tasks/maintain-controls", "controls", rolesWhere(canEditControlLibrary)),
  "evidence-renewals": page("Evidence renewals", "renew Evidence", "tasks/renew-evidence", "controls"),
  policies: page("Organization Policies", "read Organization Policies", "tasks/manage-policies", "controls"),
  "organization-controls": page("Organization Controls", "see the Organization's Controls", "tasks/maintain-controls", "controls"),
  risks: page("Risks", "see Risks", "tasks/rate-risks", "risks"),
  "organization-risks": page("Organization Risks", "see Organization Risks", "tasks/rate-risks", "risks", ROLES_ALLOWED_TO_READ_ORGANIZATION_RISKS),
  "check-ups": page("Check-ups", "answer a Check-up", "tasks/answer-check-up", "check-ups"),
  "internal-audits": page("Internal Audits", "read Internal Audits and their Check-ups", "tasks/plan-and-document-audits", "internal-audits", AUDIT_READERS),
  "internal-audit-new": page("New Internal Audit", "create an Internal Audit", "tasks/plan-and-document-audits", "internal-audits", AUDIT_WRITERS),
  "internal-audit-edit": page("Edit Internal Audit", "edit an Internal Audit", "tasks/plan-and-document-audits", "internal-audits", AUDIT_WRITERS),
  "control-packs": page("Control Packs", "see Control Packs", "tasks/plan-and-document-audits", "internal-audits", ROLES_ALLOWED_TO_READ_CONTROL_PACKS),
  "recurring-audits": page("Recurring Internal Audits", "see recurring Internal Audits", "tasks/plan-and-document-audits", "internal-audits", AUDIT_READERS),
  "audit-plan": page("Audit Plan", "read the Audit Plan", "tasks/plan-and-document-audits", "internal-audits", ROLES_ALLOWED_TO_READ_AUDIT_PLANS),
  "corrective-actions": page("Corrective Actions", "see Corrective Actions", "tasks/verify-corrective-action", "corrective-actions"),
  "statement-of-applicability": page("Statement of Applicability", "read the Statement of Applicability", "tasks/export-boundary-statement", "soa"),
  "compliance-boundaries": page("Compliance Boundaries", "see Compliance Boundaries", "tasks/export-boundary-statement", "boundaries", ALL_ROLES, ROLES_ALLOWED_TO_CURATE_BOUNDARIES),
  "boundary-new": page("New Compliance Boundary", "add a Compliance Boundary", "roles/compliance-manager", "boundaries", ROLES_ALLOWED_TO_CURATE_BOUNDARIES),
  "boundary-edit": page("Edit Compliance Boundary", "edit a Compliance Boundary", "roles/compliance-manager", "boundaries", ROLES_ALLOWED_TO_CURATE_BOUNDARIES),
  "leadership-reports": page("Leadership Reports", "see Leadership Reports", "tasks/publish-leadership-report", "boundaries"),
  // By role alone only an Admin opens any report; the Business Risk Owner and Boundary Owner open their own scope's.
  "leadership-report": page(
    "Leadership Report",
    "open this Leadership Report",
    "tasks/publish-leadership-report",
    "boundaries",
    rolesWhere((user) => canManageLeadershipReport(user, { businessUnitId: null, boundaryId: null }, [])),
  ),
  frameworks: page("Frameworks", "see Frameworks", "tasks/publish-framework", "frameworks", ALL_ROLES, FRAMEWORK_CURATORS),
  "framework-new": page("New Framework", "add a Framework", "tasks/publish-framework", "frameworks", FRAMEWORK_CURATORS),
  "framework-edit": page("Edit Framework", "edit a Framework", "tasks/publish-framework", "frameworks", FRAMEWORK_CURATORS),
  "regulatory-changes": page("Regulatory changes", "see regulatory changes", "tasks/publish-framework", "frameworks"),
  "business-risk-owner": page("My Business Risks", "view this dashboard", "roles/business-risk-owner", "business-risk-owner", rolesWhere(canViewBusinessRiskOwnerDashboard)),
  settings: page("Settings", "change settings", "roles/admin", "admin", ADMINS),
  users: page("Users", "manage Users", "tasks/manage-users", "admin", ADMINS),
  "review-groups": page("Review Groups", "manage Review Groups", "tasks/manage-review-groups", "admin", ADMINS),
  "business-units": page("Business Units", "manage the Business Unit catalog", "roles/admin", "admin", ADMINS),
  "business-areas": page("Business Areas", "manage Business Areas", "roles/admin", "admin", ADMINS),
  "business-risk-owner-assignments": page("Business Risk Owners", "manage Business Risk Owner assignments", "roles/admin", "admin", ADMINS),
  "deployment-facets": page("Deployment Facets", "manage the Deployment Facet catalog", "roles/admin", "admin", ADMINS),
} satisfies Record<string, AccessPage>;

export type AccessPageKey = keyof typeof ACCESS_PAGES;
