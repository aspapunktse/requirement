import type { ControlAssessmentStatus, Prisma, UserRole } from "@prisma/client";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScopeOrNull } from "@/lib/effective-framework-scope";
import { prisma } from "@/lib/prisma";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { LINKED_VENDOR_SELECT, toSystemDetails } from "@/lib/system-details";
import { effectiveVendorName } from "@/lib/vendor-rules";
import { getApplicableControls, getUnaddressedMandatoryControls } from "@/lib/control-assessments";
import { inheritanceSourcesFor, resolveEffectiveStatus } from "@/lib/effective-status";
import { loadOrganizationStatuses, loadProviderSources, toOwnAssessment } from "@/lib/effective-status-data";
import { getSystemFrameworkRequirements, type SystemFrameworkRequirements } from "@/lib/requirement-status";
import { getSystemFrameworkScopes } from "@/lib/framework-scope";
import { getActionableQueriesForSystem } from "@/lib/assessment-queries";
import { memberGroupIds, userCanDecideStep } from "@/lib/approvals";
import { loadAttribution } from "@/lib/change-event-attribution";
import { readCurrentSteps } from "@/lib/review-steps";
import { SYSTEM_ACTOR } from "@/lib/change-events";
import { CHANGE_EVENT_ACTION_LABEL, CHANGE_EVENT_ACTION_TONE } from "@/lib/change-event-labels";
import { canChangeBusinessSystemOwner, canChangeOwner, canSubmit } from "@/lib/system-permissions";
import { canMarkOnboarded } from "@/lib/onboarding";
import { informationTypeFloor, isBelowInformationTypes } from "@/lib/information-type-floor";
import { frameworkLabel } from "@/lib/framework-label";
import { listComparisonsOfCandidate } from "@/lib/comparison";
import { suggestionsFor } from "@/lib/framework-suggestions";
import { SUGGESTING_TYPE_SELECT } from "@/lib/framework-suggestions-data";
import { EVALUATION_STAGE_LABEL, TRACK_LABEL } from "@/lib/evaluation-stages";
import { buildAttention, controlIsDone, formatDay, lifecycleNote, nextStepFor, riskGridOf, sourceKeyOf } from "./system-page-logic";
import {
  CONTROL_STATUS_ORDER,
  SOURCE_KEYS,
  type ActivityItem,
  type DecisionStep,
  type FrameworkSummary,
  type SourceKey,
  type SystemPageView,
  type TimelineItem,
} from "./system-page-types";

/**
 * Everything the System page shows for the acting user (design proposal A "Cockpit", issue #243).
 * Visibility is the existing rule (`visibleSystemsWhere`, the same as `getVisibleSystem`); nothing here
 * widens it. All of it is read in one RepeatableRead transaction, every query on `tx`, so the headline
 * figures, the tiles and the next step agree even while the System changes.
 */

const SYSTEM_INCLUDE = {
  deploymentFacets: true,
  // Declared Framework Scope rows and the Frameworks of the Boundaries the System is in, ids only: applicability needs the
  // effective scope (ADR 0007, #419). `readSystem` maps them into `frameworkScopes`.
  ...EFFECTIVE_SCOPE_SELECT,
  owner: true,
  // The shared Vendor the System links to (#561), read live: its name replaces the legacy `vendor` string wherever it is shown.
  vendorRecord: LINKED_VENDOR_SELECT,
  // The Business System Owner (#321), shown beside the owner.
  businessSystemOwner: { select: { id: true, name: true } },
  sensitivity: { select: { label: true } },
  businessUnits: { select: { id: true, name: true }, orderBy: { name: "asc" } },
  // The declared Information Types with their current levels: the floor of the Sensitivity Level (ADR 0012).
  // They also carry the Frameworks they suggest (ADR 0013), and the owner's decisions to leave one out.
  informationTypes: { select: { ...SUGGESTING_TYPE_SELECT, sensitivityLevel: true }, orderBy: { name: "asc" } },
  frameworkSuggestionDeclines: { select: { informationTypeId: true, frameworkId: true } },
} satisfies Prisma.SystemInclude;

/** The newest Change Events shown in the Recent activity tile. */
export const ACTIVITY_TILE_SIZE = 4;

type User = { id: string; role: UserRole; name: string };

