import { Prisma, type AuditPlanEntryKind, type AuditPlanStatus, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { logChangeEvent } from "@/lib/change-events";
import { createInternalAuditIn, InternalAuditError } from "@/lib/internal-audits";
import { loadSubjectFacts, subjectKey, type Subject, type SubjectFacts } from "@/lib/audit-plan-facts";
import {
  EDITABLE_STATUSES,
  EMPTY_PLAN_REFUSAL,
  FROZEN_REFUSAL,
  NOT_APPROVED_REFUSAL,
  NOT_EDITABLE_SUBMIT_REFUSAL,
  NOT_IN_PLAN_REFUSAL,
  NOT_SUBMITTED_REFUSAL,
  OPEN_STATUSES,
  rankEntries,
  scoreParts,
  type EntryView,
  type FrozenEntry,
  type OverrideRecord,
  type PlanDetail,
  type PlanSummary,
  type ScoreParts,
} from "@/lib/audit-plan-rules";

/**
 * The Audit Plan service (#638, slice 1 of #555). The routes and My tasks call it; nothing else writes these tables. No function here
 * checks the acting user's role: the routes do that first (`authorize`), before anything is read or written.
 *
 * Every write runs in one transaction with every query on `tx`, records its Change Event in that transaction, and first claims the plan
 * row with a conditional `updateMany ... where status ...`. The claim takes the row lock, so two writes (two decisions, a decision and an
 * edit) run one after the other and the second finds the status changed and changes nothing. A refusal found after the claim throws
 * `Refusal`, which rolls the claim back too.
 */

type Tx = Prisma.TransactionClient;
type Actor = { id: string; role: UserRole };

export type Outcome<T> = { kind: "ok"; value: T } | { kind: "not-found" } | { kind: "conflict"; message: string } | { kind: "invalid"; message: string };

class Refusal extends Error {
  constructor(
    readonly kind: "not-found" | "conflict" | "invalid",
    message: string,
  ) {
    super(message);
  }
}

async function run<T>(work: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { kind: "ok", value: await work() };
  } catch (error) {
    if (error instanceof Refusal) return error.kind === "not-found" ? { kind: "not-found" } : { kind: error.kind, message: error.message };
    if (error instanceof InternalAuditError) return error.status === 404 ? { kind: "not-found" } : { kind: error.status === 409 ? "conflict" : "invalid", message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { kind: "conflict", message: "That was already done by someone else." };
    throw error;
  }
}

function refuse(kind: Refusal["kind"], message = "Audit Plan not found."): never {
  throw new Refusal(kind, message);
}

const entryDay = (date: Date | null) => (date ? date.toISOString() : null);

// --- Reading ------------------------------------------------------------------------------------------------------------------------

const PLAN_SELECT = {
  id: true,
  year: true,
  revision: true,
  status: true,
  capacity: true,
  submittedAt: true,
  approvedAt: true,
  returnedAt: true,
  returnReason: true,
  createdBy: { select: { name: true } },
  submittedBy: { select: { name: true } },
  approvedBy: { select: { name: true } },
  returnedBy: { select: { name: true } },
  _count: { select: { entries: true } },
} satisfies Prisma.AuditPlanSelect;

type PlanRow = Prisma.AuditPlanGetPayload<{ select: typeof PLAN_SELECT }>;

function summarize(row: PlanRow): PlanSummary {
  return {
    id: row.id,
    year: row.year,
    revision: row.revision,
    status: row.status,
    capacity: row.capacity,
    entryCount: row._count.entries,
    submittedAt: entryDay(row.submittedAt),
    approvedAt: entryDay(row.approvedAt),
    // The reason is shown while the plan is sent back; after a resubmission it is history, not a to-do.
    returnReason: row.status === "RETURNED" ? row.returnReason : null,
  };
}

/** Every revision of every plan, newest year and revision first. */
export async function listAuditPlans(): Promise<PlanSummary[]> {
  const rows = await prisma.auditPlan.findMany({ select: PLAN_SELECT, orderBy: [{ year: "desc" }, { revision: "desc" }] });
  return rows.map(summarize);
}

const ENTRY_SELECT = {
  id: true,
  kind: true,
  systemId: true,
  boundaryId: true,
  controlId: true,
  frozen: true,
  plannedQuarter: true,
  internalAudit: { select: { id: true, title: true, status: true, dueDate: true } },
  overrides: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, rank: true, reason: true, scoreRank: true, createdAt: true, createdBy: { select: { name: true } } } },
} satisfies Prisma.AuditPlanEntrySelect;

