import { Prisma, type AuditFrequency, type InternalAuditStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logChangeEvent, SYSTEM_ACTOR } from "@/lib/change-events";
import { defaultQuestionsForControl, normalizeGuidance, validateQuestionList, type GuidedQuestion } from "@/lib/check-up-rules";
import { InternalAuditError, resolveSystemFilter } from "@/lib/internal-audits";
import { formatCalendarDate, parseCalendarDate } from "@/lib/internal-audit-rules";
import type { SystemFilter } from "@/lib/internal-audit-system-filter";
import {
  AUDIT_FREQUENCY_LABEL,
  DEFAULT_DUE_AFTER_DAYS,
  periodLabel,
  periodStartFor,
  runDueDate,
  runTitle,
  validateRecurringTemplate,
} from "@/lib/recurring-audit-rules";

/**
 * Recurring Internal Audits (#475): reading and writing the templates, and making a run from one. Who may call these is
 * decided by the routes and pages (`internal-audit-rules.ts`); the validity rules are applied here, inside the
 * write's transaction. Every query inside a transaction uses its `tx`. A template's create, change and delete write a
 * Change Event in the same transaction, and so does a run being made (actor "system": the cron makes it).
 */

const SNAPSHOT = { isolationLevel: "RepeatableRead" } as const;
const codeCollator = new Intl.Collator("en", { numeric: true });

export type RecurringTemplateInput = {
  title?: string;
  scopeDescription?: string;
  frequency?: AuditFrequency;
  dueAfterDays?: number;
  includeOrganization?: boolean;
  active?: boolean;
  filter?: SystemFilter;
  /** The Controls. A Control without `questions` keeps the questions it has, or starts with its Audit Questions (as in a draft). */
  controls?: { controlId: string; questions?: { text: string; guidance?: string | null }[] }[];
};

export type RecurringTemplate = {
  id: string;
  title: string;
  scopeDescription: string;
  frequency: AuditFrequency;
  dueAfterDays: number;
  includeOrganization: boolean;
  active: boolean;
  filter: SystemFilter;
  controls: { controlId: string; code: string; title: string; questions: GuidedQuestion[] }[];
  createdBy: { id: string; name: string };
  /** Runs not yet closed (draft or launched): flagged on the template (#475). */
  openRunCount: number;
  /** The run of the calendar period now, if the schedule has made it. */
  currentRun: { id: string; title: string; status: InternalAuditStatus } | null;
  currentPeriod: string;
  /** The newest run by period. */
  lastRun: { id: string; title: string; status: InternalAuditStatus; period: string } | null;
};

const filterOf = (row: { filterFrameworkId: string | null; filterFacetId: string | null; filterBusinessUnitId: string | null; filterStatus: SystemFilter["status"] | null }): SystemFilter => ({
  ...(row.filterFrameworkId && { frameworkId: row.filterFrameworkId }),
  ...(row.filterFacetId && { deploymentFacetId: row.filterFacetId }),
  ...(row.filterBusinessUnitId && { businessUnitId: row.filterBusinessUnitId }),
  ...(row.filterStatus && { status: row.filterStatus }),
});

const TEMPLATE_INCLUDE = {
  createdBy: { select: { id: true, name: true } },
  controls: {
    select: {
      controlId: true,
      control: { select: { code: true, title: true } },
      questions: { orderBy: { position: "asc" }, select: { text: true, guidance: true } },
    },
  },
} satisfies Prisma.RecurringInternalAuditInclude;

/** Every template, with its open-run flag, read in one snapshot. Title order. */
export async function listRecurringTemplates(now = new Date()): Promise<RecurringTemplate[]> {
  return prisma.$transaction((tx) => readRecurringTemplates(tx, undefined, now), SNAPSHOT);
}

export async function getRecurringTemplate(id: string, now = new Date()): Promise<RecurringTemplate | null> {
  return prisma.$transaction(async (tx) => (await readRecurringTemplates(tx, id, now))[0] ?? null, SNAPSHOT);
}

