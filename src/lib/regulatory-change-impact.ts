import type { Prisma, UserRole } from "@prisma/client";
import { listBoundaries } from "@/lib/compliance-boundary-data";
import { frameworkLabel } from "@/lib/framework-label";
import { systemsInScopeOf } from "@/lib/framework-scope";
import { mappableControlsWhere } from "@/lib/frameworks";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { affectedControlIds, compareFrameworkVersions, type ComparedRequirement, type FrameworkComparison } from "@/lib/regulatory-change-comparison";
import { canReadRegulatoryChange, seesFramework } from "@/lib/regulatory-changes";
import { visibleSystemsWhere } from "@/lib/system-visibility";

/**
 * The comparison and impact preview of a Regulatory Change's answering version (#631). Read-only, in one snapshot. It adds no scope,
 * mapping or visibility rule of its own:
 * - Controls a User may see: `mappableControlsWhere` for either of the two versions; mappings of the others are left out.
 * - Systems: `systemsInScopeOf` (effective scope), limited by `visibleSystemsWhere`. Publishing the linked version recomputes the ones
 *   that have it in scope.
 * - Compliance Boundaries: the active ones holding either version (`listBoundaries`); every signed-in role reads every Boundary.
 * - Review Groups: the ones tied to either version (`Framework.reviewGroupId`, what gives a group its remit).
 * What is left out is said (`…Hidden`), never counted.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;
type Named = { id: string; name: string };
/** `linked`: has the linked version (publishing recomputes it); `currentOnly`: only the change's Framework. */
type Split<T> = { linked: T[]; currentOnly: T[] };
type FrameworkRef = { id: string; isBase: boolean };

export type RegulatoryChangeImpact = {
  controls: { id: string; code: string; title: string }[];
  /** Some affected Controls or mappings are left out, here or in the comparison. */
  controlsHidden: boolean;
  systems: Split<Named>;
  systemsHidden: boolean;
  boundaries: Split<Named>;
  reviewGroups: (Named & { current: boolean; linked: boolean })[];
};

export type RegulatoryChangeImpactView =
  /** No version is linked. */
  | { state: "none" }
  /** The viewer can't see the linked version (or the change's own Draft Framework): nothing more is told. */
  | { state: "hidden" }
  | {
      state: "ready";
      current: { id: string; label: string };
      linked: { id: string; label: string };
      comparison: FrameworkComparison;
      impact: RegulatoryChangeImpact;
    };

async function loadVersion(tx: Db, frameworkId: string): Promise<ComparedRequirement[]> {
  return tx.requirement.findMany({
    where: { frameworkId },
    orderBy: [{ code: "asc" }],
    select: {
      code: true,
      title: true,
      text: true,
      section: true,
      mappings: { select: { coverage: true, relationshipOverride: true, rationale: true, control: { select: { id: true, code: true, title: true } } } },
    },
  });
}

/** The comparison as the User may see it, and the Controls it affects. Pass a RepeatableRead transaction. */
export async function loadVersionComparison(tx: Db, user: Actor, currentId: string, linkedId: string) {
  const before = await loadVersion(tx, currentId);
  const after = await loadVersion(tx, linkedId);
  const full = compareFrameworkVersions(before, after);
  const allIds = [...new Set([...before, ...after].flatMap((r) => r.mappings.map((mapping) => mapping.control.id)))];
  // Two reads, not one `OR`: for a curator the rule is `{}`, which inside an `OR` matches nothing.
  const visible = new Set<string>();
  for (const frameworkId of [currentId, linkedId]) {
    const rows = await tx.control.findMany({ where: { id: { in: allIds }, ...mappableControlsWhere(user, frameworkId) }, select: { id: true } });
    for (const { id } of rows) visible.add(id);
  }
  const seen = <T extends { control: { id: string } }>(rows: T[]) => rows.filter((row) => visible.has(row.control.id));
  const comparison: FrameworkComparison = {
    requirements: full.requirements,
    mappings: { added: seen(full.mappings.added), removed: seen(full.mappings.removed), revised: seen(full.mappings.revised) },
  };
  const affected = [...affectedControlIds(full, before, after)];
  const controlIds = affected.filter((id) => visible.has(id));
  return { comparison, controlIds, controlsHidden: controlIds.length < affected.length };
}

