import { readFrameworkWaiverCounts } from "@/lib/waiver-approval-report";
import { ACTIVE_USER, userLabel } from "@/lib/active-user";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { roleLabel } from "@/app/home/role-label";
import { countVisibleSystemsByFramework } from "@/app/frameworks/frameworks-data";
import { deriveCoverageState } from "@/lib/coverage-state";
import { frameworkLabel } from "@/lib/framework-label";
import { canCurateFramework, canMarkFirstRound, canSignOffMappings, mappableControlsWhere, canSeeDraftFrameworks, visibleOrOwnedFrameworksWhere } from "@/lib/frameworks";
import { effectiveRelationship } from "@/lib/mapping-relationship";
import { isReviewed, signOffStatus, toReviewable } from "@/lib/mapping-review";
import { canBeControlOwner } from "@/lib/system-permissions";
import type { CoverageRow, CoverageView, MappingSignOff } from "./coverage-types";
import { READ_SNAPSHOT } from "@/lib/read-transaction";

/**
 * Everything the Framework coverage page shows for the acting user (design proposal A "Gap ledger", issue #269),
 * or null when the Framework does not exist or the user may not see it (a Draft is "not found" for anyone who
 * can't see Drafts and does not own it, `visibleOrOwnedFrameworksWhere`). The Framework, its Requirements with their Control Mappings, the
 * Frameworks for the switcher, the Control Library and the Systems count are read in one RepeatableRead
 * transaction, every query on `tx`, so the figures agree even while the data changes.
 *
 * The Control Library is only sent to those who curate this Framework (`canCurateFramework`: a Compliance Manager,
 * an Admin, or the owner of a non-base Framework, #320), who map Controls: nobody else needs it. For an owner it leaves
 * out the Supplementary Controls of other Draft Frameworks, which stay out of their hands.
 */
export async function loadCoverageView(
  user: { id: string; role: UserRole },
  frameworkId: string,
  requestedSection: string | null = null,
): Promise<CoverageView | null> {
  const canAssignOwner = canSeeDraftFrameworks(user);
  return prisma.$transaction(
    async (tx) => {
      const framework = await tx.framework.findFirst({
        where: { id: frameworkId, ...visibleOrOwnedFrameworksWhere(user) },
        select: {
          id: true,
          name: true,
          version: true,
          status: true,
          isBase: true,
          strictComplianceRequired: true,
          reviewGroup: { select: { name: true } },
          ownerId: true,
          owner: { select: { id: true, name: true, deactivatedAt: true } },
          mappingsSignedOffAt: true,
          mappingsSignedOffDigest: true,
          mappingsSignedOffBy: { select: { name: true } },
        },
      });
      if (!framework) return null;
      const canCurate = canCurateFramework(user, framework);

      const rows = await tx.requirement.findMany({
        where: { frameworkId },
        orderBy: [{ section: "asc" }, { code: "asc" }],
        select: {
          id: true,
          code: true,
          section: true,
          title: true,
          text: true,
          gapAcceptedAt: true,
          gapJustification: true,
          gapAcceptedBy: { select: { name: true } },
          mappings: {
            orderBy: { control: { code: "asc" } },
            select: {
              id: true,
              coverage: true,
              rationale: true,
              relationshipOverride: true,
              reviewedDigest: true,
              control: { select: { id: true, code: true, title: true, originFrameworkId: true } },
            },
          },
        },
      });
      const requirements = rows.map(
        (row): CoverageRow => ({
          id: row.id,
          code: row.code,
          section: row.section,
          title: row.title,
          text: row.text,
          state: deriveCoverageState(row),
          justification: row.gapJustification,
          acceptedBy: row.gapAcceptedBy?.name ?? null,
          acceptedAt: row.gapAcceptedAt?.toISOString() ?? null,
          mappings: row.mappings.map((mapping) => ({
            relationshipOverride: mapping.relationshipOverride,
            relationship: effectiveRelationship(mapping),
            reviewed: isReviewed(toReviewable({ ...mapping, requirement: { code: row.code } })),
            id: mapping.id,
            controlId: mapping.control.id,
            code: mapping.control.code,
            title: mapping.control.title,
            coverage: mapping.coverage,
            rationale: mapping.rationale,
            supplementary: mapping.control.originFrameworkId !== null,
          })),
        }),
      );

      const reviewable = rows.flatMap((row) => row.mappings.map((mapping) => toReviewable({ ...mapping, requirement: { code: row.code } })));
      const mappingSignOff: MappingSignOff = {
        status: signOffStatus(framework, reviewable),
        at: framework.mappingsSignedOffAt?.toISOString() ?? null,
        by: framework.mappingsSignedOffBy?.name ?? null,
        reviewed: reviewable.filter(isReviewed).length,
        total: reviewable.length,
        canSignOff: framework.status === "PUBLISHED" && canSignOffMappings(user, framework),
      };

      const switcher = await tx.framework.findMany({
        where: visibleOrOwnedFrameworksWhere(user),
        select: { id: true, name: true, version: true, status: true },
      });
      const controlRows = canCurate
        ? await tx.control.findMany({
            where: mappableControlsWhere(user, frameworkId),
            orderBy: { code: "asc" },
            select: { id: true, code: true, title: true, originFrameworkId: true } })
        : [];
      const controls = controlRows.map((c) => ({ id: c.id, code: c.code, title: c.title, supplementary: c.originFrameworkId !== null }));
      // First round (#319): the distinct mapped Controls, each marked or not. A marking counts only while the Control is mapped.
      const marked = new Set((await tx.frameworkFirstRoundControl.findMany({ where: { frameworkId }, select: { controlId: true } })).map((m) => m.controlId));
      const mappedControls = new Map<string, { controlId: string; code: string; title: string; marked: boolean }>();
      for (const row of rows) {
        for (const mapping of row.mappings) {
          mappedControls.set(mapping.control.id, { controlId: mapping.control.id, code: mapping.control.code, title: mapping.control.title, marked: marked.has(mapping.control.id) });
        }
      }
      const firstRound = [...mappedControls.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
      const owners = canAssignOwner
        ? (await tx.user.findMany({ where: ACTIVE_USER, orderBy: { name: "asc" }, select: { id: true, name: true, role: true } }))
            .filter((candidate) => canBeControlOwner(candidate))
            .map(({ id, name }) => ({ id, name }))
        : [];
      const systems = framework.status === "DRAFT" ? null : (await countVisibleSystemsByFramework(user, tx)).countFor(framework);

      const waiverCounts =
        framework.status === "DRAFT" ? null : await readFrameworkWaiverCounts(tx, user, { id: framework.id, isBase: framework.isBase }, [...mappedControls.keys()], new Date());

      return {
        userId: user.id,
        role: user.role,
        roleLabel: roleLabel(user.role),
        canCurate,
        framework: {
          id: framework.id,
          name: framework.name,
          version: framework.version,
          status: framework.status,
          isBase: framework.isBase,
          strict: framework.strictComplianceRequired,
          reviewGroup: framework.reviewGroup?.name ?? null,
          owner: framework.owner && { id: framework.owner.id, name: userLabel(framework.owner) },
          systems,
          waiverCounts,
        },
        canAssignOwner,
        owners,
        mappingSignOff,
        canMarkFirstRound: canMarkFirstRound(user, framework),
        firstRound,
        frameworks: switcher
          .map((row) => ({ id: row.id, label: frameworkLabel(row), status: row.status }))
          .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
        requirements,
        controls,
        initialSection: requestedSection,
      };
    },
    READ_SNAPSHOT,
  );
}