type EntryRow = Prisma.AuditPlanEntryGetPayload<{ select: typeof ENTRY_SELECT }>;

const subjectOf = (entry: Pick<EntryRow, "kind" | "systemId" | "boundaryId" | "controlId">): Subject => ({
  kind: entry.kind,
  id: (entry.kind === "SYSTEM" ? entry.systemId : entry.kind === "BOUNDARY" ? entry.boundaryId : entry.controlId)!,
});

const history = (entry: EntryRow): OverrideRecord[] =>
  entry.overrides.map((o) => ({ id: o.id, rank: o.rank, reason: o.reason, scoreRank: o.scoreRank, byName: o.createdBy?.name ?? null, at: o.createdAt.toISOString() }));

/** The override in force: the newest history row, if its rank is set. */
function currentOverride(entry: EntryRow): { rank: number; reason: string; byName: string | null; at: string } | null {
  const last = entry.overrides[entry.overrides.length - 1];
  return last && last.rank !== null ? { rank: last.rank, reason: last.reason, byName: last.createdBy?.name ?? null, at: last.createdAt.toISOString() } : null;
}

/**
 * Every entry of a plan with its score and rank. An open plan (and one awaiting approval) is scored live as of `now`; an approved or
 * superseded one reads the figures stored at approval and never recomputes them. Reads on `tx` only.
 */
async function entryViews(tx: Tx, planId: string, status: AuditPlanStatus, capacity: number, now: Date): Promise<EntryView[]> {
  const rows = await tx.auditPlanEntry.findMany({ where: { planId }, select: ENTRY_SELECT, orderBy: { createdAt: "asc" } });
  const frozen = status === "APPROVED" || status === "SUPERSEDED";
  const live = frozen && rows.every((row) => row.frozen !== null) ? null : await loadSubjectFacts(tx, rows.map(subjectOf));

  const views = rows.map((row) => {
    const subject = subjectOf(row);
    const stored = row.frozen as FrozenEntry | null;
    const found: SubjectFacts | undefined = live?.get(subjectKey(subject));
    const parts: ScoreParts = frozen && stored ? stored.parts : scoreParts(found!.facts, now);
    return { row, subject, name: frozen && stored ? stored.name : found!.name, parts, stored: frozen ? stored : null };
  });

  const ranked = frozen && views.every((view) => view.stored)
    ? views.map((view) => ({ id: view.row.id, scoreRank: view.stored!.scoreRank, rank: view.stored!.rank }))
    : rankEntries(views.map((view) => ({ id: view.row.id, name: view.name, score: view.parts.score, override: currentOverride(view.row)?.rank ?? null })));
  const rankOf = new Map(ranked.map((r) => [r.id, r]));

  return views
    .map((view): EntryView => {
      const r = rankOf.get(view.row.id)!;
      return {
        id: view.row.id,
        kind: view.row.kind,
        subjectId: view.subject.id,
        name: view.name,
        rank: r.rank,
        scoreRank: r.scoreRank,
        inPlan: view.stored ? view.stored.inPlan : r.rank <= capacity,
        plannedQuarter: view.row.plannedQuarter,
        parts: view.parts,
        override: currentOverride(view.row),
        overrideHistory: history(view.row),
        internalAudit: view.row.internalAudit && { id: view.row.internalAudit.id, title: view.row.internalAudit.title, status: view.row.internalAudit.status, dueDate: view.row.internalAudit.dueDate.toISOString().slice(0, 10) },
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

async function detail(tx: Tx, id: string, now: Date): Promise<PlanDetail | null> {
  const row = await tx.auditPlan.findUnique({ where: { id }, select: PLAN_SELECT });
  if (!row) return null;
  const [entries, revisions] = await Promise.all([
    entryViews(tx, id, row.status, row.capacity, now),
    tx.auditPlan.findMany({ where: { year: row.year }, select: { id: true, revision: true, status: true }, orderBy: { revision: "desc" } }),
  ]);
  const scored = row.status === "APPROVED" || row.status === "SUPERSEDED";
  return {
    ...summarize(row),
    createdByName: row.createdBy?.name ?? null,
    submittedByName: row.submittedBy?.name ?? null,
    approvedByName: row.approvedBy?.name ?? null,
    returnedByName: row.returnedBy?.name ?? null,
    returnedAt: entryDay(row.returnedAt),
    scoredAt: scored ? entryDay(row.approvedAt) : null,
    entries,
    revisions,
  };
}

/** The same read on a transaction the caller already holds (the export pack reads the plan and its Workpapers in one snapshot). */
export const loadAuditPlanIn = (tx: Tx, id: string, now = new Date()): Promise<PlanDetail | null> => detail(tx, id, now);

/** One plan with its ranked entries, read in one RepeatableRead snapshot. Null when there is no such plan. */
export function loadAuditPlan(id: string, now = new Date()): Promise<PlanDetail | null> {
  return prisma.$transaction((tx) => detail(tx, id, now), READ_SNAPSHOT);
}

// --- Writing ------------------------------------------------------------------------------------------------------------------------

const planLabel = (plan: { year: number; revision: number }) => `Audit Plan ${plan.year}, revision ${plan.revision}`;

/** Claims an open plan for editing (takes its row lock) and returns it; refuses when it is not a draft or sent back. */
async function claimEditable(tx: Tx, id: string, now: Date) {
  const claimed = await tx.auditPlan.updateMany({ where: { id, status: { in: EDITABLE_STATUSES } }, data: { updatedAt: now } });
  if (claimed.count === 0) {
    const exists = await tx.auditPlan.findUnique({ where: { id }, select: { id: true } });
    return exists ? refuse("conflict", FROZEN_REFUSAL) : refuse("not-found");
  }
  return tx.auditPlan.findUniqueOrThrow({ where: { id }, select: { id: true, year: true, revision: true, capacity: true, status: true } });
}

/** Creates the first revision of a year's plan as a draft. One plan per year: a second answers conflict. */
export function createAuditPlan(actor: Actor, input: { year: number; capacity?: number }) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.auditPlan.findFirst({ where: { year: input.year }, select: { id: true, revision: true } });
      if (existing) refuse("conflict", `There is already an Audit Plan for ${input.year}. Open it, or make a new revision of the approved plan.`);
      const plan = await tx.auditPlan.create({ data: { year: input.year, revision: 1, capacity: input.capacity ?? 8, createdById: actor.id }, select: { id: true } });
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `Audit Plan ${input.year}, revision 1, created as a draft`, actor.id, tx);
      return plan.id;
    }),
  );
}