export type SystemPageData = {
  view: SystemPageView;
  /** The System as read in the snapshot, for the permission checks and the tab sections the page builds. */
  system: NonNullable<Awaited<ReturnType<typeof readSystem>>>;
  /** The per-Framework Requirements, for the Requirements tab's existing view. */
  frameworkRequirements: SystemFrameworkRequirements[];
};

function readSystem(tx: Prisma.TransactionClient, user: User, id: string, where: Prisma.SystemWhereInput) {
  return tx.system.findFirst({ where: { id, ...where }, include: SYSTEM_INCLUDE }).then(withEffectiveScopeOrNull);
}

/** The page's data, or null when the System doesn't exist or the user can't see it. */
export async function loadSystemPage(user: User, id: string, now = new Date()): Promise<SystemPageData | null> {
  return prisma.$transaction(
    async (tx) => {
      const system = await readSystem(tx, user, id, await visibleSystemsWhere(user, tx));
      if (!system) return null;

      // Sequential throughout: a transaction has one connection.
      const frameworkRequirements = await getSystemFrameworkRequirements(system, tx);
      const declaredScopes = await getSystemFrameworkScopes(system.id, tx);

      // The Controls that apply, each with the status it is judged by (own, or inherited).
      const applicable = await getApplicableControls(system, {}, tx);
      const assessments = await tx.controlAssessment.findMany({
        where: { systemId: system.id },
        select: { controlId: true, status: true, assessedById: true },
      });
      const assessmentByControl = new Map(assessments.map((assessment) => [assessment.controlId, assessment]));
      const organizationStatuses = await loadOrganizationStatuses(
        applicable.filter((control) => control.applicability === "BOTH").map((control) => control.id),
        tx,
      );
      const providerSources = (await loadProviderSources([system.id], applicable.map((control) => control.id), tx)).get(system.id);
      const controls = applicable.map((control) => {
        const own = assessmentByControl.get(control.id);
        const effective = resolveEffectiveStatus(
          own ? toOwnAssessment(own) : null,
          inheritanceSourcesFor(control, organizationStatuses.get(control.id), providerSources?.get(control.id)),
        );
        return { control, status: effective.status, source: sourceKeyOf(effective.source), providerId: effective.source.kind === "PROVIDER" ? effective.source.provider.id : null };
      });

      // Only a Draft can be submitted; the count is the route's own gate.
      const unaddressedMandatory = system.status === "DRAFT" ? (await getUnaddressedMandatoryControls(system, tx)).length : 0;
      const queries = await getActionableQueriesForSystem(user, system.id, tx);
      const risks = await tx.risk.findMany({
        where: { systemId: system.id },
        select: { id: true, title: true, severity: true, likelihood: true, status: true },
      });
      const providerCount = await tx.providerDependency.count({ where: { dependentId: system.id } });

      // The lifecycle: the latest Review Round, who submitted it, and the Review Steps the user may decide.
      const roundCount = await tx.reviewRound.count({ where: { systemId: system.id } });
      const latestRound = await tx.reviewRound.findFirst({ where: { systemId: system.id }, orderBy: [{ submittedAt: "desc" }, { id: "desc" }], select: { submittedAt: true } });
      const submitted = await tx.changeEvent.findFirst({
        where: { systemId: system.id, action: "SYSTEM_SUBMITTED" },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { actorId: true },
      });
      const approved =
        system.status === "APPROVED"
          ? await tx.changeEvent.findFirst({
              where: { systemId: system.id, action: "APPROVAL_DECIDED" },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              select: { createdAt: true },
            })
          : null;
      const current = system.status === "IN_REVIEW" ? await readCurrentSteps(tx, system.id) : null;
      const memberOf = current ? await memberGroupIds(user.id, tx) : [];
      const decidableSteps: DecisionStep[] = (current?.steps ?? [])
        .filter((step) => step.status === "OPEN" && userCanDecideStep(user, system.ownerId, memberOf, step.reviewGroupId))
        .map((step) => ({ reviewGroupId: step.reviewGroupId, name: step.name }));

      // Recent activity (the tile shows the newest few) and the Approval and activity tab's timeline show
      // all of this System's own Change Events, newest first.
      const events = await tx.changeEvent.findMany({
        where: { systemId: system.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      // Who each event is attributed to is one shared rule (`loadAttribution`), the same as Home's Recent activity.
      const { who, nameOf } = await loadAttribution(
        user,
        events.map((event) => ({ ...event, systemOwnerId: system.ownerId })),
        tx,
        submitted ? [submitted.actorId] : [],
      );
      const personFor = (event: (typeof events)[number]): string => who({ ...event, systemOwnerId: system.ownerId });
      const timeline = events.map(
        (event): ActivityItem => ({
          id: event.id,
          who: personFor(event),
          what: CHANGE_EVENT_ACTION_LABEL[event.action],
          detail: event.detail,
          tone: CHANGE_EVENT_ACTION_TONE[event.action],
          at: event.createdAt.toISOString(),
        }),
      );
      const activity = timeline.slice(0, ACTIVITY_TILE_SIZE);
      // A System created before `SYSTEM_CREATED` existed has no such event (no backfill): its timeline ends in a
      // "Created" entry from `createdAt`, without an actor.
      const createdEntry: TimelineItem[] = events.some((event) => event.action === "SYSTEM_CREATED")
        ? []
        : [{ id: "created", who: null, what: CHANGE_EVENT_ACTION_LABEL.SYSTEM_CREATED, detail: "", tone: CHANGE_EVENT_ACTION_TONE.SYSTEM_CREATED, at: system.createdAt.toISOString() }];

      // The Frameworks the declared Information Types suggest; the ones still to decide flag the System for its owner (ADR 0013).
      const suggestions = suggestionsFor(system.informationTypes, system.frameworkScopes.map((scope) => scope.id), system.frameworkSuggestionDeclines);
      const reviewable = suggestions.filter((suggestion) => suggestion.state !== "in-scope").sort((a, b) => Number(b.state === "open") - Number(a.state === "open"));

      const frameworks = frameworkRequirements.map(
        (entry): FrameworkSummary => ({
          id: entry.framework.id,
          label: frameworkLabel(entry.framework),
          isBase: entry.framework.isBase,
          met: entry.counts.MET,
          partial: entry.counts.PARTIALLY_MET,
          notMet: entry.counts.NOT_MET,
          notApplicable: entry.counts.NOT_APPLICABLE,
          applicable: entry.counts.applicable,
        }),
      );
      // The base Framework first, as the Systems list and Home measure against it.
      frameworks.sort((a, b) => Number(b.isBase) - Number(a.isBase) || a.label.localeCompare(b.label));
      const base = frameworks.find((framework) => framework.isBase) ?? null;

      const byStatus = Object.fromEntries(CONTROL_STATUS_ORDER.map((status) => [status, 0])) as Record<ControlAssessmentStatus, number>;
      const bySource = Object.fromEntries(SOURCE_KEYS.map((key) => [key, 0])) as Record<SourceKey, number>;
      const byProvider: Record<string, number> = {};
      for (const { status, source, providerId } of controls) {
        byStatus[status] += 1;
        bySource[source] += 1;
        if (providerId !== null) byProvider[providerId] = (byProvider[providerId] ?? 0) + 1;
      }
      const done = controls.filter(({ status }) => controlIsDone(status)).length;
      const openRisks = risks.filter((risk) => risk.status === "OPEN").length;

      const view: SystemPageView = {
        userId: user.id,
        userName: user.name,
        role: user.role,
        now: now.toISOString(),
        comparisons: await listComparisonsOfCandidate(tx, user, system.id),
        system: {
          id: system.id,
          name: system.name,
          vendor: effectiveVendorName(system),
          description: system.description,
          about: toSystemDetails(system),
          needsVendorDetails: system.deploymentFacets.some((facet) => facet.requiresVendorDetails),
          status: system.status,
          isProvider: system.isProvider,
          ownerId: system.ownerId,
          ownerName: system.owner.name,
          businessSystemOwnerId: system.businessSystemOwner?.id ?? null,
          businessSystemOwnerName: system.businessSystemOwner?.name ?? null,
          facets: [...system.deploymentFacets].sort((a, b) => a.name.localeCompare(b.name)).map((facet) => ({ id: facet.id, name: facet.name })),
          sensitivityLevel: system.sensitivityLevel,
          sensitivityLabel: system.sensitivity?.label ?? null,
          informationTypes: system.informationTypes.map(({ id, name, sensitivityLevel }) => ({ id, name, sensitivityLevel })),
          informationTypeFloor: informationTypeFloor(system.informationTypes),
          belowInformationTypes: isBelowInformationTypes(system.sensitivityLevel, system.informationTypes),
          suggestedFrameworks: reviewable.map((suggestion) => ({
            frameworkId: suggestion.framework.id,
            label: frameworkLabel(suggestion.framework),
            name: suggestion.framework.name,
            types: suggestion.types.map((type) => type.name),
            state: suggestion.state === "open" ? ("open" as const) : ("left-out" as const),
          })),
          hasSuggestedFrameworksToReview: reviewable.some((suggestion) => suggestion.state === "open"),
          integrity: system.integrityImpactLevel,
          availability: system.availabilityImpactLevel,
          createdAt: system.createdAt.toISOString(),
          onboardedAt: system.onboardedAt?.toISOString() ?? null,
          evaluation: system.evaluationStage ? { stage: system.evaluationStage, track: system.evaluationTrack, closed: system.evaluationClosedAt !== null && system.status !== "NOT_SELECTED" } : null,
        },
        note: system.status === "NOT_SELECTED"
          ? `Not selected: closed after a Comparison${system.evaluationStage ? `, at ${EVALUATION_STAGE_LABEL[system.evaluationStage]}` : ""} · read-only for everyone · an Admin can reopen it`
          : system.evaluationClosedAt
          ? `Closed: rejected at ${EVALUATION_STAGE_LABEL[system.evaluationStage ?? "OG3"]} on ${formatDay(system.evaluationClosedAt.toISOString())} · read-only for everyone`
          : system.evaluationStage
          ? `Evaluated in stages · ${EVALUATION_STAGE_LABEL[system.evaluationStage]}${system.evaluationTrack ? ` · ${TRACK_LABEL[system.evaluationTrack]} track` : ""} · see the Evaluation tab`
          : lifecycleNote({
          status: system.status,
          ownerName: system.owner.name,
          submittedAt: latestRound?.submittedAt.toISOString() ?? null,
          submittedBy: submitted ? (nameOf.get(submitted.actorId) ?? (submitted.actorId === SYSTEM_ACTOR ? null : "someone")) : null,
          approvedAt: approved?.createdAt.toISOString() ?? null,
          onboardedAt: system.onboardedAt?.toISOString() ?? null,
          hasEarlierRound: roundCount > 0,
          stepsApproved: current?.steps.filter((step) => step.status === "APPROVED").length ?? 0,
          stepsTotal: current?.steps.length ?? 0,
        }),
        nextStep: nextStepFor({
          status: system.status,
          canSubmit: canSubmit(user, system),
          canMarkOnboarded: canMarkOnboarded(user, system),
          decidableSteps,
          unaddressedMandatory,
          missingSensitivityLevel: system.sensitivityLevel === null,
          belowInformationTypes: isBelowInformationTypes(system.sensitivityLevel, system.informationTypes),
          staged: system.evaluationStage !== null,
        }),
        // A closed System (#330) is changed by no one.
        canReopenNotSelected: system.status === "NOT_SELECTED" && user.role === "ADMIN",
        canChangeOwner: system.evaluationClosedAt === null && canChangeOwner(user, system),
        canChangeBusinessSystemOwner: system.evaluationClosedAt === null && canChangeBusinessSystemOwner(user, system),
        headline: {
          baseFramework: base?.label ?? null,
          met: base?.met ?? 0,
          applicable: base?.applicable ?? 0,
          controlsDone: done,
          controlsTotal: controls.length,
          openRisks,
        },
        frameworks,
        controls: { total: controls.length, done, byStatus, bySource, byProvider },
        attention: buildAttention({
          queries,
          controls: controls.map(({ control, status, source }) => ({ id: control.id, code: control.code, title: control.title, mandatory: control.mandatory, status, source })),
          risks,
        }),
        risks: {
          grid: riskGridOf(risks),
          open: openRisks,
          mitigated: risks.filter((risk) => risk.status === "MITIGATED").length,
          accepted: risks.filter((risk) => risk.status === "ACCEPTED").length,
        },
        classification: {
          facets: system.deploymentFacets.map((facet) => facet.name).sort((a, b) => a.localeCompare(b)),
          businessUnits: system.businessUnits.map((unit) => unit.name),
          frameworkScope: declaredScopes.map((framework) => frameworkLabel(framework)),
        },
        activity,
        timeline: [...timeline, ...createdEntry],
        counts: { controls: controls.length, requirements: frameworks.length, openRisks, providers: providerCount },
        controlList: controls.map(({ control }) => ({ id: control.id, code: control.code, title: control.title })),
      };
      return { view, system, frameworkRequirements };
    },
    { isolationLevel: "RepeatableRead", timeout: 30_000 },
  );
}
