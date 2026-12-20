import { Prisma, type UserRole, type WorkpaperDecision } from "@prisma/client";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { logChangeEvent } from "@/lib/change-events";
import {
  NOT_AWAITING_REFUSAL,
  STALE_REVISION_REFUSAL,
  NOT_EDITABLE_REFUSAL,
  NOT_PREPARER_REFUSAL,
  OWN_WORKPAPER_REFUSAL,
  auditWriteRefusal,
  submissionProblem,
  type EvidenceReference,
  type WorkpaperContent,
  type WorkpaperRevisionView,
  type WorkpaperView,
} from "@/lib/workpaper-rules";

/**
 * The Workpaper service (#639, slice 2 of #555). The routes and My tasks call it. No function here checks the acting user's role: the
 * routes do that first (`authorize` with `ROLES_ALLOWED_TO_USE_WORKPAPERS`), before anything is read or written; the object-level rules
 * (the preparer edits and submits, anyone but the preparer decides) are checked here.
 *
 * Every write runs in one transaction with every query on `tx` and records its Change Event in it. A write first claims the Workpaper
 * with a conditional `updateMany ... where status ...` (which takes the row lock), so two decisions, or a decision and an edit, run one
 * after the other and the loser finds the status changed and changes nothing; a refusal found after the claim throws, rolling it back.
 * A write that needs the Internal Audit to be launched takes a shared lock on the audit row first, so a close in flight and a Workpaper
 * write can't pass each other. Change Event details name the audit and the step, never what the Workpaper says.
 */

type Tx = Prisma.TransactionClient;
type Actor = { id: string; role: UserRole };

export type Outcome<T> =
  | { kind: "ok"; value: T }
  | { kind: "not-found" }
  | { kind: "forbidden"; message: string }
  | { kind: "conflict"; message: string };

class Refusal extends Error {
  constructor(
    readonly kind: "not-found" | "forbidden" | "conflict",
    message: string,
  ) {
    super(message);
  }
}

const refuse = (kind: Refusal["kind"], message = "Workpaper not found."): never => {
  throw new Refusal(kind, message);
};

async function run<T>(work: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { kind: "ok", value: await work() };
  } catch (error) {
    if (error instanceof Refusal) return error.kind === "not-found" ? { kind: "not-found" } : { kind: error.kind, message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { kind: "conflict", message: "That was already done by someone else." };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return { kind: "conflict", message: "That changed while you were doing it. Try again." };
    throw error;
  }
}

/** The status and message of an outcome that is not `ok`: 404, 403 or 409. */
export function workpaperRefusalResponse(outcome: Exclude<Outcome<unknown>, { kind: "ok" }>) {
  if (outcome.kind === "not-found") return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ error: outcome.message }, { status: outcome.kind === "forbidden" ? 403 : 409 });
}

// --- Reading ------------------------------------------------------------------------------------------------------------------------

const WORKPAPER_SELECT = {
  id: true,
  internalAuditId: true,
  status: true,
  preparedById: true,
  createdAt: true,
  updatedAt: true,
  scope: true,
  population: true,
  sampleSize: true,
  sampleRationale: true,
  conclusion: true,
  notes: true,
  evidenceReferences: true,
  internalAudit: { select: { title: true, status: true } },
  preparedBy: { select: { name: true } },
  revisions: {
    orderBy: { number: "asc" },
    select: {
      number: true,
      submittedAt: true,
      scope: true,
      population: true,
      sampleSize: true,
      sampleRationale: true,
      conclusion: true,
      notes: true,
      evidenceReferences: true,
      decision: true,
      decidedAt: true,
      decisionReason: true,
      submittedBy: { select: { name: true } },
      decidedBy: { select: { name: true } },
    },
  },
} satisfies Prisma.WorkpaperSelect;

type Row = Prisma.WorkpaperGetPayload<{ select: typeof WORKPAPER_SELECT }>;

const references = (value: Prisma.JsonValue): EvidenceReference[] =>
  (Array.isArray(value) ? value : []).map((item) => {
    const entry = item as { url?: unknown; note?: unknown };
    return { url: String(entry.url ?? ""), note: typeof entry.note === "string" ? entry.note : null };
  });

