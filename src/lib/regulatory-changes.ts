import type { Prisma, RegulatoryChangeHistoryKind, UserRole } from "@prisma/client";
import { toCalendarDate } from "@/lib/calendar-date";
import { frameworkLabel } from "@/lib/framework-label";
import { visibleOrOwnedFrameworksWhere } from "@/lib/frameworks";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { STATUS_LABELS, isOverdue, type ChangeCreateInput, type ChangeUpdateInput, type DecisionInput, type RegulatoryChangeStatusValue } from "@/lib/regulatory-change-rules";
import { canBeControlOwner } from "@/lib/system-permissions";

/**
 * The Regulatory Change record (#630, slice 1 of #553; working name): who may read and write it, reading it, creating, editing and
 * deciding. Every write and its history row commit in one transaction, every query on `tx`. It is not a Change Event.
 *
 * - **Write** (create, edit, decide): `canActOnRegulatoryChange`: a Compliance Manager, or the Framework Owner of that Framework when it
 *   is not the base. An Admin role alone writes nothing (unlike Framework curation).
 * - **Read:** those writers, the change's owner and Admins. Anyone else gets "not found", exactly as for an id that doesn't exist.
 * - **Owner** of a change: an active User who could write it. Being the owner gives no right of its own once they are neither.
 * - **Decision:** once, with a reason, never changed. NOT_APPLICABLE closes the change; APPLIES stays open.
 * - **Answering version** (#631): while open and APPLIES, a writer may link one Draft Framework that supersedes the change's Framework,
 *   replace it or unlink it. Publishing it closes the change (`regulatory-change-closure.ts`). A link to a Draft the User can't see
 *   reads as a marker only, and they can't replace or remove it.
 * - A closed change can't be edited.
 */

type Actor = { id: string; role: UserRole };
type Db = Prisma.TransactionClient;
type FrameworkRef = { ownerId: string | null; isBase: boolean };

/** The one rule for who may write a change on a Framework, and so also who may own one. */
export function canActOnRegulatoryChange(user: Actor, framework: FrameworkRef): boolean {
  if (user.role === "COMPLIANCE_MANAGER") return true;
  // A strictly read-only role (Internal Auditor) writes nothing, even as a recorded Framework Owner whose role changed later.
  return !framework.isBase && framework.ownerId === user.id && canBeControlOwner(user);
}

export const canReadRegulatoryChange = (user: Actor, change: { ownerId: string; framework: FrameworkRef }) =>
  user.role === "ADMIN" || change.ownerId === user.id || canActOnRegulatoryChange(user, change.framework);

/** `canReadRegulatoryChange` as a query. */
function readableWhere(user: Actor): Prisma.RegulatoryChangeWhereInput {
  if (user.role === "ADMIN" || user.role === "COMPLIANCE_MANAGER") return {};
  return { OR: [{ ownerId: user.id }, ...(canBeControlOwner(user) ? [{ framework: { isBase: false, ownerId: user.id } }] : [])] };
}

export type RegulatoryChangeView = {
  id: string;
  framework: { id: string; label: string };
  sourceUrl: string;
  title: string;
  summary: string;
  publicationDate: string;
  effectiveDate: string;
  actionDeadline: string;
  owner: { id: string; name: string; deactivated: boolean };
  status: RegulatoryChangeStatusValue;
  decision: { reason: string; decidedByName: string; decidedAt: string } | null;
  closedAt: string | null;
  overdue: boolean;
  updatedAt: string;
  canEdit: boolean;
  canDecide: boolean;
  /** The answering version: null when none is linked, `visible: false` for a Draft the viewer can't see (nothing else is told). */
  linkedVersion: { visible: true; id: string; label: string; published: boolean } | { visible: false } | null;
  canLink: boolean;
  /** The Drafts the viewer may link, when they can link. */
  linkableVersions: { id: string; label: string }[];
  /** Newest first. */
  history: { id: string; kind: RegulatoryChangeHistoryKind; detail: string; actorName: string | null; createdAt: string }[];
};