async function readRecurringTemplates(tx: Prisma.TransactionClient, id: string | undefined, now: Date): Promise<RecurringTemplate[]> {
  const rows = await tx.recurringInternalAudit.findMany({ where: id ? { id } : {}, include: TEMPLATE_INCLUDE, orderBy: [{ title: "asc" }, { id: "asc" }] });
  const runs = await tx.internalAudit.findMany({
    where: { recurringTemplateId: { in: rows.map((row) => row.id) } },
    select: { id: true, title: true, status: true, periodStart: true, recurringTemplateId: true },
    orderBy: [{ periodStart: "desc" }, { id: "desc" }],
  });
  return rows.map((row) => {
    const mine = runs.filter((run) => run.recurringTemplateId === row.id);
    const current = periodStartFor(row.frequency, now);
    const currentRun = mine.find((run) => run.periodStart?.getTime() === current.getTime());
    const last = mine[0];
    return {
      id: row.id,
      title: row.title,
      scopeDescription: row.scopeDescription,
      frequency: row.frequency,
      dueAfterDays: row.dueAfterDays,
      includeOrganization: row.includeOrganization,
      active: row.active,
      filter: filterOf(row),
      controls: row.controls
        .map((c) => ({ controlId: c.controlId, code: c.control.code, title: c.control.title, questions: c.questions }))
        .sort((a, b) => codeCollator.compare(a.code, b.code)),
      createdBy: row.createdBy,
      openRunCount: mine.filter((run) => run.status !== "CLOSED").length,
      currentRun: currentRun ? { id: currentRun.id, title: currentRun.title, status: currentRun.status } : null,
      currentPeriod: periodLabel(row.frequency, current),
      lastRun: last && last.periodStart ? { id: last.id, title: last.title, status: last.status, period: periodLabel(row.frequency, last.periodStart) } : null,
    };
  });
}

