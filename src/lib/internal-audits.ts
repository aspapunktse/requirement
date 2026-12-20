import type { ControlApplicability, InternalAuditStatus, OnboardingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { applyFirstQuestion, defaultQuestionsForControl, MAX_QUESTION_LENGTH, type GuidedQuestion } from "@/lib/check-up-rules";
import {
  dueDateRefusal,
  formatCalendarDate,
  internalAuditEditRefusal,
  parseCalendarDate,
  validateInternalAudit,
} from "@/lib/internal-audit-rules";
import { matchesSystemFilter, type SystemFilter } from "@/lib/internal-audit-system-filter";
import { loadOpenRuns, recurringRunInfo, type RecurringRunInfo } from "@/lib/recurring-audit-flags";
import { EFFECTIVE_SCOPE_SELECT, withEffectiveScope } from "@/lib/effective-framework-scope";
import { VENDOR_NAME_SELECT, effectiveVendorName } from "@/lib/vendor-rules";

/**
 * Reading and writing Internal Audits (PRD 0001 F-IA.1, #152). Who may call these is
 * decided by the routes and pages (`internal-audit-rules.ts`); the validity rules and the
 * draft-only rule are applied here, inside the write's transaction, so no caller can skip
 * them. No Change Event is written: drafting an audit isn't a compliance-relevant change.
 * Dates leave as "YYYY-MM-DD" / ISO strings so a result can be passed to a client component.
 */

export type InternalAuditSummary = {
  id: string;
  title: string;
  dueDate: string;
  status: InternalAuditStatus;
  includeOrganization: boolean;
  controlCount: number;
  systemCount: number;
  createdBy: { id: string; name: string };
};

export type InternalAuditDetail = {
  id: string;
  title: string;
  scopeDescription: string;
  dueDate: string;
  status: InternalAuditStatus;
  includeOrganization: boolean;
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  /** Set once launched (#154). */
  launchedAt: string | null;
  launchedBy: { id: string; name: string } | null;
  /** Set once closed (#158). */
  closedAt: string | null;
  closedBy: { id: string; name: string } | null;
  /** Set when the audit is a run of a Recurring Internal Audit (#475), with the flag for an earlier run still open. */
  recurring: RecurringRunInfo | null;
  /**
   * `questions`: the draft's questions for the Control, in order (empty once launched: each Check-up has its own copy);
   * `guidance` is each one's optional guidance note (#405), the same length and order as `questions`.
   */
  controls: { id: string; code: string; title: string; applicability: ControlApplicability; questions: string[]; guidance: (string | null)[] }[];
  systems: { id: string; name: string; status: OnboardingStatus }[];
};

export type ControlChoice = { id: string; code: string; title: string; applicability: ControlApplicability };
export type SystemChoice = { id: string; name: string; vendor: string | null; status: OnboardingStatus };

// Control codes sort numerically (A.5.2 before A.5.10), as elsewhere in the app (the Statement of Applicability).
const codeCollator = new Intl.Collator("en", { numeric: true });
const byCode = (a: { code: string }, b: { code: string }) => codeCollator.compare(a.code, b.code);

/** A refusal with the HTTP status the route answers with. */
export class InternalAuditError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
    readonly problems: string[] = [message],
  ) {
    super(message);
  }
}

// A reader that fetches rows and then their Controls or Systems must see one snapshot: a
// Control deleted between the statements would otherwise leave a join row pointing nowhere
// and Prisma throws on the missing required relation (see the supervised-workflow gotchas).
const SNAPSHOT = { isolationLevel: "RepeatableRead" } as const;

/** Every Internal Audit, soonest due date first, with its Control and System counts. */
export async function listInternalAudits(): Promise<InternalAuditSummary[]> {
  return prisma.$transaction(async (tx) => {
    const audits = await tx.internalAudit.findMany({
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        dueDate: true,
        status: true,
        includeOrganization: true,
        createdBy: { select: { id: true, name: true } },
        _count: { select: { controls: true, systems: true } },
      },
    });
    return audits.map((audit) => ({
      id: audit.id,
      title: audit.title,
      dueDate: formatCalendarDate(audit.dueDate),
      status: audit.status,
      includeOrganization: audit.includeOrganization,
      controlCount: audit._count.controls,
      systemCount: audit._count.systems,
      createdBy: audit.createdBy,
    }));
  }, SNAPSHOT);
}

/** One Internal Audit with its target Controls and selected Systems, or null. */
export async function getInternalAudit(id: string): Promise<InternalAuditDetail | null> {
  return prisma.$transaction((tx) => readInternalAudit(tx, id), SNAPSHOT);
}