export type RegulatoryChangeListItem = {
  id: string;
  title: string;
  frameworkId: string;
  frameworkLabel: string;
  ownerId: string;
  ownerName: string;
  status: RegulatoryChangeStatusValue;
  actionDeadline: string;
  closedAt: string | null;
  overdue: boolean;
};

const CHANGE_INCLUDE = {
  framework: { select: { id: true, name: true, version: true, isBase: true, ownerId: true } },
  owner: { select: { id: true, name: true, deactivatedAt: true } },
  decidedBy: { select: { name: true } },
  answeringFramework: { select: { id: true, name: true, version: true, status: true } },
} satisfies Prisma.RegulatoryChangeInclude;

type ChangeRow = Prisma.RegulatoryChangeGetPayload<{ include: typeof CHANGE_INCLUDE }>;

const toDay = (date: Date) => date.toISOString().slice(0, 10);

/** Whether the User can open the Framework: the Framework pages' rule. */
export async function seesFramework(tx: Db, user: Actor, frameworkId: string): Promise<boolean> {
  return (await tx.framework.count({ where: { id: frameworkId, ...visibleOrOwnedFrameworksWhere(user) } })) > 0;
}

async function toView(tx: Db, user: Actor, row: ChangeRow, now: Date): Promise<RegulatoryChangeView> {
  const history = await tx.regulatoryChangeHistory.findMany({ where: { changeId: row.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  const actors = await tx.user.findMany({ where: { id: { in: [...new Set(history.map((entry) => entry.actorId))] } }, select: { id: true, name: true } });
  const actorName = new Map(actors.map((actor) => [actor.id, actor.name]));
  const writer = canActOnRegulatoryChange(user, row.framework);
  const answering = row.answeringFramework;
  const linkedVisible = answering !== null && (await seesFramework(tx, user, answering.id));
  const canLink = writer && row.status === "APPLIES" && row.closedAt === null && (answering === null || linkedVisible);
  const linkable = canLink
    ? await tx.framework.findMany({
        where: { supersedesId: row.frameworkId, status: "DRAFT", ...visibleOrOwnedFrameworksWhere(user) },
        select: { id: true, name: true, version: true },
        orderBy: [{ name: "asc" }, { version: "asc" }, { id: "asc" }],
      })
    : [];
  return {
    id: row.id,
    framework: { id: row.framework.id, label: frameworkLabel(row.framework) },
    sourceUrl: row.sourceUrl,
    title: row.title,
    summary: row.summary,
    publicationDate: toDay(row.publicationDate),
    effectiveDate: toDay(row.effectiveDate),
    actionDeadline: toDay(row.actionDeadline),
    owner: { id: row.owner.id, name: row.owner.name, deactivated: row.owner.deactivatedAt !== null },
    status: row.status,
    decision: row.decidedAt ? { reason: row.decisionReason!, decidedByName: row.decidedBy!.name, decidedAt: row.decidedAt.toISOString() } : null,
    closedAt: row.closedAt?.toISOString() ?? null,
    overdue: isOverdue(row, now),
    updatedAt: row.updatedAt.toISOString(),
    canEdit: writer && row.closedAt === null,
    canDecide: writer && row.status === "AWAITING_DECISION",
    linkedVersion:
      answering === null
        ? null
        : linkedVisible
          ? { visible: true, id: answering.id, label: frameworkLabel(answering), published: answering.status === "PUBLISHED" }
          : { visible: false },
    canLink,
    linkableVersions: linkable.map((framework) => ({ id: framework.id, label: frameworkLabel(framework) })),
    history: history.map((entry) => ({ id: entry.id, kind: entry.kind, detail: entry.detail, actorName: actorName.get(entry.actorId) ?? null, createdAt: entry.createdAt.toISOString() })),
  };
}

/** The changes the viewer may read, open ones first and then by action deadline. Pass a RepeatableRead transaction. */
export async function listReadableChanges(tx: Db, user: Actor, now: Date): Promise<RegulatoryChangeListItem[]> {
  const rows = await tx.regulatoryChange.findMany({
    where: readableWhere(user),
    include: CHANGE_INCLUDE,
    orderBy: [{ closedAt: { sort: "desc", nulls: "first" } }, { actionDeadline: "asc" }, { title: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    frameworkId: row.frameworkId,
    frameworkLabel: frameworkLabel(row.framework),
    ownerId: row.ownerId,
    ownerName: row.owner.name,
    status: row.status,
    actionDeadline: toDay(row.actionDeadline),
    closedAt: row.closedAt?.toISOString() ?? null,
    overdue: isOverdue(row, now),
  }));
}

/** Whether the viewer can record a change on any Framework. */
export async function canRecordRegulatoryChange(tx: Db, user: Actor): Promise<boolean> {
  return user.role === "COMPLIANCE_MANAGER" || (canBeControlOwner(user) && (await tx.framework.count({ where: { isBase: false, ownerId: user.id } })) > 0);
}

/** The changes the viewer may read; and whether they can record one on any Framework. */
export async function loadRegulatoryChanges(user: Actor, now = new Date()): Promise<{ items: RegulatoryChangeListItem[]; canCreate: boolean }> {
  return prisma.$transaction(
    async (tx) => ({ items: await listReadableChanges(tx, user, now), canCreate: await canRecordRegulatoryChange(tx, user) }),
    READ_SNAPSHOT,
  );
}

/** One change the viewer may read, or null when it doesn't exist or they may not (the two look the same). */
export async function readRegulatoryChangeFor(user: Actor, id: string, now = new Date()): Promise<RegulatoryChangeView | null> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.regulatoryChange.findUnique({ where: { id }, include: CHANGE_INCLUDE });
    return row && canReadRegulatoryChange(user, row) ? toView(tx, user, row, now) : null;
  }, READ_SNAPSHOT);
}

/** What the forms offer: the Frameworks the viewer may record a change on, each with the Users who may own it. */
export type RegulatoryChangeChoices = { frameworks: { id: string; label: string; owners: { id: string; name: string }[] }[] };

export async function loadRegulatoryChangeChoices(user: Actor): Promise<RegulatoryChangeChoices> {
  return prisma.$transaction(async (tx) => {
    const frameworks = (
      await tx.framework.findMany({
        select: { id: true, name: true, version: true, isBase: true, ownerId: true },
        orderBy: [{ name: "asc" }, { version: "asc" }, { id: "asc" }],
      })
    ).filter((framework) => canActOnRegulatoryChange(user, framework));
    if (frameworks.length === 0) return { frameworks: [] };
    const ownerIds = frameworks.flatMap((framework) => (framework.ownerId ? [framework.ownerId] : []));
    const users = await tx.user.findMany({
      where: { deactivatedAt: null, OR: [{ role: "COMPLIANCE_MANAGER" }, { id: { in: ownerIds } }] },
      select: { id: true, name: true, role: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    return {
      frameworks: frameworks.map((framework) => ({
        id: framework.id,
        label: frameworkLabel(framework),
        owners: users.filter((candidate) => canActOnRegulatoryChange(candidate, framework)).map(({ id, name }) => ({ id, name })),
      })),
    };
  }, READ_SNAPSHOT);
}

export type ChangeWriteResult = { ok: true; change: RegulatoryChangeView; changed: boolean } | { ok: false; status: 400 | 403 | 404 | 409; error: string };

const refuse = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });
const NOT_FOUND = "Regulatory Change not found";
const WRITE_REFUSAL = "Only a Compliance Manager or (except for the base Framework) this Framework's owner can record, change or decide a Regulatory Change";
const OWNER_REFUSAL = "The owner must be an active Compliance Manager or this Framework's Framework Owner";

async function checkOwner(tx: Db, ownerId: string, framework: FrameworkRef): Promise<string | null> {
  const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { id: true, role: true, deactivatedAt: true } });
  return owner && owner.deactivatedAt === null && canActOnRegulatoryChange(owner, framework) ? null : OWNER_REFUSAL;
}

