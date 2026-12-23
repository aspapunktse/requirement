import type { UserRole } from "@prisma/client";
import { systemsWithFrameworkInScope } from "@/lib/effective-framework-scope";
import { prisma } from "@/lib/prisma";
import type { TaskRow } from "@/lib/task-row";
import type { NavTile } from "@/components/ui/TileNav";
import { getAllOpenRisks } from "@/lib/dashboard";
import { getOpenStepsForUser } from "@/lib/review-steps";
import { getOpenVerdictsForUser } from "@/lib/evaluation-og1";
import { getGateTasksForUser } from "@/lib/gate-decisions";
import { getOpenRecommendationsForUser } from "@/lib/evaluation-oag";
import { getChangeReviewDecisionTasksForUser, getOpenChangeReviewRecommendationsForUser } from "@/lib/change-review";
import { scopedSystemsWhere, getAssignedScope } from "@/lib/business-risk-owner";
import { getActionableQueries } from "@/lib/assessment-queries";
import { queryHref } from "@/lib/system-links";
import { getOwnerTasks, mergeTaskRows } from "@/lib/owner-tasks";
import { getControlOwnerTasks } from "@/lib/control-owner-tasks";
import { getNeedsNewOwnerTasks } from "@/lib/needs-new-owner-tasks";
import { getRiskOwnerTasks } from "@/lib/risk-owner-tasks";
import { breachOf, breachText, CURRENT_RATING_SELECT, readRiskAppetiteThreshold, type AppetiteBreach } from "@/lib/risk-appetite";
import { getVendorReviewTasks } from "@/lib/vendor-review-tasks";
import { getEvidenceRenewalTasks } from "@/lib/evidence-renewal-tasks";
import { getRiskAnalysisTasks } from "@/lib/risk-analysis-tasks";
import { getCorrectiveActionTasks } from "@/lib/corrective-action-tasks";
import { getWaiverApprovalTasks, getWaiverExpiryTasks } from "@/lib/waiver-approval-tasks";
import { getLeadershipReportTasks } from "@/lib/leadership-report-tasks";
import { getAuditPlanTasks } from "@/lib/audit-plan-tasks";
import { getWorkpaperTasks } from "@/lib/workpaper-tasks";
import { getPrivacyDecisionTasks } from "@/lib/privacy-decision-tasks";
import { getRecoveryExerciseTasks } from "@/lib/recovery-exercise-tasks";
import { getRegulatoryChangeTasks } from "@/lib/regulatory-change-tasks";
import { getAiDecisionTasks } from "@/lib/ai-decision-tasks";
import { getPolicyAcknowledgementTasks } from "@/lib/policy-acknowledgement-tasks";
import { getPolicyApprovalTasks } from "@/lib/policy-approval-tasks";
import { getPolicyReviewTasks } from "@/lib/policy-review-tasks";
import { getCheckUpTasks, MY_CHECK_UPS_HREF } from "@/lib/check-up-tasks";
import { countAwaitingEvaluation } from "@/lib/check-up-evaluations";
import { riskSeverityTone } from "@/lib/status-tones";
import { OWNER_REQUIRED_RISK_STATUSES } from "@/lib/risk-analysis";
import {
  canReadOrganizationRisks,
  ROLES_ALLOWED_TO_ASSIGN_RISK_OWNER,
  ORGANIZATION_RISK_LABEL,
  ORGANIZATION_RISKS_HREF,
  riskHref,
  RISK_INCLUDE,
  SYSTEM_RISK_WHERE,
} from "@/lib/risks";
import { visibleFrameworksWhere } from "@/lib/frameworks";
import { canReadInternalAudits } from "@/lib/internal-audit-rules";
import { isReadOnlySystemRole } from "@/lib/system-permissions";
import { frameworkLabel } from "@/lib/framework-label";
import { BASE_REVIEW_STEP_NAME } from "@/lib/review-steps";
import { loadRecentActivity } from "./home-activity";
import { SHOW_STAT_TRENDS } from "./home-config";
import { computeTrends } from "./home-trends";
import { applySnapshotPoints, readSnapshotPoints } from "./home-snapshots";
import {
  daysSince,
  loadAuditOverview,
  loadFrameworkRingsPicture,
  loadOnboardedByBusinessUnitPicture,
  loadPipelinePicture,
  loadPortfolioPicture,
  loadUsersByRolePicture,
  pipelineFlags,
  REVIEW_TARGET_DAYS,
  reviewWaitPicture,
  riskHeatPicture,
} from "./home-pictures";
import type { HomeActivity, HomeLane, HomePicture, HomeStat, HomeTask } from "@/components/home-types";

/** Compliance Manager, Admin and Internal Auditor shortcut to the Organization's Control implementations (#120, #147). */
const ORGANIZATION_CONTROLS_TILE: NavTile = {
  title: "Organization Controls",
  description: "How the Organization implements its Organizational and Both Controls.",
  href: "/organization/controls",
};

/** Every role can read the Statement of Applicability (#145). */
const STATEMENT_OF_APPLICABILITY_TILE: NavTile = {
  title: "Statement of Applicability",
  description: "Every Control: included or excluded, why, and how far it is implemented.",
  href: "/statement-of-applicability",
};