function toView(row: Row): WorkpaperView {
  return {
    id: row.id,
    internalAuditId: row.internalAuditId,
    auditTitle: row.internalAudit.title,
    auditStatus: row.internalAudit.status,
    status: row.status,
    preparedById: row.preparedById,
    preparedByName: row.preparedBy.name,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    scope: row.scope,
    population: row.population,
    sampleSize: row.sampleSize,
    sampleRationale: row.sampleRationale,
    conclusion: row.conclusion,
    notes: row.notes,
    evidenceReferences: references(row.evidenceReferences),
    revisions: row.revisions.map(
      (revision): WorkpaperRevisionView => ({
        number: revision.number,
        submittedByName: revision.submittedBy.name,
        submittedAt: revision.submittedAt.toISOString(),
        scope: revision.scope,
        population: revision.population,
        sampleSize: revision.sampleSize,
        sampleRationale: revision.sampleRationale,
        conclusion: revision.conclusion,
        notes: revision.notes,
        evidenceReferences: references(revision.evidenceReferences),
        decision: revision.decision,
        decidedByName: revision.decidedBy?.name ?? null,
        decidedAt: revision.decidedAt?.toISOString() ?? null,
        decisionReason: revision.decisionReason,
      }),
    ),
  };
}

/** The Workpaper of an Internal Audit with its history, read in one snapshot; null when the audit has none (or there is no such audit). */
export function loadWorkpaperForAudit(internalAuditId: string): Promise<WorkpaperView | null> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.workpaper.findUnique({ where: { internalAuditId }, select: WORKPAPER_SELECT });
    return row ? toView(row) : null;
  }, READ_SNAPSHOT);
}

/** One Workpaper by id with its history; null when there is none. */
export function loadWorkpaper(id: string): Promise<WorkpaperView | null> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.workpaper.findUnique({ where: { id }, select: WORKPAPER_SELECT });
    return row ? toView(row) : null;
  }, READ_SNAPSHOT);
}

/** The Workpapers with these ids, read on a transaction the caller holds (the export pack reads them with the plan in one snapshot). */
export async function loadWorkpapersIn(tx: Tx, ids: string[]): Promise<WorkpaperView[]> {
  const rows = await tx.workpaper.findMany({ where: { id: { in: ids } }, select: WORKPAPER_SELECT });
  return rows.map(toView);
}

/** The Workpapers of these Internal Audits with their history, in one snapshot. For the Audit Plan page, Internal Auditors only. */
export function loadWorkpapersForAudits(internalAuditIds: string[]): Promise<WorkpaperView[]> {
  if (internalAuditIds.length === 0) return Promise.resolve([]);
  return prisma.$transaction(async (tx) => (await tx.workpaper.findMany({ where: { internalAuditId: { in: internalAuditIds } }, select: WORKPAPER_SELECT })).map(toView), READ_SNAPSHOT);
}

/** Whether an Internal Audit exists (the route answers 404 for a missing audit rather than "no Workpaper"). */
export async function internalAuditExists(id: string): Promise<boolean> {
  return (await prisma.internalAudit.findUnique({ where: { id }, select: { id: true } })) !== null;
}

// --- Writing ------------------------------------------------------------------------------------------------------------------------