async function readBack(tx: Db, user: Actor, id: string, changed: boolean) {
  const row = await tx.regulatoryChange.findUniqueOrThrow({ where: { id }, include: CHANGE_INCLUDE });
  return { ok: true as const, changed, change: await toView(tx, user, row, new Date()) };
}

/** Creates a change and its CREATED history row. A Framework the user can't see reads as missing (400); one they may not act on is 403. */
export async function createRegulatoryChange(user: Actor, input: ChangeCreateInput): Promise<ChangeWriteResult> {
  return prisma.$transaction(async (tx) => {
    const framework = await tx.framework.findFirst({
      where: { id: input.frameworkId, ...visibleOrOwnedFrameworksWhere(user) },
      select: { id: true, isBase: true, ownerId: true },
    });
    if (!framework) return refuse(400, "The Framework does not exist");
    if (!canActOnRegulatoryChange(user, framework)) return refuse(403, WRITE_REFUSAL);
    const ownerProblem = await checkOwner(tx, input.ownerId, framework);
    if (ownerProblem) return refuse(400, ownerProblem);

    const created = await tx.regulatoryChange.create({
      data: {
        frameworkId: framework.id,
        sourceUrl: input.sourceUrl,
        title: input.title,
        summary: input.summary,
        publicationDate: toCalendarDate(input.publicationDate),
        effectiveDate: toCalendarDate(input.effectiveDate),
        ownerId: input.ownerId,
        actionDeadline: toCalendarDate(input.actionDeadline),
        createdById: user.id,
      },
      select: { id: true },
    });
    await tx.regulatoryChangeHistory.create({ data: { changeId: created.id, kind: "CREATED", detail: `Recorded "${input.title}"`, actorId: user.id } });
    return readBack(tx, user, created.id, true);
  });
}