/** The roles that read Internal Audits without running them (#152); the Internal Auditor's own tile is in its case. */
const INTERNAL_AUDITS_READ_TILE: NavTile = {
  title: "Internal Audits",
  description: "Read-only: the audits the Internal Auditors plan and run.",
  href: "/internal-audits",
};

/** The read-only Control Library (#169), for the roles that don't have the editor tile. */
const CONTROL_LIBRARY_TILE: NavTile = {
  title: "Control Library",
  description: "Every Control: what it applies to and the Requirements it satisfies. Read-only.",
  href: "/controls",
};

/** The Risks that belong to no System (#157): managed by the Risk Owner and the Admin, read by the Internal Auditor. */
const ORGANIZATION_RISKS_TILE: NavTile = {
  title: "Organization Risks",
  description: "Risks that belong to no System, opened by an Internal Audit's Nonconformity on the Organization.",
  href: ORGANIZATION_RISKS_HREF,
};

/** Anyone with a Check-up addressed to them can reach the answered ones too (#155); shown only to those who have one. */
const MY_CHECK_UPS_TILE: NavTile = {
  title: "Your Check-ups",
  description: "The Check-ups addressed to you, open and answered. An answer can be changed until the Internal Auditor evaluates it.",
  href: MY_CHECK_UPS_HREF,
};

export type RoleView = {
  lede: string;
  /** What the role is scoped to (a Business Risk Owner's Business Units and Frameworks), shown as a chip. */
  scope?: string;
  stats: HomeStat[];
  /** Always a list (possibly empty): the page shows an empty state instead of hiding the section. */
  tasks: HomeTask[];
  tiles: NavTile[];
  picture: HomePicture;
  activity: HomeActivity[];
};

/** What a role's own case builds, before the owner / Control Owner / Check-up rows and the lanes are added. */
type RoleViewDraft = {
  lede: string;
  scope?: string;
  stats: HomeStat[];
  tasks?: (TaskRow & { updatedAt?: Date })[];
  tiles: NavTile[];
  picture?: HomePicture;
  /** When each review the Reviewer waits on was submitted, for the trend of its figures. */
  reviewStarts?: Date[];
  /** The Risks the Risk Owner owns, by id (`Risk.ownerId`), which their list puts first (#699). */
  ownRiskIds?: Set<string>;
};

/**
 * Whose move a task is (proposal A's urgency lanes). The one place the rule lives, from the row's kind and
 * status chip:
 * - "Your move": anything the user must act on now: a rejected System, Controls to assess, a Query awaiting
 *   a reply, an open Risk rated Critical or High, a Control implementation to start or continue, an overdue
 *   Check-up, a System awaiting the user's review, an audit with answers to evaluate or ready to close.
 * - "Waiting on others": the ball is with someone else: an owned System in review, an audit whose Check-ups
 *   the owners have not answered yet.
 * - "Coming up": not yet due or only getting stale: a stale assessment, an open Check-up that is not
 *   overdue, a Medium or Low Risk, a draft audit.
 * Anything else is the user's move: a row nobody else is working on should not hide in a quiet lane.
 */
export function classifyLane(row: { kind: string; status: string }): HomeLane {
  switch (row.kind) {
    case "System":
      if (row.status === "In review") return "waiting";
      return row.status === "Stale assessment" ? "soon" : "you";
    case "Risk":
      // A Risk above the Risk appetite (#635) is always the user's move, whatever its severity.
      return row.status === "Critical" || row.status === "High" || row.status === "Above appetite" ? "you" : "soon";
    case "Check-up":
      return row.status === "Overdue" ? "you" : "soon";
    case "Corrective Action":
      // The fixer's open action is theirs but not urgent until it is overdue; their submitted revision is waiting on the audit team;
      // the audit team's flagged ones, what awaits their verification and a returned action are their move.
      // A target owner's read-only "Following" row (#589) is always waiting on others, whatever state the action is in.
      if (row.status === "Awaiting verification" || row.status === "Following") return "waiting";
      return row.status === "Open" ? "soon" : "you";
    case "Leadership Report":
      // A draft is the owner's to write, but nothing is late until approval has a date (#643).
      return "soon";
    case "Audit":
      if (row.status === "Waiting on owners") return "waiting";
      return row.status === "Draft" ? "soon" : "you";
    default:
      return "you";
  }
}

/** The one primary action of a task row: a short verb for the button, from its kind, status and the user's role. */
export function taskAction(row: { kind: string; status: string }, role: UserRole): string {
  switch (row.kind) {
    case "System":
      if (row.status === "Rejected") return "Fix and resubmit";
      if (row.status === "Needs assessment") return "Assess";
      if (row.status === "Awaiting your decision") return "Decide";
      if (row.status === "In review") return "View";
      return "Review";
    case "Query":
      return row.status === "Awaiting your reply" ? "Reply" : "Open";
    case "Risk":
      // Only roles that may act on a Risk (change its status or assign its owner) get "Update".
      return ROLES_ALLOWED_TO_ASSIGN_RISK_OWNER.includes(role) ? "Update" : "View";
    case "Check-up":
      return "Answer";
    case "Risk Analysis":
      return "Conduct";
    case "Leadership Report":
      return "Write commentary";
    case "Corrective Action":
      if (row.status === "Unassigned" || row.status === "Needs reassignment") return "Assign";
      if (row.status === "To verify") return "Verify";
      if (row.status === "Returned") return "Fix and resubmit";
      if (row.status === "Open" || row.status === "Overdue") return "Submit fix";
      return row.status === "No due date" ? "Set due date" : "Open";
    case "Recovery exercise":
      return row.status === "Returned" ? "Fix and resubmit" : "Sign off";
    case "AI use case review":
      return "Decide";
    case "Privacy screening":
      return "Screen";
    case "DPIA":
      return "Decide";
    case "Control":
      return row.status === "Not started" ? "Start" : "Continue";
    case "User":
      return "Hand over";
    case "Audit":
      if (row.status === "Draft") return "Continue draft";
      if (row.status === "Ready to close") return "Close audit";
      return row.status === "Waiting on owners" ? "View" : "Evaluate next";
    default:
      return "Open";
  }
}