async function lockTemplate(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "RecurringInternalAudit" WHERE id = ${id} FOR UPDATE`;
}

function refuse(problems: string[]): never {
  throw new InternalAuditError(400, problems.join("; "), problems);
}

async function requireFilterTargets(tx: Prisma.TransactionClient, filter: SystemFilter) {
  if (filter.frameworkId && !(await tx.framework.findFirst({ where: { id: filter.frameworkId, status: "PUBLISHED" }, select: { id: true } }))) {
    throw new InternalAuditError(400, "That Framework doesn't exist");
  }
  if (filter.deploymentFacetId && !(await tx.deploymentFacet.findUnique({ where: { id: filter.deploymentFacetId }, select: { id: true } }))) {
    throw new InternalAuditError(400, "That Deployment Facet doesn't exist");
  }
  if (filter.businessUnitId && !(await tx.businessUnit.findUnique({ where: { id: filter.businessUnitId }, select: { id: true } }))) {
    throw new InternalAuditError(400, "That Business Unit doesn't exist");
  }
}

function checkQuestions(controls: NonNullable<RecurringTemplateInput["controls"]>) {
  for (const control of controls) {
    if (!control.questions) continue;
    const problems = validateQuestionList(
      control.questions.map((q) => q.text),
      control.questions.map((q) => q.guidance),
    );
    if (problems.length > 0) refuse(problems);
  }
}

/** Writes `questions` as the template Control's list (positions 1, 2, 3...), replacing what it had. */
async function writeQuestions(tx: Prisma.TransactionClient, templateControlId: string, questions: { text: string; guidance?: string | null }[]) {
  await tx.recurringInternalAuditQuestion.deleteMany({ where: { templateControlId } });
  await tx.recurringInternalAuditQuestion.createMany({
    data: questions.map((q, index) => ({ templateControlId, position: index + 1, text: q.text.trim(), guidance: normalizeGuidance(q.guidance) })),
  });
}

async function startingQuestions(tx: Prisma.TransactionClient, controlId: string): Promise<GuidedQuestion[]> {
  const control = await tx.control.findUnique({
    where: { id: controlId },
    select: { question: true, auditQuestions: { orderBy: { position: "asc" }, select: { text: true, guidance: true } } },
  });
  return defaultQuestionsForControl(control?.auditQuestions, control?.question);
}

const unique = <T,>(items: T[]) => [...new Set(items)];

/** Creates a template for `actorId` (an Internal Auditor), or throws an `InternalAuditError` (400). */
export async function createRecurringTemplate(input: RecurringTemplateInput, actorId: string): Promise<string> {
  const controls = (input.controls ?? []).filter((c, index, all) => all.findIndex((other) => other.controlId === c.controlId) === index);
  const problems = validateRecurringTemplate({ title: input.title ?? "", controlIds: controls.map((c) => c.controlId), dueAfterDays: input.dueAfterDays ?? DEFAULT_DUE_AFTER_DAYS });
  if (!input.frequency) problems.push("A frequency is required");
  if (problems.length > 0) refuse(problems);
  checkQuestions(controls);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.control.count({ where: { id: { in: controls.map((c) => c.controlId) } } });
    if (existing !== controls.length) throw new InternalAuditError(400, "One or more of the Controls don't exist");
    const filter = input.filter ?? {};
    await requireFilterTargets(tx, filter);
    const created = await tx.recurringInternalAudit.create({
      data: {
        title: input.title!.trim(),
        scopeDescription: (input.scopeDescription ?? "").trim(),
        frequency: input.frequency!,
        dueAfterDays: input.dueAfterDays ?? DEFAULT_DUE_AFTER_DAYS,
        includeOrganization: input.includeOrganization ?? false,
        active: input.active ?? true,
        filterFrameworkId: filter.frameworkId ?? null,
        filterFacetId: filter.deploymentFacetId ?? null,
        filterBusinessUnitId: filter.businessUnitId ?? null,
        filterStatus: filter.status ?? null,
        createdById: actorId,
        controls: { create: controls.map((c) => ({ controlId: c.controlId })) },
      },
      select: { id: true, title: true, controls: { select: { id: true, controlId: true } } },
    });
    for (const row of created.controls) {
      const given = controls.find((c) => c.controlId === row.controlId)?.questions;
      await writeQuestions(tx, row.id, given ?? (await startingQuestions(tx, row.controlId)));
    }
    await logChangeEvent(
      null,
      "RECURRING_AUDIT_TEMPLATE_CHANGED",
      `Created the Recurring Internal Audit "${created.title}" (${AUDIT_FREQUENCY_LABEL[input.frequency!].toLowerCase()}, ${controls.length} ${controls.length === 1 ? "Control" : "Controls"})`,
      actorId,
      tx,
    );
    return created.id;
  });
}

/**
 * Edits a template: a field that is absent is left alone; `controls`, when present, replaces the set (a Control that stays keeps its
 * questions unless new ones are given). Runs already made are never touched: they hold their own copy. 404 if missing.
 */
export async function updateRecurringTemplate(id: string, input: RecurringTemplateInput, actorId: string): Promise<void> {
  if (input.controls) checkQuestions(input.controls);
  await prisma.$transaction(async (tx) => {
    await lockTemplate(tx, id);
    const current = await tx.recurringInternalAudit.findUnique({ where: { id }, include: TEMPLATE_INCLUDE });
    if (!current) throw new InternalAuditError(404, "Recurring Internal Audit not found");

    const controls = input.controls ? input.controls.filter((c, index, all) => all.findIndex((other) => other.controlId === c.controlId) === index) : undefined;
    const next = {
      title: input.title ?? current.title,
      dueAfterDays: input.dueAfterDays ?? current.dueAfterDays,
      controlIds: controls ? controls.map((c) => c.controlId) : current.controls.map((c) => c.controlId),
    };
    const problems = validateRecurringTemplate(next);
    if (problems.length > 0) refuse(problems);
    if (controls) {
      const existing = await tx.control.count({ where: { id: { in: next.controlIds } } });
      if (existing !== next.controlIds.length) throw new InternalAuditError(400, "One or more of the Controls don't exist");
    }
    const filter = input.filter ?? filterOf(current);
    if (input.filter) await requireFilterTargets(tx, filter);

    const changed: string[] = [];
    if (next.title.trim() !== current.title) changed.push("title");
    if (input.scopeDescription !== undefined && input.scopeDescription.trim() !== current.scopeDescription) changed.push("scope");
    if (input.frequency && input.frequency !== current.frequency) changed.push(`frequency to ${AUDIT_FREQUENCY_LABEL[input.frequency].toLowerCase()}`);
    if (next.dueAfterDays !== current.dueAfterDays) changed.push("due date rule");
    if (input.includeOrganization !== undefined && input.includeOrganization !== current.includeOrganization) changed.push("Organization");
    if (input.filter && JSON.stringify(filter) !== JSON.stringify(filterOf(current))) changed.push("System filter");

    await tx.recurringInternalAudit.update({
      where: { id },
      data: {
        title: next.title.trim(),
        scopeDescription: input.scopeDescription === undefined ? undefined : input.scopeDescription.trim(),
        frequency: input.frequency,
        dueAfterDays: next.dueAfterDays,
        includeOrganization: input.includeOrganization,
        active: input.active,
        ...(input.filter && {
          filterFrameworkId: filter.frameworkId ?? null,
          filterFacetId: filter.deploymentFacetId ?? null,
          filterBusinessUnitId: filter.businessUnitId ?? null,
          filterStatus: filter.status ?? null,
        }),
      },
    });

    if (controls) {
      const kept = new Map(current.controls.map((c) => [c.controlId, c]));
      const wanted = new Set(next.controlIds);
      const removed = current.controls.filter((c) => !wanted.has(c.controlId));
      await tx.recurringInternalAuditControl.deleteMany({ where: { templateId: id, controlId: { notIn: next.controlIds } } });
      if (removed.length > 0 || controls.some((c) => !kept.has(c.controlId))) changed.push("Controls");
      for (const control of controls) {
        const had = kept.get(control.controlId);
        if (!had) {
          const row = await tx.recurringInternalAuditControl.create({ data: { templateId: id, controlId: control.controlId }, select: { id: true } });
          await writeQuestions(tx, row.id, control.questions ?? (await startingQuestions(tx, control.controlId)));
        } else if (control.questions) {
          const row = await tx.recurringInternalAuditControl.findUniqueOrThrow({ where: { templateId_controlId: { templateId: id, controlId: control.controlId } }, select: { id: true } });
          const same = control.questions.length === had.questions.length && control.questions.every((q, i) => q.text.trim() === had.questions[i].text && normalizeGuidance(q.guidance) === had.questions[i].guidance);
          if (!same) {
            await writeQuestions(tx, row.id, control.questions);
            changed.push(`questions for ${had.control.code}`);
          }
        }
      }
    }
    if (input.active !== undefined && input.active !== current.active) changed.unshift(input.active ? "resumed it" : "paused it");
    if (changed.length > 0) {
      await logChangeEvent(null, "RECURRING_AUDIT_TEMPLATE_CHANGED", `Changed the Recurring Internal Audit "${current.title}": ${unique(changed).join(", ")}`, actorId, tx);
    }
  });
}

/** Deletes a template. Its runs stay, as ordinary Internal Audits. 404 if missing. */
export async function deleteRecurringTemplate(id: string, actorId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockTemplate(tx, id);
    const current = await tx.recurringInternalAudit.findUnique({ where: { id }, select: { title: true, _count: { select: { runs: true } } } });
    if (!current) throw new InternalAuditError(404, "Recurring Internal Audit not found");
    await tx.recurringInternalAudit.delete({ where: { id } });
    await logChangeEvent(
      null,
      "RECURRING_AUDIT_TEMPLATE_CHANGED",
      `Deleted the Recurring Internal Audit "${current.title}" (its ${current._count.runs} ${current._count.runs === 1 ? "run stays" : "runs stay"} as ordinary Internal Audits)`,
      actorId,
      tx,
    );
  });
}

export type RunOutcome =
  | { outcome: "created"; internalAuditId: string }
  | { outcome: "exists" }
  | { outcome: "skipped"; reason: "paused" | "no-controls" | "no-systems" | "missing" };

/**
 * Makes the run of `templateId` for the calendar period of `now`, if there is none: a draft Internal Audit with the template's
 * Controls and a copy of its questions, the Systems the filter matches now, and a due date. The template's row is locked, and
 * the (template, period) pair is unique, so two runs of this function (a cron fired twice, or two at once) make one run.
 * Nothing is launched. A template that would make an invalid audit (no Control left, or no System and no Organization) is
 * skipped, and tried again at the next call.
 */
export async function createRunInTransaction(tx: Prisma.TransactionClient, templateId: string, now: Date): Promise<RunOutcome> {
  await lockTemplate(tx, templateId);
  const template = await tx.recurringInternalAudit.findUnique({ where: { id: templateId }, include: TEMPLATE_INCLUDE });
  if (!template) return { outcome: "skipped", reason: "missing" };
  if (!template.active) return { outcome: "skipped", reason: "paused" };
  const periodStart = periodStartFor(template.frequency, now);
  const existing = await tx.internalAudit.findFirst({ where: { recurringTemplateId: templateId, periodStart }, select: { id: true } });
  if (existing) return { outcome: "exists" };
  if (template.controls.length === 0) return { outcome: "skipped", reason: "no-controls" };

  const systems = await resolveSystemFilter(filterOf(template), tx);
  if (systems.length === 0 && !template.includeOrganization) return { outcome: "skipped", reason: "no-systems" };

  const title = runTitle(template.title, template.frequency, periodStart);
  const audit = await tx.internalAudit.create({
    data: {
      title,
      scopeDescription: template.scopeDescription,
      dueDate: parseCalendarDate(runDueDate(now, template.dueAfterDays))!,
      includeOrganization: template.includeOrganization,
      createdById: template.createdById,
      recurringTemplateId: template.id,
      periodStart,
      frequency: template.frequency,
      controls: { create: template.controls.map((c) => ({ controlId: c.controlId })) },
      systems: { create: systems.map((system) => ({ systemId: system.id })) },
    },
    select: { id: true, controls: { select: { id: true, controlId: true } } },
  });
  const questions = template.controls.flatMap((c) => {
    const row = audit.controls.find((r) => r.controlId === c.controlId);
    return row ? c.questions.map((q, index) => ({ internalAuditControlId: row.id, position: index + 1, text: q.text, guidance: q.guidance })) : [];
  });
  await tx.internalAuditQuestion.createMany({ data: questions });
  await logChangeEvent(
    null,
    "RECURRING_AUDIT_RUN_CREATED",
    `Made the draft Internal Audit "${title}" from the Recurring Internal Audit "${template.title}" (${periodLabel(template.frequency, periodStart)}, due ${formatCalendarDate(parseCalendarDate(runDueDate(now, template.dueAfterDays))!)}, ${systems.length} ${systems.length === 1 ? "System" : "Systems"})`,
    SYSTEM_ACTOR,
    tx,
  );
  return { outcome: "created", internalAuditId: audit.id };
}

export type RecurringRunSummary = { templates: number; created: number; existing: number; skipped: number; failed: number };

/**
 * The daily job (#475): for every active template, make this period's run if it is not there yet. Each template runs in its own
 * transaction, so one that fails (a Framework it filters on is gone) is counted and logged and the others still run. Safe to
 * call twice, or concurrently.
 */
export async function createDueRecurringRuns(now = new Date(), options: { createdByIds?: string[] } = {}): Promise<RecurringRunSummary> {
  // `createdByIds` narrows the job to those creators' templates: the cron passes nothing; tests that share a database use it.
  const templates = await prisma.recurringInternalAudit.findMany({
    where: { active: true, ...(options.createdByIds && { createdById: { in: options.createdByIds } }) }, select: { id: true },
    orderBy: { id: "asc" },
  });
  const summary: RecurringRunSummary = { templates: templates.length, created: 0, existing: 0, skipped: 0, failed: 0 };
  for (const { id } of templates) {
    try {
      const result = await prisma.$transaction((tx) => createRunInTransaction(tx, id, now));
      if (result.outcome === "created") summary.created += 1;
      else if (result.outcome === "exists") summary.existing += 1;
      else summary.skipped += 1;
    } catch (error) {
      // A concurrent call won the (template, period) race: the run exists, which is the goal.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") summary.existing += 1;
      else {
        summary.failed += 1;
        console.error("recurring internal audit run failed", id, error);
      }
    }
  }
  return summary;
}