export function updateCapacity(actor: Actor, id: string, capacity: number, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const plan = await claimEditable(tx, id, now);
      await tx.auditPlan.update({ where: { id }, data: { capacity } });
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)}: capacity set to ${capacity} audits`, actor.id, tx);
      return id;
    }),
  );
}

/** Adds Systems, Compliance Boundaries and Organization Controls to an open plan. One missing, retired or already on the plan refuses the lot. */
export function addEntries(actor: Actor, id: string, entries: Subject[], now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const plan = await claimEditable(tx, id, now);
      const unique = [...new Map(entries.map((entry) => [subjectKey(entry), entry])).values()];
      const idsOf = (kind: AuditPlanEntryKind) => unique.filter((entry) => entry.kind === kind).map((entry) => entry.id);
      const [systems, boundaries, controls, present] = await Promise.all([
        tx.system.findMany({ where: { id: { in: idsOf("SYSTEM") } }, select: { id: true } }),
        tx.complianceBoundary.findMany({ where: { id: { in: idsOf("BOUNDARY") } }, select: { id: true, retiredAt: true } }),
        tx.control.findMany({ where: { id: { in: idsOf("CONTROL") } }, select: { id: true, applicability: true } }),
        tx.auditPlanEntry.findMany({ where: { planId: id }, select: { systemId: true, boundaryId: true, controlId: true, kind: true } }),
      ]);
      if (systems.length !== idsOf("SYSTEM").length) refuse("invalid", "One or more of the Systems don't exist.");
      if (boundaries.length !== idsOf("BOUNDARY").length) refuse("invalid", "One or more of the Compliance Boundaries don't exist.");
      if (boundaries.some((boundary) => boundary.retiredAt !== null)) refuse("invalid", "A retired Compliance Boundary can't be added to a plan.");
      if (controls.length !== idsOf("CONTROL").length) refuse("invalid", "One or more of the Controls don't exist.");
      if (controls.some((control) => control.applicability === "PER_SYSTEM")) refuse("invalid", "Only an Organization Control can be added: a Per-System Control is audited through its Systems.");
      const already = new Set(present.map((entry) => subjectKey(subjectOf(entry))));
      if (unique.some((entry) => already.has(subjectKey(entry)))) refuse("conflict", "One or more of these are already on the plan.");
      for (const entry of unique) {
        await tx.auditPlanEntry.create({
          data: {
            planId: id,
            kind: entry.kind,
            systemId: entry.kind === "SYSTEM" ? entry.id : null,
            boundaryId: entry.kind === "BOUNDARY" ? entry.id : null,
            controlId: entry.kind === "CONTROL" ? entry.id : null,
          },
        });
      }
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)}: ${unique.length} ${unique.length === 1 ? "entry" : "entries"} added`, actor.id, tx);
      return id;
    }),
  );
}