function toHomeTask(row: TaskRow, role: UserRole, now: Date): HomeTask {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    ...(row.subtitle !== undefined && { subtitle: row.subtitle }),
    tone: row.tone,
    status: row.status,
    href: row.href,
    lane: classifyLane(row),
    days: row.updatedAt ? daysSince(row.updatedAt, now) : null,
    action: taskAction(row, role),
  };
}

/** A figure that carries the ids of the tasks it counts (`taskIds`) reads as "something to do" when above zero. */
function decorateStat(stat: HomeStat): HomeStat {
  const tone = stat.tone ?? (stat.taskIds && typeof stat.value === "number" && stat.value > 0 ? "warn" : stat.label === "Onboarded systems" ? "ok" : undefined);
  return { ...stat, ...(tone && { tone }) };
}

function titleCase(value: string): string {
  return value.charAt(0) + value.slice(1).toLowerCase();
}

/** Systems the user owns that are In Review: the Reviewers' move, so "waiting on others" (owner tasks skip them). */
async function ownedInReviewRows(user: { id: string; role: UserRole }): Promise<TaskRow[]> {
  if (isReadOnlySystemRole(user)) return [];
  const systems = await prisma.system.findMany({ where: { ownerId: user.id, status: "IN_REVIEW" }, orderBy: { updatedAt: "asc" }, select: { id: true, name: true, updatedAt: true } });
  return systems.map(
    (system): TaskRow => ({
      id: `${system.id}:in-review`,
      kind: "System",
      title: system.name,
      subtitle: "Submitted for review, waiting for a decision",
      tone: "neutral",
      status: "In review",
      updatedAt: system.updatedAt,
      href: `/systems/${system.id}`,
    }),
  );
}

/**
 * The role's own view with the task rows that need a decision from the user (Review Steps, OG1 verdicts, OAG and Change Review
 * Recommendations, gate decisions). The loaders of those rows are independent, so they run side by side.
 */