/** What the two versions reach, limited to what the User may see. Pass a RepeatableRead transaction. */
async function loadReach(tx: Db, user: Actor, current: FrameworkRef, linked: FrameworkRef) {
  const idsOf = async (where: Prisma.SystemWhereInput) => (await tx.system.findMany({ where, select: { id: true } })).map((system) => system.id);
  const inLinked = new Set(await idsOf(systemsInScopeOf(linked)));
  const affectedIds = [...new Set([...inLinked, ...(await idsOf(systemsInScopeOf(current)))])];
  const visible = await tx.system.findMany({
    where: { AND: [{ id: { in: affectedIds } }, await visibleSystemsWhere(user, tx)] },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  const boundaries = (await listBoundaries(tx)).map((boundary) => ({
    id: boundary.id,
    name: boundary.name,
    frameworkIds: new Set(boundary.frameworks.map((framework) => framework.id)),
  }));
  const named = ({ id, name }: Named) => ({ id, name });

  const groups = await tx.reviewGroup.findMany({
    where: { frameworks: { some: { id: { in: [current.id, linked.id] } } } },
    select: { id: true, name: true, frameworks: { where: { id: { in: [current.id, linked.id] } }, select: { id: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

  return {
    systems: { linked: visible.filter((s) => inLinked.has(s.id)), currentOnly: visible.filter((s) => !inLinked.has(s.id)) },
    systemsHidden: visible.length < affectedIds.length,
    boundaries: {
      linked: boundaries.filter((b) => b.frameworkIds.has(linked.id)).map(named),
      currentOnly: boundaries.filter((b) => b.frameworkIds.has(current.id) && !b.frameworkIds.has(linked.id)).map(named),
    },
    reviewGroups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      current: group.frameworks.some((f) => f.id === current.id),
      linked: group.frameworks.some((f) => f.id === linked.id),
    })),
  };
}

export type VersionImpact = Omit<Extract<RegulatoryChangeImpactView, { state: "ready" }>, "state">;
type VersionRef = { id: string; name: string; version: string; isBase: boolean };

/**
 * The comparison and reach of one version against another, as the User may see them. The caller has checked the User can see both
 * Frameworks. Pass a RepeatableRead transaction.
 */
export async function loadVersionImpact(tx: Db, user: Actor, current: VersionRef, linked: VersionRef): Promise<VersionImpact> {
  const { comparison, controlIds, controlsHidden } = await loadVersionComparison(tx, user, current.id, linked.id);
  const controls = await tx.control.findMany({ where: { id: { in: controlIds } }, select: { id: true, code: true, title: true }, orderBy: [{ code: "asc" }, { id: "asc" }] });
  return {
    current: { id: current.id, label: frameworkLabel(current) },
    linked: { id: linked.id, label: frameworkLabel(linked) },
    comparison,
    impact: { controls, controlsHidden, ...(await loadReach(tx, user, current, linked)) },
  };
}

/** The preview of one change, or null when it doesn't exist or the User may not read it. Writes nothing. */
export async function loadRegulatoryChangeImpact(user: Actor, changeId: string): Promise<RegulatoryChangeImpactView | null> {
  return prisma.$transaction(async (tx): Promise<RegulatoryChangeImpactView | null> => {
    const frameworkSelect = { select: { id: true, name: true, version: true, isBase: true, ownerId: true } };
    const change = await tx.regulatoryChange.findUnique({
      where: { id: changeId },
      select: { ownerId: true, framework: frameworkSelect, answeringFramework: frameworkSelect },
    });
    if (!change || !canReadRegulatoryChange(user, change)) return null;
    const { framework: current, answeringFramework: linked } = change;
    if (!linked) return { state: "none" };
    if (!(await seesFramework(tx, user, linked.id)) || !(await seesFramework(tx, user, current.id))) return { state: "hidden" };

    return { state: "ready", ...(await loadVersionImpact(tx, user, current, linked)) };
  }, READ_SNAPSHOT);
}