export function removeEntry(actor: Actor, id: string, entryId: string, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const plan = await claimEditable(tx, id, now);
      const removed = await tx.auditPlanEntry.deleteMany({ where: { id: entryId, planId: id } });
      if (removed.count === 0) refuse("not-found", "Entry not found.");
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)}: an entry was removed`, actor.id, tx);
      return id;
    }),
  );
}

/**
 * Sets, changes or (rank null) removes the override of an entry's rank, with the required reason. Appends to the entry's history and
 * never edits an earlier row. Refused when the rank is past the last entry, when it is the rank the score already gives, when another entry's override already holds it (conflict), or when there
 * is no override to remove.
 */
export function setOverride(actor: Actor, id: string, entryId: string, input: { rank: number | null; reason: string }, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const plan = await claimEditable(tx, id, now);
      const views = await entryViews(tx, id, plan.status, plan.capacity, now);
      const entry = views.find((view) => view.id === entryId);
      if (!entry) refuse("not-found", "Entry not found.");
      if (input.rank === null) {
        if (!entry!.override) refuse("invalid", "This entry has no override to remove.");
      } else {
        if (input.rank > views.length) refuse("invalid", `The plan has ${views.length} entries, so the rank can be at most ${views.length}.`);
        if (input.rank === entry!.scoreRank && !entry!.override) refuse("invalid", "That is the rank the score already gives.");
        if (entry!.override?.rank === input.rank) refuse("invalid", "That override is already in place.");
        const holder = views.find((view) => view.id !== entryId && view.override?.rank === input.rank);
        if (holder) refuse("conflict", `Rank ${input.rank} is already held by the override on ${holder.name}. Move or remove that override first.`);
      }
      await tx.auditPlanOverride.create({ data: { entryId, rank: input.rank, reason: input.reason, scoreRank: entry!.scoreRank, createdById: actor.id } });
      await logChangeEvent(
        null,
        "AUDIT_PLAN_CHANGED",
        input.rank === null
          ? `${planLabel(plan)}: removed the override on ${entry!.name} (score rank ${entry!.scoreRank}). Reason: ${input.reason}`
          : `${planLabel(plan)}: moved ${entry!.name} from score rank ${entry!.scoreRank} to rank ${input.rank}. Reason: ${input.reason}`,
        actor.id,
        tx,
      );
      return id;
    }),
  );
}

/** Sets, changes or (quarter null) clears the quarter an entry is planned for. The value it already has changes nothing and logs nothing. */
export function setPlannedQuarter(actor: Actor, id: string, entryId: string, quarter: number | null, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const plan = await claimEditable(tx, id, now);
      const entry = (await entryViews(tx, id, plan.status, plan.capacity, now)).find((view) => view.id === entryId);
      if (!entry) refuse("not-found", "Entry not found.");
      if (entry!.plannedQuarter === quarter) return id;
      await tx.auditPlanEntry.update({ where: { id: entryId }, data: { plannedQuarter: quarter } });
      await logChangeEvent(
        null,
        "AUDIT_PLAN_CHANGED",
        quarter === null ? `${planLabel(plan)}: removed the planned quarter on ${entry!.name}` : `${planLabel(plan)}: planned ${entry!.name} for Q${quarter}`,
        actor.id,
        tx,
      );
      return id;
    }),
  );
}

/** Submits a draft or a plan sent back for approval; it needs at least one entry. From then on nothing about it changes until a decision. */
export function submitPlan(actor: Actor, id: string, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const claimed = await tx.auditPlan.updateMany({
        where: { id, status: { in: EDITABLE_STATUSES } },
        data: { status: "SUBMITTED", submittedAt: now, submittedById: actor.id },
      });
      if (claimed.count === 0) {
        const exists = await tx.auditPlan.findUnique({ where: { id }, select: { id: true } });
        return exists ? refuse("conflict", NOT_EDITABLE_SUBMIT_REFUSAL) : refuse("not-found");
      }
      const plan = await tx.auditPlan.findUniqueOrThrow({ where: { id }, select: { year: true, revision: true, _count: { select: { entries: true } } } });
      if (plan._count.entries === 0) refuse("invalid", EMPTY_PLAN_REFUSAL);
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)} submitted for approval`, actor.id, tx);
      return id;
    }),
  );
}