async function roleDraftView(user: { id: string; name: string; role: UserRole }): Promise<RoleViewDraft> {
  const gates = ["QUALIFICATION", "OG2", "OG3"] as const;
  const [openVerdicts, openSteps, openRecommendations, openChangeReviewRecommendations, gateTasks, changeReviewDecisions] = await Promise.all([
    getOpenVerdictsForUser(user),
    getOpenStepsForUser(user),
    getOpenRecommendationsForUser(user),
    getOpenChangeReviewRecommendationsForUser(user),
    Promise.all(gates.map(async (gate) => (await getGateTasksForUser(user, gate)).map((system) => ({ system, gate })))),
    getChangeReviewDecisionTasksForUser(user),
  ]);
  const openVerdictRows = openVerdicts.map(
    ({ system, participant }): TaskRow => ({
      id: `${system.id}:verdict:${participant.reviewGroupId ?? "base"}`,
      kind: "System",
      title: system.name,
      subtitle: `${participant.name} · OG1 verdict`,
      tone: "accent",
      status: "Awaiting verdict",
      updatedAt: system.updatedAt,
      href: `/systems/${system.id}#evaluation`,
    }),
  );
  const reviewStepRows = openSteps.map(
    ({ system, step }): TaskRow => ({
      // The base step keeps the System's id (a Reviewer's row since before Review Steps); a group's step has its own row.
      id: step.reviewGroupId === null ? system.id : `${system.id}:step:${step.reviewGroupId}`,
      kind: "System",
      title: system.name,
      subtitle: step.name,
      tone: "accent",
      status: "Awaiting review",
      updatedAt: system.updatedAt,
      href: `/systems/${system.id}`,
    }),
  );
  // A group's open Recommendation at the OAG review, like an OG1 verdict (#331).
  const openRecommendationRows = openRecommendations.map(
    ({ system, stage, participant }): TaskRow => ({
      id: `${system.id}:recommendation:${participant.reviewGroupId ?? "base"}`,
      kind: "System",
      title: system.name,
      subtitle: `${participant.name} · OAG review Recommendation${stage === "OAG_REVIEW_2" ? " (before OG3)" : ""}`,
      tone: "accent",
      status: "Awaiting Recommendation",
      updatedAt: system.updatedAt,
      href: `/systems/${system.id}#evaluation`,
    }),
  );
  // A group's open Recommendation on a Change Review of a System with an ATO or Onboarded (#334, #437).
  const changeReviewRecommendationRows = openChangeReviewRecommendations.map(
    ({ system, participant }): TaskRow => ({
      id: `${system.id}:change-review:${participant.reviewGroupId ?? "base"}`,
      kind: "System",
      title: system.name,
      subtitle: `${participant.name} · Change Review Recommendation`,
      tone: "accent",
      status: "Awaiting Recommendation",
      updatedAt: system.updatedAt,
      href: `/systems/${system.id}#change-review`,
    }),
  );
  reviewStepRows.push(...openVerdictRows, ...openRecommendationRows, ...changeReviewRecommendationRows);
  // A System waiting at Qualification, OG2 or OG3 is a task for its Business System Owner (#330, #331).
  const GATE_TASK_SUBTITLE = { QUALIFICATION: "Qualification: worth a full evaluation?", OG2: "OG2: proceed?", OG3: "OG3: authorize to operate?" } as const;
  const gateRows = gateTasks
    .flat()
    .map(
      ({ system, gate }): TaskRow => ({
        id: `${system.id}:${gate.toLowerCase()}`,
        kind: "System",
        title: system.name,
        subtitle: GATE_TASK_SUBTITLE[gate],
        tone: "accent",
        status: "Awaiting your decision",
        updatedAt: system.updatedAt,
        href: `/systems/${system.id}#evaluation`,
      }),
    );
  // A Change Review whose groups have all recommended waits for its Business System Owner (#334).
  const changeReviewDecisionRows = changeReviewDecisions.map(
    (system): TaskRow => ({
      id: `${system.id}:change-review-decision`,
      kind: "System",
      title: system.name,
      subtitle: "Change Review: accept, or revoke the ATO?",
      tone: "accent",
      status: "Awaiting your decision",
      updatedAt: system.updatedAt,
      href: `/systems/${system.id}#change-review`,
    }),
  );
  gateRows.push(...changeReviewDecisionRows);
  return roleOwnView(user, reviewStepRows)
      .then((own) => withReviewStepTasks(own, user, reviewStepRows))
      .then((own) => (gateRows.length === 0 ? own : { ...own, tasks: [...(own.tasks ?? []), ...gateRows] }))
      .then((own) => withMemberQueryTasks(own, user))
      .then((own) => withControlLibraryTile(own, user))
      .then(withStatementOfApplicabilityTile)
      .then((view) => withOrganizationRisksTile(user, view))
      .then((view) => withInternalAuditsReadTile(user, view));
}

/**
 * What `/home` shows for `user`: the role's own view (lede, stats, tasks,
 * tiles) plus, for anyone who owns at least one System, the owner tasks
 * (#98). Ownership is `ownerId` alone, whatever the role, so a REVIEWER or
 * VIEWER who owns a System also sees its rejected / stale / needs-assessment
 * rows and the Queries awaiting their reply. A user who owns nothing sees
 * exactly the role view. A COMPLIANCE_MANAGER or INTERNAL_AUDITOR never gets System
 * owner tasks, and a SYSTEM_OWNER always gets the section, even while it's empty.
 *
 * Control Owner tasks (#120) are separate: one row per Control the user owns
 * whose Organization Control Implementation is Not Started or In Progress, for
 * any role but the strictly read-only INTERNAL_AUDITOR (who may not edit the
 * implementation), a COMPLIANCE_MANAGER included (owning a Control is not owning a
 * System). They follow the System owner rows and come before the role's own.
 *
 * Open Risks the user is the Risk owner of (#360) are rows too, for any role but the Internal Auditor, linking to the opened Risk,
 * after the Control Owner rows.
 *
 * Open Check-ups (#155) addressed to the user, as the owner of the System or the Control Owner
 * of an Organization-level target, are rows too, for any role but the Internal Auditor (who may
 * not answer its own audit's Check-ups), after the Control Owner rows. A user with any Check-up,
 * answered ones included, also gets the "Your Check-ups" tile.
 */