/** `getInternalAudit` on the caller's transaction client, for a loader that reads more in the same snapshot (#399). */
export async function readInternalAudit(tx: Prisma.TransactionClient, id: string): Promise<InternalAuditDetail | null> {
  const audit = await tx.internalAudit.findUnique({
    where: { id },
    include: {
      createdBy: { select: { id: true, name: true } },
      launchedBy: { select: { id: true, name: true } },
      closedBy: { select: { id: true, name: true } },
      recurringTemplate: { select: { title: true } },
    },
  });
  if (!audit) return null;
  const openRuns = audit.recurringTemplateId ? await loadOpenRuns(tx, [audit.recurringTemplateId]) : [];
  const [controlRows, systemRows] = await Promise.all([
    tx.internalAuditControl.findMany({
      where: { internalAuditId: id },
      select: { controlId: true, questions: { orderBy: { position: "asc" }, select: { text: true, guidance: true } } },
    }),
    tx.internalAuditSystem.findMany({ where: { internalAuditId: id }, select: { systemId: true } }),
  ]);
  const [controls, systems] = await Promise.all([
    tx.control.findMany({
      where: { id: { in: controlRows.map((row) => row.controlId) } },
      select: { id: true, code: true, title: true, applicability: true },
    }),
    tx.system.findMany({
      where: { id: { in: systemRows.map((row) => row.systemId) } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true },
    }),
  ]);
  const questionsByControlId = new Map(controlRows.map((row) => [row.controlId, row.questions]));
  return {
    id: audit.id,
    title: audit.title,
    scopeDescription: audit.scopeDescription,
    dueDate: formatCalendarDate(audit.dueDate),
    status: audit.status,
    includeOrganization: audit.includeOrganization,
    createdBy: audit.createdBy,
    createdAt: audit.createdAt.toISOString(),
    updatedAt: audit.updatedAt.toISOString(),
    launchedAt: audit.launchedAt?.toISOString() ?? null,
    launchedBy: audit.launchedBy,
    closedAt: audit.closedAt?.toISOString() ?? null,
    closedBy: audit.closedBy,
    recurring: recurringRunInfo(audit, openRuns),
    controls: controls.sort(byCode).map((control) => {
      const questions = questionsByControlId.get(control.id) ?? [];
      return { ...control, questions: questions.map((q) => q.text), guidance: questions.map((q) => q.guidance) };
    }),
    systems,
  };
}

/** Every Control and every System (any status) the Internal Auditor can pick for an audit. */
export async function listAuditChoices(): Promise<{ controls: ControlChoice[]; systems: SystemChoice[] }> {
  const [controls, systems] = await Promise.all([
    prisma.control.findMany({
      select: { id: true, code: true, title: true, applicability: true },
    }),
    prisma.system.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, vendor: true, ...VENDOR_NAME_SELECT, status: true },
    }),
  ]);
  return {
    controls: controls.sort(byCode),
    systems: systems.map((system) => ({ id: system.id, name: system.name, vendor: effectiveVendorName(system), status: system.status })),
  };
}

export type SystemFilterOptions = {
  /** Published Frameworks only: a Draft Framework is not visible to the Internal Auditor, so it is never offered. */
  frameworks: { id: string; name: string; version: string }[];
  deploymentFacets: { id: string; name: string }[];
  businessUnits: { id: string; name: string }[];
};