/** Locks the row, so edits and decisions can't interleave, and applies read then write rights. Writes nothing. */
async function lockForWrite(tx: Db, user: Actor, id: string): Promise<{ row: ChangeRow } | ReturnType<typeof refuse>> {
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "RegulatoryChange" WHERE "id" = ${id} FOR UPDATE`;
  if (locked.length === 0) return refuse(404, NOT_FOUND);
  const row = await tx.regulatoryChange.findUniqueOrThrow({ where: { id }, include: CHANGE_INCLUDE });
  if (!canReadRegulatoryChange(user, row)) return refuse(404, NOT_FOUND);
  if (!canActOnRegulatoryChange(user, row.framework)) return refuse(403, WRITE_REFUSAL);
  return { row };
}

const DATE_FIELDS = [
  ["publicationDate", "Publication date"],
  ["effectiveDate", "Effective date"],
  ["actionDeadline", "Action deadline"],
] as const;

/** Changes the fields sent on an open change. One history row says what changed; changing nothing writes none (`changed: false`). */
export async function updateRegulatoryChange(user: Actor, id: string, input: ChangeUpdateInput): Promise<ChangeWriteResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockForWrite(tx, user, id);
    if (!("row" in locked)) return locked;
    const { row } = locked;
    if (row.closedAt !== null) return refuse(409, "This Regulatory Change is closed and can't be changed");

    const changes: string[] = [];
    const data: Prisma.RegulatoryChangeUncheckedUpdateInput = {};
    if (input.title !== undefined && input.title !== row.title) {
      data.title = input.title;
      changes.push(`Title changed from "${row.title}" to "${input.title}"`);
    }
    if (input.sourceUrl !== undefined && input.sourceUrl !== row.sourceUrl) {
      data.sourceUrl = input.sourceUrl;
      changes.push(`Source link changed from ${row.sourceUrl} to ${input.sourceUrl}`);
    }
    if (input.summary !== undefined && input.summary !== row.summary) {
      data.summary = input.summary;
      changes.push("Summary changed");
    }
    for (const [field, label] of DATE_FIELDS) {
      const next = input[field];
      if (next !== undefined && next !== toDay(row[field])) {
        data[field] = toCalendarDate(next);
        changes.push(`${label} changed from ${toDay(row[field])} to ${next}`);
      }
    }
    if (input.ownerId !== undefined && input.ownerId !== row.ownerId) {
      const ownerProblem = await checkOwner(tx, input.ownerId, row.framework);
      if (ownerProblem) return refuse(400, ownerProblem);
      const next = await tx.user.findUniqueOrThrow({ where: { id: input.ownerId }, select: { name: true } });
      data.ownerId = input.ownerId;
      changes.push(`Owner changed from ${row.owner.name} to ${next.name}`);
    }

    if (changes.length === 0) return readBack(tx, user, id, false);
    await tx.regulatoryChange.update({ where: { id }, data });
    await tx.regulatoryChangeHistory.create({ data: { changeId: id, kind: "EDITED", detail: changes.join("; "), actorId: user.id } });
    return readBack(tx, user, id, true);
  });
}

/** Records the one applicability decision. A second or concurrent one gets 409 and writes nothing (the row lock orders them). */
export async function decideRegulatoryChange(user: Actor, id: string, input: DecisionInput, now = new Date()): Promise<ChangeWriteResult> {
  return prisma.$transaction(async (tx) => {
    const locked = await lockForWrite(tx, user, id);
    if (!("row" in locked)) return locked;
    if (locked.row.status !== "AWAITING_DECISION") return refuse(409, "Applicability has already been decided for this Regulatory Change");

    await tx.regulatoryChange.update({
      where: { id },
      data: {
        status: input.decision,
        decisionReason: input.reason,
        decidedById: user.id,
        decidedAt: now,
        closedAt: input.decision === "NOT_APPLICABLE" ? now : null,
      },
    });
    await tx.regulatoryChangeHistory.create({
      data: { changeId: id, kind: "DECIDED", detail: `Decided ${STATUS_LABELS[input.decision]}: ${input.reason}`, actorId: user.id },
    });
    return readBack(tx, user, id, true);
  });
}

const HIDDEN_LINK_REFUSAL = "A Draft version you can't see is linked, so someone who can see it has to change the link";

/**
 * Links, replaces (`frameworkId`) or unlinks (`null`) the answering version of an open change that APPLIES, with one history row; the
 * same version again writes nothing. History text never names the Framework: readers of the change may not see a Draft.
 *
 * Lock order: the Framework being linked first, then the change, as publishing takes them. So a link racing the Draft's publication
 * either commits first (and publishing then closes the change) or finds it Published and is refused.
 */
export async function setRegulatoryChangeVersion(user: Actor, id: string, frameworkId: string | null): Promise<ChangeWriteResult> {
  return prisma.$transaction(async (tx) => {
    if (frameworkId !== null) await tx.$queryRaw`SELECT "id" FROM "Framework" WHERE "id" = ${frameworkId} FOR SHARE`;
    const locked = await lockForWrite(tx, user, id);
    if (!("row" in locked)) return locked;
    const { row } = locked;
    if (row.closedAt !== null) return refuse(409, "This Regulatory Change is closed and can't be changed");
    if (row.status !== "APPLIES") return refuse(409, "A version can be linked only once the change is decided to apply");
    const current = row.answeringFrameworkId;
    if (current !== null && !(await seesFramework(tx, user, current))) return refuse(409, HIDDEN_LINK_REFUSAL);
    if (frameworkId === current) return readBack(tx, user, id, false);

    if (frameworkId !== null) {
      // Read after the lock, so a publication that committed while we waited shows.
      const target = await tx.framework.findFirst({
        where: { id: frameworkId, ...visibleOrOwnedFrameworksWhere(user) },
        select: { status: true, supersedesId: true },
      });
      if (!target) return refuse(400, "The Framework does not exist");
      if (target.status !== "DRAFT") return refuse(409, "Only a Draft Framework can be linked");
      if (target.supersedesId !== row.frameworkId) return refuse(400, "Only a Framework that supersedes this change's Framework can be linked");
    }

    await tx.regulatoryChange.update({ where: { id }, data: { answeringFrameworkId: frameworkId } });
    const detail = frameworkId === null ? "Unlinked the revised version" : current === null ? "Linked a revised version" : "Replaced the linked version";
    await tx.regulatoryChangeHistory.create({ data: { changeId: id, kind: "VERSION_LINKED", detail, actorId: user.id } });
    return readBack(tx, user, id, true);
  });
}