export async function roleView(user: { id: string; name: string; role: UserRole }, now = new Date()): Promise<RoleView> {
  const [view, owner, controlRows, riskOwnerRows, riskAnalysisRows, checkUps, inReviewRows, activity, newOwnerRows, vendorReviewRows, renewalRows, correctiveActionRows, waiverApprovalRows, waiverExpiryRows, policyApprovalRows, policyAcknowledgementRows, policyReviewRows, leadershipReportRows, auditPlanRows, workpaperRows, privacyRows, recoveryExerciseRows, regulatoryChangeRows, aiDecisionRows] = await Promise.all([
    roleDraftView(user),
    getOwnerTasks(user),
    getControlOwnerTasks(user),
    getRiskOwnerTasks(user),
    getRiskAnalysisTasks(user),
    getCheckUpTasks(user),
    ownedInReviewRows(user),
    loadRecentActivity(user, now),
    getNeedsNewOwnerTasks(user),
    getVendorReviewTasks(user, now),
    getEvidenceRenewalTasks(user, now),
    getCorrectiveActionTasks(user, now),
    getWaiverApprovalTasks(user),
    getWaiverExpiryTasks(user, now),
    getPolicyApprovalTasks(user),
    getPolicyAcknowledgementTasks(user, now),
    getPolicyReviewTasks(user, now),
    getLeadershipReportTasks(user),
    getAuditPlanTasks(user),
    getWorkpaperTasks(user),
    getPrivacyDecisionTasks(user),
    getRecoveryExerciseTasks(user),
    getRegulatoryChangeTasks(user, now),
    getAiDecisionTasks(user),
  ]);
  const isSystemOwnerRole = user.role === "SYSTEM_OWNER";
  if (checkUps.total > 0) view.tiles = [...view.tiles, MY_CHECK_UPS_TILE];

  let stats = [...view.stats];
  // Each owner figure counts its own task rows, and pressing its card shows exactly those (#696).
  const ownerStat = (label: string, taskIds: string[]): HomeStat => ({ label, value: taskIds.length, taskIds });
  let tasks = view.tasks ?? [];
  if (isSystemOwnerRole || owner.ownedCount > 0 || controlRows.length > 0 || riskOwnerRows.length > 0 || riskAnalysisRows.length > 0 || checkUps.rows.length > 0 || newOwnerRows.length > 0 || vendorReviewRows.length > 0 || renewalRows.length > 0 || correctiveActionRows.length > 0 || waiverApprovalRows.length > 0 || waiverExpiryRows.length > 0 || policyApprovalRows.length > 0 || policyAcknowledgementRows.length > 0 || policyReviewRows.length > 0 || leadershipReportRows.length > 0 || auditPlanRows.length > 0 || workpaperRows.length > 0 || privacyRows.length > 0 || recoveryExerciseRows.length > 0 || regulatoryChangeRows.length > 0 || aiDecisionRows.length > 0) {
    if (isSystemOwnerRole) {
      stats.push(ownerStat("Needing attention", owner.attentionTaskIds));
      stats.push(ownerStat("Open questions", owner.openQuestionTaskIds));
    } else if (owner.ownedCount > 0) {
      // A second headline pair next to the role's own would clutter the strip.
      // "Your Systems needing attention" is always new information; the open
      // questions are skipped where the role's own "Open questions" stat
      // already counts them (REVIEWER, RISK_OWNER: it spans every System,
      // owner-side Queries on owned Systems included).
      stats.push(ownerStat("Your Systems needing attention", owner.attentionTaskIds));
      if (!stats.some((stat) => stat.label === "Open questions")) {
        stats.push(ownerStat("Open questions", owner.openQuestionTaskIds));
      }
    }
    tasks = mergeTaskRows([...owner.rows, ...controlRows, ...riskOwnerRows, ...riskAnalysisRows, ...checkUps.rows, ...newOwnerRows, ...vendorReviewRows, ...renewalRows, ...correctiveActionRows, ...waiverApprovalRows, ...waiverExpiryRows, ...policyApprovalRows, ...policyAcknowledgementRows, ...policyReviewRows, ...leadershipReportRows, ...auditPlanRows, ...workpaperRows, ...privacyRows, ...recoveryExerciseRows, ...regulatoryChangeRows, ...aiDecisionRows], tasks);
  }
  tasks = [...tasks, ...inReviewRows];
  stats = stats.map(decorateStat);
  const queryScope =
    user.role === "REVIEWER" || user.role === "RISK_OWNER"
      ? undefined
      : { ownerId: user.id };
  // The trends (derived from timestamps, and the recorded snapshots that replace their past points) and the System Owner's pipeline
  // picture are independent reads, so they run side by side.
  const [derived, snapshotPoints, loadedPicture] = await Promise.all([
    computeTrends(
      user,
      stats.map((stat) => stat.label),
      { reviewStarts: view.reviewStarts, attentionSystemIds: [...pipelineFlags(owner.rows).keys()], queryScope },
      now,
    ),
    SHOW_STAT_TRENDS ? readSnapshotPoints(user, stats.map((stat) => stat.label), now) : [],
    isSystemOwnerRole ? loadPipelinePicture(user.id, pipelineFlags(owner.rows)) : undefined,
  ]);
  // Past points with a recorded daily snapshot (#227) replace the values derived from timestamps.
  const trends = applySnapshotPoints(derived, snapshotPoints);
  stats = stats.map((stat) => (trends[stat.label] ? { ...stat, trend: trends[stat.label] } : stat));

  const picture = loadedPicture ?? view.picture ?? EMPTY_PICTURE;

  return {
    lede: view.lede,
    ...(view.scope && { scope: view.scope }),
    stats,
    tasks: tasks.map((row) => ({ ...toHomeTask(row, user.role, now), ...(view.ownRiskIds?.has(row.id) && { ownRisk: true }) })),
    tiles: view.tiles,
    picture,
    activity,
  };
}

const EMPTY_PICTURE: HomePicture = { type: "mosaic", title: "Overview", note: "", empty: "Nothing to show yet.", groups: [] };

/**
 * Open Assessment Queries on Controls in the remit of the user's Review Groups, where it is the
 * reviewer side's turn (#201). A Reviewer's and a Risk Owner's own view already lists every Query, so
 * they are skipped; an Internal Auditor is never a member. Rows already in the view are not repeated.
 */