/** The choices for the "Select Systems by filter" panel. */
export async function listSystemFilterOptions(): Promise<SystemFilterOptions> {
  const [frameworks, deploymentFacets, businessUnits] = await Promise.all([
    prisma.framework.findMany({
      where: { status: "PUBLISHED" },
      orderBy: [{ name: "asc" }, { version: "asc" }],
      select: { id: true, name: true, version: true },
    }),
    prisma.deploymentFacet.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.businessUnit.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { frameworks, deploymentFacets, businessUnits };
}

export type SystemFilterMatch = SystemChoice & { deploymentFacets: string[]; businessUnits: string[] };

/**
 * The Systems (any status) matching `filter`, by name, resolved now. Nothing is stored: the form adds
 * the result to the draft's picked Systems, and the audit keeps only those. Loads every System once and
 * applies the pure rule (`matchesSystemFilter`), so there is no second, database-side definition to keep
 * in step. Pass a transaction client as `client` to read inside the caller's transaction (the schedule's run creation does, #475). A Framework that doesn't exist or is a Draft is refused with the same 400, so the response
 * doesn't reveal a Draft Framework.
 */
export async function resolveSystemFilter(
  filter: SystemFilter,
  client: Pick<Prisma.TransactionClient, "framework" | "system"> = prisma,
): Promise<SystemFilterMatch[]> {
  const framework = filter.frameworkId
    ? await client.framework.findFirst({
        where: { id: filter.frameworkId, status: "PUBLISHED" },
        select: { id: true, status: true, isBase: true },
      })
    : null;
  if (filter.frameworkId && !framework) throw new InternalAuditError(400, "That Framework doesn't exist");

  const systems = (await client.system.findMany({
    // Closed Systems (rejected at OG3, #330) are left out: no Check-up is launched for them.
    where: { evaluationClosedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      vendor: true,
      ...VENDOR_NAME_SELECT,
      status: true,
      deploymentFacets: { select: { id: true, name: true } },
      businessUnits: { select: { id: true, name: true } },
      ...EFFECTIVE_SCOPE_SELECT,
    },
  })).map(withEffectiveScope);
  return systems
    .filter((system) => matchesSystemFilter(filter, system, framework))
    .map((system) => ({
      id: system.id,
      name: system.name,
      vendor: effectiveVendorName(system),
      status: system.status,
      deploymentFacets: system.deploymentFacets.map((facet) => facet.name),
      businessUnits: system.businessUnits.map((unit) => unit.name),
    }));
}

export type InternalAuditInput = {
  title?: string;
  scopeDescription?: string;
  dueDate?: string | null;
  includeOrganization?: boolean;
  controlIds?: string[];
  systemIds?: string[];
  /**
   * The audit planner's one question per Control (#393), by Control id: saved as that Control's first
   * question (a new Control's instead of its default copy; a Control the draft already has gets its first
   * question replaced, the others kept). Blank removes the first question. Ids that are not targets are ignored.
   */
  firstQuestions?: Record<string, string>;
};

const unique = (ids: string[]) => [...new Set(ids)];

/**
 * Gives each of `controlIds`, newly a target of draft `internalAuditId`, its starting question
 * list: a copy of the Control's Audit Questions as they are now (#404) or, when it has none, its
 * Self-Assessment Question (#154). It is a copy, taken once: the draft's questions do not follow later
 * edits to the Control. A Control with neither starts with none, and must be given one before launch.
 */
async function seedDefaultQuestions(
  tx: Prisma.TransactionClient,
  internalAuditId: string,
  controlIds: string[],
  firstQuestions: Record<string, string> = {},
) {
  if (controlIds.length === 0) return;
  const [rows, controls] = await Promise.all([
    tx.internalAuditControl.findMany({ where: { internalAuditId, controlId: { in: controlIds } }, select: { id: true, controlId: true } }),
    tx.control.findMany({
      where: { id: { in: controlIds } },
      select: { id: true, question: true, auditQuestions: { orderBy: { position: "asc" }, select: { text: true, guidance: true } } },
    }),
  ]);
  const controlById = new Map(controls.map((control) => [control.id, control]));
  await tx.internalAuditQuestion.createMany({
    data: rows.flatMap((row) =>
      applyFirstQuestion(
        defaultQuestionsForControl(controlById.get(row.controlId)?.auditQuestions, controlById.get(row.controlId)?.question),
        firstQuestions[row.controlId],
      ).map(({ text, guidance }, index) => ({
        internalAuditControlId: row.id,
        position: index + 1,
        text,
        guidance,
      })),
    ),
  });
}

/**
 * Replaces the first question of each of `controlIds`, Controls the draft already had, with the planner's
 * edited one (blank removes it); the later questions stay and the positions stay 1, 2, 3...
 */
async function replaceFirstQuestions(
  tx: Prisma.TransactionClient,
  internalAuditId: string,
  controlIds: string[],
  firstQuestions: Record<string, string>,
) {
  const wanted = controlIds.filter((id) => firstQuestions[id] !== undefined);
  if (wanted.length === 0) return;
  const rows = await tx.internalAuditControl.findMany({
    where: { internalAuditId, controlId: { in: wanted } },
    select: { id: true, controlId: true, questions: { orderBy: { position: "asc" }, select: { text: true, guidance: true } } },
  });
  for (const row of rows) {
    const existing: GuidedQuestion[] = row.questions;
    const next = applyFirstQuestion(existing, firstQuestions[row.controlId]);
    if (next.length === existing.length && next.every((q, index) => q.text === existing[index].text && q.guidance === existing[index].guidance)) continue;
    await tx.internalAuditQuestion.deleteMany({ where: { internalAuditControlId: row.id } });
    await tx.internalAuditQuestion.createMany({
      data: next.map(({ text, guidance }, index) => ({ internalAuditControlId: row.id, position: index + 1, text, guidance })),
    });
  }
}

function refuseLongQuestions(firstQuestions: Record<string, string> | undefined) {
  if (Object.values(firstQuestions ?? {}).some((text) => text.trim().length > MAX_QUESTION_LENGTH)) {
    throw new InternalAuditError(400, `A question can be at most ${MAX_QUESTION_LENGTH} characters`);
  }
}

async function requireExisting(tx: Prisma.TransactionClient, controlIds: string[], systemIds: string[]) {
  const [controls, systems] = await Promise.all([
    tx.control.count({ where: { id: { in: controlIds } } }),
    tx.system.count({ where: { id: { in: systemIds } } }),
  ]);
  if (controls !== controlIds.length) throw new InternalAuditError(400, "One or more of the Controls don't exist");
  if (systems !== systemIds.length) throw new InternalAuditError(400, "One or more of the Systems don't exist");
}

function refuseInvalid(draft: Parameters<typeof validateInternalAudit>[0]) {
  const problems = validateInternalAudit(draft);
  if (problems.length > 0) throw new InternalAuditError(400, problems.join("; "), problems);
}

function refuseDueDate(dueDate: string, now: Date) {
  const refusal = dueDateRefusal(dueDate, now);
  if (refusal) throw new InternalAuditError(400, refusal);
}

/** Creates a draft Internal Audit by `createdById`, or throws an `InternalAuditError` (400). */
export async function createInternalAudit(input: InternalAuditInput, createdById: string, now = new Date()) {
  return prisma.$transaction((tx) => createInternalAuditIn(tx, input, createdById, now));
}

/**
 * `createInternalAudit` in the caller's transaction, so a caller can make the audit and something that points at it (an Audit Plan
 * entry, #638) together. Every query uses `tx`; a refusal throws before anything is written.
 */
export async function createInternalAuditIn(tx: Prisma.TransactionClient, input: InternalAuditInput, createdById: string, now = new Date()) {
  const draft = {
    title: input.title ?? "",
    controlIds: unique(input.controlIds ?? []),
    systemIds: unique(input.systemIds ?? []),
    includeOrganization: input.includeOrganization ?? false,
    dueDate: input.dueDate ?? null,
  };
  refuseInvalid(draft);
  refuseDueDate(draft.dueDate!, now);
  refuseLongQuestions(input.firstQuestions);

  await requireExisting(tx, draft.controlIds, draft.systemIds);
  const audit = await tx.internalAudit.create({
    data: {
      title: draft.title.trim(),
      scopeDescription: (input.scopeDescription ?? "").trim(),
      dueDate: parseCalendarDate(draft.dueDate!)!,
      includeOrganization: draft.includeOrganization,
      createdById,
      controls: { create: draft.controlIds.map((controlId) => ({ controlId })) },
      systems: { create: draft.systemIds.map((systemId) => ({ systemId })) },
    },
    select: { id: true },
  });
  await seedDefaultQuestions(tx, audit.id, draft.controlIds, input.firstQuestions);
  return audit.id;
}

/**
 * Edits a draft. A field that is absent is left alone; `controlIds` / `systemIds`, when
 * present, replace the set (rows for ones that stay are kept, so anything #154 hangs off
 * an audit-Control pair survives an edit). The edited audit must still be valid; the due
 * date is checked for the past only when it changes. 404 if there is no such audit, 409 if
 * it isn't a draft any more.
 */
export async function updateInternalAudit(id: string, input: InternalAuditInput, now = new Date()) {
  await prisma.$transaction(async (tx) => {
    // The row lock comes first, so the `current` read below can't be stale against a concurrent
    // `addSystemsToInternalAudit`, whose added Systems this replace would otherwise delete.
    await lockInternalAudit(tx, id);
    const current = await tx.internalAudit.findUnique({
      where: { id },
      include: { controls: { select: { controlId: true } }, systems: { select: { systemId: true } } },
    });
    if (!current) throw new InternalAuditError(404, "Internal Audit not found");
    const refusal = internalAuditEditRefusal(current.status);
    if (refusal) throw new InternalAuditError(409, refusal);

    const draft = {
      title: input.title ?? current.title,
      controlIds: unique(input.controlIds ?? current.controls.map((row) => row.controlId)),
      systemIds: unique(input.systemIds ?? current.systems.map((row) => row.systemId)),
      includeOrganization: input.includeOrganization ?? current.includeOrganization,
      dueDate: input.dueDate === undefined ? formatCalendarDate(current.dueDate) : input.dueDate,
    };
    refuseInvalid(draft);
    if (draft.dueDate !== formatCalendarDate(current.dueDate)) refuseDueDate(draft.dueDate!, now);
    refuseLongQuestions(input.firstQuestions);
    await requireExisting(tx, draft.controlIds, draft.systemIds);

    // Guarded by the status as well, so an audit launched since the read above is not touched.
    const updated = await tx.internalAudit.updateMany({
      where: { id, status: "DRAFT" },
      data: {
        title: draft.title.trim(),
        scopeDescription: input.scopeDescription === undefined ? undefined : input.scopeDescription.trim(),
        dueDate: parseCalendarDate(draft.dueDate!)!,
        includeOrganization: draft.includeOrganization,
      },
    });
    if (updated.count === 0) throw new InternalAuditError(409, "Only a draft Internal Audit can be edited");

    const keptControls = new Set(current.controls.map((row) => row.controlId));
    await tx.internalAuditControl.deleteMany({ where: { internalAuditId: id, controlId: { notIn: draft.controlIds } } });
    const newControlIds = draft.controlIds.filter((controlId) => !keptControls.has(controlId));
    await tx.internalAuditControl.createMany({
      data: newControlIds.map((controlId) => ({ internalAuditId: id, controlId })),
    });
    await seedDefaultQuestions(tx, id, newControlIds, input.firstQuestions);
    if (input.firstQuestions) await replaceFirstQuestions(tx, id, [...keptControls].filter((controlId) => draft.controlIds.includes(controlId)), input.firstQuestions);
    const keptSystems = new Set(current.systems.map((row) => row.systemId));
    await tx.internalAuditSystem.deleteMany({ where: { internalAuditId: id, systemId: { notIn: draft.systemIds } } });
    await tx.internalAuditSystem.createMany({
      data: draft.systemIds.filter((systemId) => !keptSystems.has(systemId)).map((systemId) => ({ internalAuditId: id, systemId })),
    });
  });
}

/** Takes the audit's row lock until the transaction ends, so writes to one audit's Systems run one after the other. */
async function lockInternalAudit(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "InternalAudit" WHERE id = ${id} FOR UPDATE`;
}

/**
 * Adds `systemIds` to draft `id`'s Systems, keeping the ones it already has (#234; the Systems list's
 * bulk "Add to Internal Audit"). Returns how many were added and how many were already in it. 404 if
 * there is no such audit, 409 if it isn't a draft, 400 if a System doesn't exist. The audit's row is
 * locked first, so an add never races a concurrent replace (`updateInternalAudit`) of the System set.
 */
export async function addSystemsToInternalAudit(id: string, systemIds: string[]) {
  const wanted = unique(systemIds);
  return prisma.$transaction(async (tx) => {
    await lockInternalAudit(tx, id);
    const current = await tx.internalAudit.findUnique({ where: { id }, select: { status: true } });
    if (!current) throw new InternalAuditError(404, "Internal Audit not found");
    const refusal = internalAuditEditRefusal(current.status);
    if (refusal) throw new InternalAuditError(409, refusal);
    // Writing the row (not only locking it) makes a launch whose snapshot predates this add fail with a
    // serialization conflict (P2034, answered 409) instead of launching without the new Systems.
    const touched = await tx.internalAudit.updateMany({ where: { id, status: "DRAFT" }, data: { updatedAt: new Date() } });
    if (touched.count === 0) throw new InternalAuditError(409, "Only a draft Internal Audit can be edited");
    await requireExisting(tx, [], wanted);
    const { count } = await tx.internalAuditSystem.createMany({
      data: wanted.map((systemId) => ({ internalAuditId: id, systemId })),
      skipDuplicates: true,
    });
    return { added: count, skipped: wanted.length - count };
  });
}

/** Deletes a draft (its Control and System rows go with it). 404 if missing, 409 if not a draft. */
export async function deleteInternalAudit(id: string) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.internalAudit.findUnique({ where: { id }, select: { status: true } });
    if (!current) throw new InternalAuditError(404, "Internal Audit not found");
    const refusal = internalAuditEditRefusal(current.status);
    if (refusal) throw new InternalAuditError(409, refusal);
    const deleted = await tx.internalAudit.deleteMany({ where: { id, status: "DRAFT" } });
    if (deleted.count === 0) throw new InternalAuditError(409, "Only a draft Internal Audit can be deleted");
  });
}