/** Takes a shared lock on the audit row and refuses unless the audit is launched. */
async function requireLaunchedAudit(tx: Tx, internalAuditId: string): Promise<string> {
  const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "InternalAudit" WHERE "id" = ${internalAuditId} FOR SHARE`;
  if (locked.length === 0) return refuse("not-found", "Internal Audit not found.");
  const audit = await tx.internalAudit.findUniqueOrThrow({ where: { id: internalAuditId }, select: { status: true, title: true } });
  const refusal = auditWriteRefusal(audit.status);
  if (refusal) refuse("conflict", refusal);
  return audit.title;
}

const jsonReferences = (list: EvidenceReference[]): Prisma.InputJsonValue => list.map((item) => ({ url: item.url, note: item.note }));

const contentData = (content: WorkpaperContent) => ({
  scope: content.scope,
  population: content.population,
  sampleSize: content.sampleSize,
  sampleRationale: content.sampleRationale,
  conclusion: content.conclusion,
  notes: content.notes,
  evidenceReferences: jsonReferences(content.evidenceReferences),
});

/**
 * Saves the working copy of an Internal Audit's Workpaper: creates it (the actor becomes the preparer) or, for the preparer, changes the
 * draft or returned one. The audit must be launched. Changes no history: only a submission does.
 */
export function saveWorkpaper(actor: Actor, internalAuditId: string, content: WorkpaperContent, now = new Date()) {
  return run(async () =>
    prisma.$transaction(async (tx) => {
      const title = await requireLaunchedAudit(tx, internalAuditId);
      const existing = await tx.workpaper.findUnique({ where: { internalAuditId }, select: { id: true, preparedById: true, status: true } });
      if (!existing) {
        const created = await tx.workpaper.create({ data: { internalAuditId, preparedById: actor.id, ...contentData(content) }, select: { id: true } });
        await logChangeEvent(null, "WORKPAPER_CHANGED", `Internal Audit "${title}": a Workpaper was started`, actor.id, tx);
        return created.id;
      }
      if (existing.preparedById !== actor.id) refuse("forbidden", NOT_PREPARER_REFUSAL);
      const claimed = await tx.workpaper.updateMany({
        where: { id: existing.id, preparedById: actor.id, status: { in: ["DRAFT", "RETURNED"] } },
        data: { ...contentData(content), updatedAt: now },
      });
      if (claimed.count === 0) refuse("conflict", NOT_EDITABLE_REFUSAL);
      return existing.id;
    }),
  );
}

/** The preparer sends the Workpaper for sign-off: it becomes a new revision and waits for a second Internal Auditor. */
export function submitWorkpaper(actor: Actor, id: string, now = new Date()) {
  return run(async () =>
    prisma.$transaction(async (tx) => {
      const found = await tx.workpaper.findUnique({ where: { id }, select: { internalAuditId: true, preparedById: true } });
      if (!found) return refuse("not-found");
      if (found.preparedById !== actor.id) refuse("forbidden", NOT_PREPARER_REFUSAL);
      const title = await requireLaunchedAudit(tx, found.internalAuditId);
      const claimed = await tx.workpaper.updateMany({
        where: { id, preparedById: actor.id, status: { in: ["DRAFT", "RETURNED"] } },
        data: { status: "SUBMITTED", updatedAt: now },
      });
      if (claimed.count === 0) refuse("conflict", NOT_EDITABLE_REFUSAL);
      const row = await tx.workpaper.findUniqueOrThrow({ where: { id }, select: { scope: true, population: true, sampleSize: true, sampleRationale: true, conclusion: true, notes: true, evidenceReferences: true } });
      const problem = submissionProblem({ scope: row.scope, sampleRationale: row.sampleRationale, evidenceReferences: references(row.evidenceReferences) });
      if (problem) refuse("conflict", problem);
      const last = await tx.workpaperRevision.findFirst({ where: { workpaperId: id }, orderBy: { number: "desc" }, select: { number: true } });
      const number = (last?.number ?? 0) + 1;
      await tx.workpaperRevision.create({
        data: {
          workpaperId: id,
          number,
          submittedById: actor.id,
          submittedAt: now,
          scope: row.scope,
          population: row.population,
          sampleSize: row.sampleSize,
          sampleRationale: row.sampleRationale,
          conclusion: row.conclusion,
          notes: row.notes,
          evidenceReferences: row.evidenceReferences as Prisma.InputJsonValue,
        },
      });
      await logChangeEvent(null, "WORKPAPER_CHANGED", `Internal Audit "${title}": Workpaper revision ${number} sent for sign-off`, actor.id, tx);
      return number;
    }),
  );
}

/**
 * An Internal Auditor other than the preparer signs the submitted Workpaper off (final) or returns it with a reason. The first decision
 * wins; a second answers conflict. Allowed after the Internal Audit has closed. The reason is stored with the revision, never in the
 * Change Event.
 */
export function decideWorkpaper(actor: Actor, id: string, decision: WorkpaperDecision, revisionNumber: number, reason: string | null, now = new Date()) {
  return run(async () =>
    prisma.$transaction(async (tx) => {
      const found = await tx.workpaper.findUnique({ where: { id }, select: { preparedById: true, internalAudit: { select: { title: true } } } });
      if (!found) return refuse("not-found");
      if (found.preparedById === actor.id) refuse("forbidden", OWN_WORKPAPER_REFUSAL);
      if (decision === "RETURNED" && (reason === null || reason.trim() === "")) refuse("conflict", "A reason is required.");
      const claimed = await tx.workpaper.updateMany({
        where: { id, status: "SUBMITTED", preparedById: { not: actor.id } },
        data: { status: decision, updatedAt: now },
      });
      if (claimed.count === 0) refuse("conflict", NOT_AWAITING_REFUSAL);
      const revision = await tx.workpaperRevision.findFirst({ where: { workpaperId: id, decision: null }, orderBy: { number: "desc" }, select: { id: true, number: true } });
      if (!revision) refuse("conflict", NOT_AWAITING_REFUSAL);
      // The decision is on the revision the reviewer read; if a newer one was sent since, refuse (rolling the claim back).
      if (revision!.number !== revisionNumber) refuse("conflict", STALE_REVISION_REFUSAL);
      const decided = await tx.workpaperRevision.updateMany({
        where: { id: revision!.id, decision: null, submittedById: { not: actor.id } },
        data: { decision, decidedById: actor.id, decidedAt: now, decisionReason: decision === "RETURNED" ? reason!.trim() : null },
      });
      if (decided.count === 0) refuse("conflict", NOT_AWAITING_REFUSAL);
      await logChangeEvent(
        null,
        "WORKPAPER_CHANGED",
        `Internal Audit "${found.internalAudit.title}": Workpaper revision ${revision!.number} ${decision === "SIGNED_OFF" ? "signed off" : "returned"}`,
        actor.id,
        tx,
      );
      return { number: revision!.number };
    }),
  );
}