async function withMemberQueryTasks(view: RoleViewDraft, user: { id: string; role: UserRole }): Promise<RoleViewDraft> {
  if (user.role === "REVIEWER" || user.role === "RISK_OWNER" || user.role === "INTERNAL_AUDITOR") return view;
  // One read, empty for anyone in no group: this runs on every landing page.
  const systems = await prisma.system.findMany({
    where: { ...systemsWithFrameworkInScope({ reviewGroup: { members: { some: { id: user.id } } } }), ownerId: { not: user.id } },
    select: { id: true },
  });
  if (systems.length === 0) return view;
  const queries = await getActionableQueries(
    user,
    systems.map((system) => system.id),
    { membershipOnly: true },
  );
  const seen = new Set((view.tasks ?? []).map((row) => row.id));
  const rows = queries
    .filter((query) => !seen.has(query.id))
    .map((query): TaskRow => ({
      id: query.id,
      kind: "Query",
      title: query.controlTitle,
      subtitle: query.systemName,
      tone: "accent",
      status: "Your turn",
      updatedAt: query.updatedAt,
      href: queryHref(query.systemId, query.controlCode, query.id),
    }));
  return rows.length === 0 ? view : { ...view, tasks: [...(view.tasks ?? []), ...rows] };
}

/**
 * Open Review Steps the user can decide (#199): a Reviewer's own view already lists them; for every other
 * role (an Admin, or anyone who is a member of a Review Group) they follow the role's own tasks.
 */
function withReviewStepTasks(view: RoleViewDraft, user: { role: UserRole }, rows: TaskRow[]): RoleViewDraft {
  if (user.role === "REVIEWER" || rows.length === 0) return view;
  return { ...view, tasks: [...(view.tasks ?? []), ...rows] };
}