/** Sends a submitted plan back to the Internal Auditors with the Admin's reason. Exactly one of two simultaneous decisions wins. */
export function returnPlan(actor: Actor, id: string, reason: string, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const claimed = await tx.auditPlan.updateMany({
        where: { id, status: "SUBMITTED" },
        data: { status: "RETURNED", returnedAt: now, returnedById: actor.id, returnReason: reason },
      });
      if (claimed.count === 0) {
        const exists = await tx.auditPlan.findUnique({ where: { id }, select: { id: true } });
        return exists ? refuse("conflict", NOT_SUBMITTED_REFUSAL) : refuse("not-found");
      }
      const plan = await tx.auditPlan.findUniqueOrThrow({ where: { id }, select: { year: true, revision: true } });
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)} sent back. Reason: ${reason}`, actor.id, tx);
      return id;
    }),
  );
}

/**
 * Approves a submitted plan and freezes it: scores every entry as of `now`, stores each entry's name, score parts, score, score rank,
 * rank and in-plan flag, and makes the revision it replaces (the year's earlier APPROVED one) SUPERSEDED, carrying over the audit links
 * made on it. All in one transaction, recorded in one Change Event. When two decisions race the first to take the row lock wins and the
 * other finds the plan no longer submitted and changes nothing.
 */
export function approvePlan(actor: Actor, id: string, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      // Lock first (status unchanged), so a concurrent decision waits and then finds the plan decided.
      const claimed = await tx.auditPlan.updateMany({ where: { id, status: "SUBMITTED" }, data: { updatedAt: now } });
      if (claimed.count === 0) {
        const exists = await tx.auditPlan.findUnique({ where: { id }, select: { id: true } });
        return exists ? refuse("conflict", NOT_SUBMITTED_REFUSAL) : refuse("not-found");
      }
      const plan = await tx.auditPlan.findUniqueOrThrow({ where: { id }, select: { year: true, revision: true, capacity: true } });
      const previous = await tx.auditPlan.findFirst({ where: { year: plan.year, status: "APPROVED" }, select: { id: true } });
      if (previous) await tx.auditPlan.update({ where: { id: previous.id }, data: { status: "SUPERSEDED" } });
      await tx.auditPlan.update({ where: { id }, data: { status: "APPROVED", approvedAt: now, approvedById: actor.id } });

      const entries = await entryViews(tx, id, "SUBMITTED", plan.capacity, now);
      for (const entry of entries) {
        const frozen: FrozenEntry = { name: entry.name, parts: entry.parts, scoreRank: entry.scoreRank, rank: entry.rank, inPlan: entry.inPlan };
        await tx.auditPlanEntry.update({ where: { id: entry.id }, data: { frozen: frozen as unknown as Prisma.InputJsonValue } });
      }
      if (previous) await carryLinks(tx, previous.id, id);
      await logChangeEvent(
        null,
        "AUDIT_PLAN_CHANGED",
        `${planLabel(plan)} approved: ${entries.length} entries ranked, the first ${Math.min(plan.capacity, entries.length)} in the plan, scores and ranks frozen as at ${now.toISOString().slice(0, 10)}`,
        actor.id,
        tx,
      );
      return id;
    }),
  );
}

/** Gives each entry of `toPlan` that has no audit the audit linked to the same subject on `fromPlan`. */
async function carryLinks(tx: Tx, fromPlan: string, toPlan: string) {
  const [from, to] = await Promise.all([
    tx.auditPlanEntry.findMany({ where: { planId: fromPlan, internalAuditId: { not: null } }, select: { kind: true, systemId: true, boundaryId: true, controlId: true, internalAuditId: true, auditLinkedAt: true, auditLinkedById: true } }),
    tx.auditPlanEntry.findMany({ where: { planId: toPlan, internalAuditId: null }, select: { id: true, kind: true, systemId: true, boundaryId: true, controlId: true } }),
  ]);
  const linked = new Map(from.map((entry) => [subjectKey(subjectOf(entry)), entry]));
  for (const entry of to) {
    const source = linked.get(subjectKey(subjectOf(entry)));
    if (source) {
      await tx.auditPlanEntry.update({ where: { id: entry.id }, data: { internalAuditId: source.internalAuditId, auditLinkedAt: source.auditLinkedAt, auditLinkedById: source.auditLinkedById } });
    }
  }
}

/**
 * Makes a new draft revision of the year's approved plan: its entries, planned quarters, overrides (with their history) and audit links are copied, the
 * scores are live again, and it needs approval again. The approved plan stays in force until the revision is approved. One open revision
 * per year: a second answers conflict.
 */
export function createRevision(actor: Actor, id: string, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const claimed = await tx.auditPlan.updateMany({ where: { id, status: "APPROVED" }, data: { updatedAt: now } });
      if (claimed.count === 0) {
        const exists = await tx.auditPlan.findUnique({ where: { id }, select: { id: true } });
        return exists ? refuse("conflict", "Only the approved Audit Plan can be revised.") : refuse("not-found");
      }
      const source = await tx.auditPlan.findUniqueOrThrow({ where: { id }, select: { year: true, revision: true, capacity: true } });
      const open = await tx.auditPlan.findFirst({ where: { year: source.year, status: { in: OPEN_STATUSES } }, select: { revision: true } });
      if (open) refuse("conflict", `Revision ${open.revision} of the ${source.year} plan is still open. Finish it first.`);
      const latest = await tx.auditPlan.aggregate({ where: { year: source.year }, _max: { revision: true } });
      const revision = (latest._max.revision ?? source.revision) + 1;
      const created = await tx.auditPlan.create({ data: { year: source.year, revision, capacity: source.capacity, createdById: actor.id }, select: { id: true } });

      const entries = await tx.auditPlanEntry.findMany({
        where: { planId: id },
        select: { id: true, kind: true, systemId: true, boundaryId: true, controlId: true, internalAuditId: true, auditLinkedAt: true, auditLinkedById: true, plannedQuarter: true, overrides: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
      });
      for (const entry of entries) {
        const copy = await tx.auditPlanEntry.create({
          data: {
            planId: created.id,
            kind: entry.kind,
            systemId: entry.systemId,
            boundaryId: entry.boundaryId,
            controlId: entry.controlId,
            internalAuditId: entry.internalAuditId,
            auditLinkedAt: entry.auditLinkedAt,
            auditLinkedById: entry.auditLinkedById,
            plannedQuarter: entry.plannedQuarter,
          },
          select: { id: true },
        });
        if (entry.overrides.length > 0) {
          await tx.auditPlanOverride.createMany({
            data: entry.overrides.map((o) => ({ entryId: copy.id, rank: o.rank, reason: o.reason, scoreRank: o.scoreRank, createdById: o.createdById, createdAt: o.createdAt })),
          });
        }
      }
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `Audit Plan ${source.year}: revision ${revision} started from revision ${source.revision}`, actor.id, tx);
      return created.id;
    }),
  );
}

// --- Audits -------------------------------------------------------------------------------------------------------------------------

/** Locks the approved plan and returns the entry, refusing unless the plan is the approved one and the entry is inside its capacity. */
async function claimEntryForAudit(tx: Tx, planId: string, entryId: string, now: Date) {
  const claimed = await tx.auditPlan.updateMany({ where: { id: planId, status: "APPROVED" }, data: { updatedAt: now } });
  if (claimed.count === 0) {
    const exists = await tx.auditPlan.findUnique({ where: { id: planId }, select: { id: true } });
    return exists ? refuse("conflict", NOT_APPROVED_REFUSAL) : refuse("not-found");
  }
  const plan = await tx.auditPlan.findUniqueOrThrow({ where: { id: planId }, select: { year: true, revision: true } });
  const entry = await tx.auditPlanEntry.findFirst({ where: { id: entryId, planId }, select: { id: true, kind: true, systemId: true, boundaryId: true, controlId: true, frozen: true, internalAuditId: true } });
  if (!entry) return refuse("not-found", "Entry not found.");
  const frozen = entry.frozen as FrozenEntry | null;
  if (!frozen?.inPlan) refuse("conflict", NOT_IN_PLAN_REFUSAL);
  if (entry.internalAuditId !== null) refuse("conflict", "This entry already has an Internal Audit.");
  return { plan, entry, name: frozen!.name };
}

/**
 * Starts a draft Internal Audit from an entry of the approved plan, through the existing workflow (`createInternalAuditIn`), and links it.
 * A System entry audits that System, a Boundary entry its member Systems, a Control entry its Control and the Organization; `controlIds`
 * names what a System or Boundary audit verifies. The Internal Auditor launches it as any other draft.
 */
export function startEntryAudit(actor: Actor, planId: string, entryId: string, input: { dueDate: string; title?: string; controlIds?: string[] }, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const { plan, entry, name } = await claimEntryForAudit(tx, planId, entryId, now);
      const subject = subjectOf(entry);
      const members = entry.kind === "BOUNDARY" ? await tx.complianceBoundarySystem.findMany({ where: { boundaryId: subject.id }, select: { systemId: true } }) : [];
      if (entry.kind === "BOUNDARY" && members.length === 0) refuse("invalid", "This Compliance Boundary has no Systems to audit.");
      const auditId = await createInternalAuditIn(
        tx,
        {
          title: input.title?.trim() || `${plan.year} audit: ${name}`,
          dueDate: input.dueDate,
          controlIds: entry.kind === "CONTROL" ? [subject.id] : (input.controlIds ?? []),
          systemIds: entry.kind === "SYSTEM" ? [subject.id] : members.map((member) => member.systemId),
          includeOrganization: entry.kind === "CONTROL",
        },
        actor.id,
        now,
      );
      await tx.auditPlanEntry.update({ where: { id: entry.id }, data: { internalAuditId: auditId, auditLinkedAt: now, auditLinkedById: actor.id } });
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)}: started a draft Internal Audit for ${name}`, actor.id, tx);
      return auditId;
    }),
  );
}

/** Links an existing Internal Audit to an entry of the approved plan. An audit is linked to one entry of a plan at most. */
export function linkEntryAudit(actor: Actor, planId: string, entryId: string, internalAuditId: string, now = new Date()) {
  return run(() =>
    prisma.$transaction(async (tx) => {
      const { plan, entry, name } = await claimEntryForAudit(tx, planId, entryId, now);
      const audit = await tx.internalAudit.findUnique({ where: { id: internalAuditId }, select: { id: true, title: true } });
      if (!audit) refuse("invalid", "That Internal Audit doesn't exist.");
      const taken = await tx.auditPlanEntry.findFirst({ where: { planId, internalAuditId }, select: { id: true } });
      if (taken) refuse("conflict", "That Internal Audit is already linked to another entry of this plan.");
      await tx.auditPlanEntry.update({ where: { id: entry.id }, data: { internalAuditId, auditLinkedAt: now, auditLinkedById: actor.id } });
      await logChangeEvent(null, "AUDIT_PLAN_CHANGED", `${planLabel(plan)}: linked the Internal Audit "${audit!.title}" to ${name}`, actor.id, tx);
      return internalAuditId;
    }),
  );
}

/**
 * The Internal Audits an entry of plan `planId` can be linked to (#640): every audit not already linked to an entry of this plan.
 * An audit linked in another plan or revision stays a choice, because `linkEntryAudit` only keeps an audit unique within one plan.
 */
export function listLinkableAudits(planId: string) {
  return prisma.internalAudit.findMany({ where: { auditPlanEntries: { none: { planId } } }, select: { id: true, title: true }, orderBy: { createdAt: "desc" }, take: 200 });
}