/** Admin and Compliance Manager already have the editor tile; everyone else gets the read-only page. */
function withControlLibraryTile(view: RoleViewDraft, user: { role: UserRole }): RoleViewDraft {
  if (user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER") return view;
  return { ...view, tiles: [...view.tiles, CONTROL_LIBRARY_TILE] };
}

function withStatementOfApplicabilityTile(view: RoleViewDraft): RoleViewDraft {
  return { ...view, tiles: [...view.tiles, STATEMENT_OF_APPLICABILITY_TILE] };
}

function withOrganizationRisksTile(user: { role: UserRole }, view: RoleViewDraft): RoleViewDraft {
  if (!canReadOrganizationRisks(user)) return view;
  return { ...view, tiles: [...view.tiles, ORGANIZATION_RISKS_TILE] };
}

function withInternalAuditsReadTile(user: { role: UserRole }, view: RoleViewDraft): RoleViewDraft {
  if (user.role === "INTERNAL_AUDITOR" || !canReadInternalAudits(user)) return view;
  return { ...view, tiles: [...view.tiles, INTERNAL_AUDITS_READ_TILE] };
}

async function roleOwnView(user: { id: string; name: string; role: UserRole }, reviewStepRows: TaskRow[]): Promise<RoleViewDraft> {
  switch (user.role) {
    case "SYSTEM_OWNER":
      // Its tasks and stats are the owner tasks, added by `roleView` for every role.
      return {
        lede: "Track the Systems you own through onboarding, and reply to anything a Reviewer or Risk Owner has raised.",
        stats: [],
        tiles: [
          { title: "Create a System", description: "Start onboarding a new system or cloud solution.", href: "/systems/new" },
          { title: "Browse your Systems", description: "Every System you own, regardless of status.", href: "/systems?owner=me" },
        ],
      };

    case "ADMIN": {
      const [controls, facets, users] = await Promise.all([prisma.control.count(), prisma.deploymentFacet.count(), loadUsersByRolePicture()]);

      return {
        lede: "Manage the catalogs every System's onboarding is assessed against.",
        stats: [
          { label: "Controls", value: controls },
          { label: "Deployment facets", value: facets },
          { label: "Users", value: users.total },
        ],
        picture: users.picture,
        tiles: [
          { title: "Controls", description: "Browse the Control Library and create Controls.", href: "/controls" },
          { title: "Deployment Facets", description: "Manage deployment classifications.", href: "/admin/deployment-facets" },
          { title: "Review Groups", description: "Manage who reviews each Framework.", href: "/admin/review-groups" },
          { title: "Users", description: "Create Users, rename them and assign roles.", href: "/admin/users" },
          ORGANIZATION_CONTROLS_TILE,
          { title: "Settings", description: "Change how the Systems list flags what needs attention.", href: "/admin/settings" },
        ],
      };
    }

    case "COMPLIANCE_MANAGER": {
      const [controls, frameworks, picture] = await Promise.all([prisma.control.count(), prisma.framework.count(), loadFrameworkRingsPicture(user)]);

      return {
        lede: "Curate the requirement database: the Control Library and the Frameworks it maps to.",
        stats: [
          { label: "Controls", value: controls },
          { label: "Frameworks", value: frameworks },
        ],
        picture,
        tiles: [
          { title: "Control Library", description: "Author Controls and scope what each applies to.", href: "/controls" },
          { title: "Frameworks", description: "Manage the Framework catalog.", href: "/frameworks" },
          ORGANIZATION_CONTROLS_TILE,
          { title: "Browse Systems", description: "Every System across every status, read-only.", href: "/systems" },
        ],
      };
    }

    case "INTERNAL_AUDITOR": {
      const [systems, frameworks, draftAudits, launchedAudits, awaitingEvaluation, audits] = await Promise.all([
        prisma.system.count(),
        prisma.framework.count({ where: visibleFrameworksWhere(user) }),
        prisma.internalAudit.count({ where: { status: "DRAFT" } }),
        prisma.internalAudit.count({ where: { status: "LAUNCHED" } }),
        countAwaitingEvaluation(),
        loadAuditOverview(user.id),
      ]);

      return {
        lede: "Read everything and change nothing outside your own audits: every System, Control, Framework and Risk, with the Organization's implementation of each Control.",
        stats: [
          { label: "Systems", value: systems },
          { label: "Frameworks", value: frameworks },
          { label: "Draft Internal Audits", value: draftAudits },
          // Answered Check-ups to evaluate (#156): a count, not a task row per Check-up; each audit's page
          // links the next one. Product-owner decision 20a of 2026-10-13 (comment on #156).
          { label: "Check-ups awaiting evaluation", value: awaitingEvaluation },
        ],
        // One row per audit the auditor created (not per Check-up, decision 20a on #156).
        tasks: audits.rows,
        picture: audits.picture,
        tiles: [
          {
            title: "Internal Audits",
            description: "Plan an audit as a draft, write its questions and launch it to send the Check-ups.",
            href: "/internal-audits",
            foot: `${draftAudits === 1 ? "1 draft" : `${draftAudits} drafts`}, ${launchedAudits} launched`,
          },
          { title: "Browse Systems", description: "Every System across every status, read-only.", href: "/systems" },
          ORGANIZATION_CONTROLS_TILE,
        ],
      };
    }

    case "REVIEWER": {
      const allSystemIds = (await prisma.system.findMany({ select: { id: true } })).map((s) => s.id);
      const openQueries = await getActionableQueries(user, allSystemIds);

      const tasks: TaskRow[] = [
        ...reviewStepRows,
        ...openQueries.map((query): TaskRow => ({
          id: query.id,
          kind: "Query",
          title: query.controlTitle,
          subtitle: query.systemName,
          tone: "accent",
          status: "Your turn",
          updatedAt: query.updatedAt,
          href: queryHref(query.systemId, query.controlCode, query.id),
        })),
      ];

      // How long each review has waited: from the System's latest Review Round, else its last update.
      const systemIdOf = (row: TaskRow) => row.href.split("/").pop() ?? row.id;
      const rounds = await prisma.reviewRound.findMany({
        where: { systemId: { in: reviewStepRows.map(systemIdOf) } },
        orderBy: { submittedAt: "desc" },
        select: { systemId: true, submittedAt: true },
      });
      const submittedAt = new Map<string, Date>();
      for (const round of rounds) if (!submittedAt.has(round.systemId)) submittedAt.set(round.systemId, round.submittedAt);
      const now = new Date();
      const waits = reviewStepRows.map((row) => ({
        id: row.id,
        name: row.subtitle && row.subtitle !== BASE_REVIEW_STEP_NAME ? `${row.title} · ${row.subtitle}` : row.title,
        href: row.href,
        days: daysSince(submittedAt.get(systemIdOf(row)) ?? row.updatedAt ?? now, now),
      }));
      const oldest = Math.max(0, ...waits.map((wait) => wait.days));

      return {
        lede: "Systems waiting on your Approval decision, and questions where the System Owner has replied.",
        stats: [
          { label: "Awaiting review", value: reviewStepRows.length, taskIds: reviewStepRows.map((row) => row.id) },
          { label: "Open questions", value: openQueries.length, taskIds: openQueries.map((query) => query.id) },
          { label: "Oldest waiting", value: waits.length === 0 ? "none" : `${oldest} d`, ...(oldest > REVIEW_TARGET_DAYS && { tone: "danger" as const }) },
        ],
        picture: reviewWaitPicture(waits),
        reviewStarts: reviewStepRows.map((row) => submittedAt.get(systemIdOf(row)) ?? row.updatedAt ?? now),
        tasks,
        tiles: [{ title: "Browse Systems", description: "Every System across every status.", href: "/systems" }],
      };
    }

    case "RISK_OWNER": {
      const allSystemIds = (await prisma.system.findMany({ select: { id: true } })).map((s) => s.id);
      const [openRisks, openQueries] = await Promise.all([
        getAllOpenRisks(),
        getActionableQueries(user, allSystemIds),
      ]);

      return {
        lede: "Open Risks across every System that still need a status update, and questions where it's your turn to look.",
        stats: [
          { label: "Open risks", value: openRisks.length, taskIds: openRisks.map((risk) => risk.id) },
          { label: "Critical", value: openRisks.filter((risk) => risk.severity === "CRITICAL").length, ...(openRisks.some((risk) => risk.severity === "CRITICAL") && { tone: "danger" as const }) },
          { label: "Open questions", value: openQueries.length, taskIds: openQueries.map((query) => query.id) },
        ],
        picture: riskHeatPicture(openRisks),
        tasks: riskAndQueryTasks(openRisks, openQueries),
        ownRiskIds: new Set(openRisks.filter((risk) => risk.ownerId === user.id).map((risk) => risk.id)),
        tiles: [{ title: "Browse Systems", description: "Every System across every status.", href: "/systems" }],
      };
    }

    case "RISK_FACILITATOR": {
      // Reads every System and Risk; its tasks are the Risks it owns, added by `roleView` for every role (#362).
      const [openRisks, withoutOwner] = await Promise.all([
        getAllOpenRisks({ systemOnly: true }),
        prisma.risk.count({ where: { ...SYSTEM_RISK_WHERE, status: { in: [...OWNER_REQUIRED_RISK_STATUSES] }, ownerId: null } }),
      ]);

      return {
        lede: "Run the Risk Analysis meeting: record it on a System's Risks tab, raise Risks and give each open Risk an owner.",
        stats: [{ label: "Risks without an owner", value: withoutOwner, ...(withoutOwner > 0 && { tone: "warn" as const }) }],
        picture: riskHeatPicture(openRisks),
        tiles: [
          { title: "Risk register", description: "Every Risk on every System, with its owner.", href: "/risks" },
          { title: "Browse Systems", description: "Every System across every status.", href: "/systems" },
        ],
      };
    }

    case "BUSINESS_RISK_OWNER": {
      const scope = await getAssignedScope(user.id);
      const [openRisks, openQueries, scopeUnits, scopeFrameworks] = await Promise.all([
        prisma.risk.findMany({
          // Never an Organization Risk (#157): the scoped views are per System.
          where: { status: "OPEN", ...SYSTEM_RISK_WHERE, system: scopedSystemsWhere(scope) },
          include: { ...RISK_INCLUDE, system: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        }),
        getActionableQueries(
          user,
          (
            await prisma.system.findMany({ where: scopedSystemsWhere(scope), select: { id: true } })
          ).map((s) => s.id),
        ),
        prisma.businessUnit.findMany({ where: { id: { in: scope.businessUnitIds } }, orderBy: { name: "asc" }, select: { name: true } }),
        prisma.framework.findMany({ where: { id: { in: scope.frameworkIds } }, orderBy: { name: "asc" }, select: { name: true, version: true } }),
      ]);
      const scopeNames = [...scopeUnits.map((unit) => unit.name), ...scopeFrameworks.map(frameworkLabel)];

      return {
        lede: "Open Risks across the Systems in your assigned Business Unit(s)/Framework(s).",
        ...(scopeNames.length > 0 && { scope: scopeNames.join(" · ") }),
        stats: [{ label: "Open risks in scope", value: openRisks.length, taskIds: openRisks.map((risk) => risk.id) }],
        picture: await loadPortfolioPicture(scope, openRisks),
        tasks: riskAndQueryTasks(openRisks, openQueries, await appetiteBreaches(openRisks.map((risk) => risk.id))),
        tiles: [
          { title: "Your scoped dashboard", description: "Risks and compliance across your assigned scope.", href: "/business-risk-owner" },
        ],
      };
    }

    case "VIEWER":
    default: {
      const [onboardedCount, picture] = await Promise.all([prisma.system.count({ where: { status: "ONBOARDED" } }), loadOnboardedByBusinessUnitPicture()]);

      return {
        lede: "Browse every System that has completed onboarding.",
        stats: [{ label: "Onboarded systems", value: onboardedCount }],
        picture,
        tiles: [
          { title: "Browse Onboarded Systems", description: "See every System that has completed onboarding.", href: "/systems?status=ONBOARDED" },
        ],
      };
    }
  }
}

type OpenRisk = Awaited<ReturnType<typeof getAllOpenRisks>>[number];

/** An Open Risk's appetite breach (#635), by Risk id: only the Risks in `riskIds` that are above the Risk appetite. */
async function appetiteBreaches(riskIds: string[]): Promise<Map<string, AppetiteBreach>> {
  const [threshold, risks] = await Promise.all([
    readRiskAppetiteThreshold(),
    prisma.risk.findMany({ where: { id: { in: riskIds } }, select: { id: true, status: true, ratings: CURRENT_RATING_SELECT } }),
  ]);
  return new Map(risks.flatMap((risk) => {
    const breach = breachOf(risk, threshold);
    return breach ? [[risk.id, breach] as const] : [];
  }));
}

function riskAndQueryTasks(
  openRisks: OpenRisk[],
  openQueries: Awaited<ReturnType<typeof getActionableQueries>>,
  breaches: Map<string, AppetiteBreach> = new Map(),
): TaskRow[] {
  return [
    ...openRisks.map((risk): TaskRow => {
      const breach = breaches.get(risk.id);
      return {
        id: risk.id,
        kind: "Risk",
        title: risk.title,
        subtitle: `${risk.system?.name ?? ORGANIZATION_RISK_LABEL}${breach ? ` · ${breachText(breach)}` : ""}`,
        tone: breach ? "danger" : riskSeverityTone(risk.severity),
        status: breach ? "Above appetite" : titleCase(risk.severity),
        updatedAt: risk.updatedAt,
        href: riskHref(risk),
      };
    }),
    ...openQueries.map((query): TaskRow => ({
      id: query.id,
      kind: "Query",
      title: query.controlTitle,
      subtitle: query.systemName,
      tone: "accent",
      status: "Your turn",
      updatedAt: query.updatedAt,
      href: queryHref(query.systemId, query.controlCode, query.id),
    })),
  ];
}
