import { Prisma, type RecoveryExerciseResult, type RecoveryExerciseStatus, type RecoveryPlanStatus, type RiskSeverity, type RiskStatus } from "@prisma/client";
import { closedSystemRefusalIn } from "@/lib/system-closed";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { logAutoOpenedRisk } from "@/lib/risk-logged-event";
import { recordRiskStatusChange } from "@/lib/status-history";
import { canEditService, canReadService, SERVICE_INCLUDE, visibleSystemIds, type Actor, type Db, type ServiceRow } from "@/lib/business-services";
import { EXERCISE_RESULT_LABELS, type ExerciseDecisionInput, type ExerciseInput, type PlanCreateInput, type PlanUpdateInput } from "@/lib/business-service-recovery-rules";

/**
 * The recovery plan and Recovery Exercises of a Business Service (#651, slice 2 of #558). Every write and its history row commit in
 * one transaction, every query on `tx`. Nothing here changes a Control Inheritance, Control Assessment, score, staged gate, ATO or
 * Change Review (ADR 0008); the only thing it reaches outside the service is the follow-up Risk of a failed exercise.
 *
 * - **Read:** whoever may read the service (`canReadService`). A System the reader can't see is counted in an exercise, never named.
 * - **Plan:** the service's owner, Risk Owners and Admins (`canEditService`) add and edit a DRAFT version. A Risk Owner or an Admin who
 *   is not the service's owner approves one. An approved version never changes (the API refuses with 409; a trigger backs it). The
 *   current version is the approved one approved last; older approved versions are superseded and stay listed.
 * - **Exercise:** only the service's owner, or an Admin, records one; it is linked to the plan version current at that time. A Risk Owner
 *   or an Admin signs it off or returns it with a reason, never the service's owner and never whoever recorded it. A returned exercise
 *   is edited and resubmitted by the owner (or an Admin). Decisions lock the exercise row and check its state, so of two at once one
 *   wins and the other gets 409.
 * - **Follow-up Risk:** signing off a FAILED exercise opens exactly one Risk on the primary System in the same transaction, with its
 *   Change Event and status history. A unique link from the Risk to the exercise backs "exactly one". PARTLY_PASSED opens none.
 *
 * Refusals are ordered: 404 (may not read), 403 (may not do this), 409 (the state doesn't allow it), 400 (the input).
 */

export const canApprovePlan = (user: Actor, ownerId: string) => (user.role === "ADMIN" || user.role === "RISK_OWNER") && user.id !== ownerId;
export const canRecordExercise = (user: Actor, ownerId: string) => user.role === "ADMIN" || user.id === ownerId;
/** Signing off or returning: a Risk Owner or an Admin who isn't the service's owner and didn't record the exercise. */
export const canDecideExercise = (user: Actor, ownerId: string, recordedById: string, submittedById: string) =>
  (user.role === "ADMIN" || user.role === "RISK_OWNER") && user.id !== ownerId && user.id !== recordedById && user.id !== submittedById;

export type PlanVersionView = {
  id: string;
  number: number;
  link: string;
  summary: string;
  status: RecoveryPlanStatus;
  /** The approved version approved last. */
  current: boolean;
  /** Approved, and a newer version was approved after it. */
  superseded: boolean;
  createdByName: string | null;
  createdAt: string;
  approvedByName: string | null;
  approvedAt: string | null;
  canEdit: boolean;
  canApprove: boolean;
};

export type ExerciseDependencyView = {
  kind: "SYSTEM" | "VENDOR";
  id: string;
  name: string;
  achievedRecoveryTimeHours: number;
  achievedRecoveryPointMinutes: number;
  targetRecoveryTimeHours: number;
  targetRecoveryPointMinutes: number;
};

export type ExerciseView = {
  id: string;
  date: string;
  scenario: string;
  result: RecoveryExerciseResult;
  findings: string | null;
  status: RecoveryExerciseStatus;
  planVersionNumber: number | null;
  recordedByName: string | null;
  createdAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  dependencies: ExerciseDependencyView[];
  hiddenDependencyCount: number;
  followUpRisk: { id: string; title: string; status: RiskStatus; severity: RiskSeverity; systemId: string | null; systemName: string | null } | null;
  canSignOffOrReturn: boolean;
  canResubmit: boolean;
};

/** What the exercise form offers: the dependencies the viewer can see, with the targets to compare with. */
export type ExerciseFormDependency = { kind: "SYSTEM" | "VENDOR"; id: string; name: string; recoveryTimeHours: number; recoveryPointMinutes: number };

export type RecoveryView = {
  serviceId: string;
  serviceName: string;
  planVersions: PlanVersionView[];
  currentPlanNumber: number | null;
  exercises: ExerciseView[];
  canEditPlan: boolean;
  canRecord: boolean;
  /** The service has a primary System, so a failed exercise can be signed off. */
  hasPrimary: boolean;
  formDependencies: ExerciseFormDependency[];
};

type Result<T> = ({ ok: true } & T) | { ok: false; status: 400 | 403 | 404 | 409; error: string };
const refuse = (status: 400 | 403 | 404 | 409, error: string) => ({ ok: false as const, status, error });
const NOT_FOUND = "Business Service not found";
const PLAN_NOT_FOUND = "Recovery plan version not found";
const EXERCISE_NOT_FOUND = "Recovery Exercise not found";
const FAILED_HAS_NO_PRIMARY = "Pick a primary System first: this service has no primary System, so a failed exercise can't be signed off";

const day = (date: Date) => date.toISOString().slice(0, 10);
const shorten = (value: string, max = 120) => (value.length > max ? `${value.slice(0, max)}…` : value);

const EXERCISE_INCLUDE = {
  planVersion: { select: { number: true } },
  dependencies: true,
  followUpRisk: { select: { id: true, title: true, status: true, severity: true, systemId: true, system: { select: { name: true } } } },
} satisfies Prisma.RecoveryExerciseInclude;
type ExerciseRow = Prisma.RecoveryExerciseGetPayload<{ include: typeof EXERCISE_INCLUDE }>;

async function userNames(tx: Db, ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => id !== null))];
  const users = await tx.user.findMany({ where: { id: { in: wanted } }, select: { id: true, name: true } });
  return new Map(users.map((user) => [user.id, user.name]));
}

/** The approved version approved last: its id, or null. Ties (the same millisecond) go to the higher number. */
export const currentPlanId = (versions: { id: string; number: number; status: RecoveryPlanStatus; approvedAt: Date | null }[]) =>
  versions
    .filter((version) => version.status === "APPROVED" && version.approvedAt)
    .sort((a, b) => b.approvedAt!.getTime() - a.approvedAt!.getTime() || b.number - a.number)[0]?.id ?? null;

async function currentPlanVersion(tx: Db, serviceId: string) {
  return tx.recoveryPlanVersion.findFirst({ where: { serviceId, status: "APPROVED" }, orderBy: [{ approvedAt: "desc" }, { number: "desc" }], select: { id: true, number: true } });
}

async function readRecovery(tx: Db, user: Actor, service: ServiceRow): Promise<RecoveryView> {
  const [versions, exercises] = await Promise.all([
    tx.recoveryPlanVersion.findMany({ where: { serviceId: service.id }, orderBy: { number: "desc" } }),
    tx.recoveryExercise.findMany({ where: { serviceId: service.id }, include: EXERCISE_INCLUDE, orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }] }),
  ]);
  const visible = await visibleSystemIds(tx, user, service.systems.map((link) => link.systemId));
  const systemNames = new Map(service.systems.map((link) => [link.systemId, link.system.name]));
  const vendorNames = new Map(service.vendors.map((link) => [link.vendorId, link.vendor.name]));
  const names = await userNames(tx, [...versions.flatMap((version) => [version.createdById, version.approvedById]), ...exercises.flatMap((exercise) => [exercise.recordedById, exercise.decidedById])]);
  const current = currentPlanId(versions);
  const currentApprovedAt = versions.find((version) => version.id === current)?.approvedAt ?? null;
  const canEditPlan = canEditService(user, service.ownerId);
  const canRecord = canRecordExercise(user, service.ownerId);
  const hasPrimary = service.systems.some((link) => link.role === "PRIMARY");
  // The follow-up Risk is named only to a viewer who can see the System it is on.
  const riskSystemIds = exercises.map((exercise) => exercise.followUpRisk?.systemId).filter((id): id is string => !!id);
  const visibleRiskSystems = await visibleSystemIds(tx, user, riskSystemIds);

  const toExercise = (exercise: ExerciseRow): ExerciseView => {
    const shown = exercise.dependencies.filter((entry) => (entry.systemId ? visible.has(entry.systemId) : true));
    const risk = exercise.followUpRisk;
    const riskVisible = risk?.systemId ? visibleRiskSystems.has(risk.systemId) : false;
    return {
      id: exercise.id,
      date: day(exercise.date),
      scenario: exercise.scenario,
      result: exercise.result,
      findings: exercise.findings,
      status: exercise.status,
      planVersionNumber: exercise.planVersion?.number ?? null,
      recordedByName: names.get(exercise.recordedById) ?? null,
      createdAt: exercise.createdAt.toISOString(),
      decidedByName: exercise.decidedById ? (names.get(exercise.decidedById) ?? null) : null,
      decidedAt: exercise.decidedAt?.toISOString() ?? null,
      decisionNote: exercise.decisionNote,
      dependencies: shown
        .map((entry) => ({
          kind: entry.systemId ? ("SYSTEM" as const) : ("VENDOR" as const),
          id: (entry.systemId ?? entry.vendorId)!,
          name: (entry.systemId ? systemNames.get(entry.systemId) : vendorNames.get(entry.vendorId!)) ?? "A dependency removed since",
          achievedRecoveryTimeHours: entry.achievedRecoveryTimeHours,
          achievedRecoveryPointMinutes: entry.achievedRecoveryPointMinutes,
          targetRecoveryTimeHours: entry.targetRecoveryTimeHours,
          targetRecoveryPointMinutes: entry.targetRecoveryPointMinutes,
        }))
        .sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
      hiddenDependencyCount: exercise.dependencies.length - shown.length,
      followUpRisk: risk ? { id: risk.id, title: risk.title, status: risk.status, severity: risk.severity, systemId: riskVisible ? risk.systemId : null, systemName: riskVisible ? (risk.system?.name ?? null) : null } : null,
      canSignOffOrReturn: exercise.status === "SUBMITTED" && canDecideExercise(user, service.ownerId, exercise.recordedById, exercise.submittedById),
      canResubmit: exercise.status === "RETURNED" && canRecord,
    };
  };

  return {
    serviceId: service.id,
    serviceName: service.name,
    planVersions: versions.map((version) => ({
      id: version.id,
      number: version.number,
      link: version.link,
      summary: version.summary,
      status: version.status,
      current: version.id === current,
      superseded: version.status === "APPROVED" && version.id !== current && currentApprovedAt !== null,
      createdByName: names.get(version.createdById) ?? null,
      createdAt: version.createdAt.toISOString(),
      approvedByName: version.approvedById ? (names.get(version.approvedById) ?? null) : null,
      approvedAt: version.approvedAt?.toISOString() ?? null,
      canEdit: version.status === "DRAFT" && canEditPlan,
      canApprove: version.status === "DRAFT" && canApprovePlan(user, service.ownerId),
    })),
    currentPlanNumber: versions.find((version) => version.id === current)?.number ?? null,
    exercises: exercises.map(toExercise),
    canEditPlan,
    canRecord,
    hasPrimary,
    formDependencies: [
      ...service.systems.filter((link) => visible.has(link.systemId)).map((link) => ({ kind: "SYSTEM" as const, id: link.systemId, name: link.system.name, recoveryTimeHours: link.recoveryTimeHours, recoveryPointMinutes: link.recoveryPointMinutes })),
      ...service.vendors.map((link) => ({ kind: "VENDOR" as const, id: link.vendorId, name: link.vendor.name, recoveryTimeHours: link.recoveryTimeHours, recoveryPointMinutes: link.recoveryPointMinutes })),
    ].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
  };
}

/** The plan versions and exercises of one service the viewer may read, or null when it doesn't exist or they may not read it. */
export async function readRecoveryFor(user: Actor, serviceId: string): Promise<RecoveryView | null> {
  return prisma.$transaction(async (tx) => {
    const service = await tx.businessService.findUnique({ where: { id: serviceId }, include: SERVICE_INCLUDE });
    return service && canReadService(user, service) ? readRecovery(tx, user, service) : null;
  }, READ_SNAPSHOT);
}

/** A row lock on one row, by id. Returns whether it exists. */
async function lockRow(tx: Db, table: "BusinessService" | "RecoveryPlanVersion" | "RecoveryExercise", id: string, serviceId?: string): Promise<boolean> {
  const rows =
    table === "BusinessService"
      ? await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "BusinessService" WHERE "id" = ${id} FOR UPDATE`
      : table === "RecoveryPlanVersion"
        ? await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "RecoveryPlanVersion" WHERE "id" = ${id} AND "serviceId" = ${serviceId!} FOR UPDATE`
        : await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "RecoveryExercise" WHERE "id" = ${id} AND "serviceId" = ${serviceId!} FOR UPDATE`;
  return rows.length > 0;
}

async function loadReadable(tx: Db, user: Actor, serviceId: string) {
  const service = await tx.businessService.findUnique({ where: { id: serviceId }, include: SERVICE_INCLUDE });
  return service && canReadService(user, service) ? service : null;
}

const history = (tx: Db, serviceId: string, kind: Prisma.BusinessServiceHistoryUncheckedCreateInput["kind"], detail: string, actorId: string) =>
  tx.businessServiceHistory.create({ data: { serviceId, kind, detail, actorId } });

export type PlanWriteResult = Result<{ recovery: RecoveryView; version: PlanVersionView }>;

/** Adds a DRAFT plan version (the next number). The owner, Risk Owners and Admins; another reader gets 403, anyone else 404. */
export async function createPlanVersion(user: Actor, serviceId: string, input: PlanCreateInput): Promise<PlanWriteResult> {
  return prisma.$transaction(async (tx) => {
    // The service row lock serialises numbering, so two drafts at once get two numbers.
    if (!(await lockRow(tx, "BusinessService", serviceId))) return refuse(404, NOT_FOUND);
    const service = await loadReadable(tx, user, serviceId);
    if (!service) return refuse(404, NOT_FOUND);
    if (!canEditService(user, service.ownerId)) return refuse(403, "Only the owner, a Risk Owner or an Admin can add a recovery plan version");
    const last = await tx.recoveryPlanVersion.aggregate({ where: { serviceId }, _max: { number: true } });
    const created = await tx.recoveryPlanVersion.create({ data: { serviceId, number: (last._max.number ?? 0) + 1, link: input.link, summary: input.summary, createdById: user.id } });
    await history(tx, serviceId, "PLAN_DRAFTED", `Drafted recovery plan version ${created.number}`, user.id);
    const recovery = await readRecovery(tx, user, service);
    return { ok: true as const, recovery, version: recovery.planVersions.find((version) => version.id === created.id)! };
  });
}

/** Edits a DRAFT version. An approved one is refused with 409 and nothing changes. */
export async function updatePlanVersion(user: Actor, serviceId: string, versionId: string, input: PlanUpdateInput): Promise<PlanWriteResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockRow(tx, "RecoveryPlanVersion", versionId, serviceId))) return refuse(404, PLAN_NOT_FOUND);
    const service = await loadReadable(tx, user, serviceId);
    if (!service) return refuse(404, PLAN_NOT_FOUND);
    if (!canEditService(user, service.ownerId)) return refuse(403, "Only the owner, a Risk Owner or an Admin can change a recovery plan version");
    const version = await tx.recoveryPlanVersion.findUniqueOrThrow({ where: { id: versionId } });
    if (version.status !== "DRAFT") return refuse(409, "An approved recovery plan version can't be changed: add a new version instead");
    const link = input.link ?? version.link;
    const summary = input.summary ?? version.summary;
    if (link !== version.link || summary !== version.summary) {
      await tx.recoveryPlanVersion.update({ where: { id: versionId }, data: { link, summary } });
      await history(tx, serviceId, "PLAN_EDITED", `Edited draft recovery plan version ${version.number}`, user.id);
    }
    const recovery = await readRecovery(tx, user, service);
    return { ok: true as const, recovery, version: recovery.planVersions.find((entry) => entry.id === versionId)! };
  });
}

/**
 * Approves a DRAFT version: a Risk Owner or an Admin who is not the service's owner. It becomes the current version and supersedes
 * the one before. Two approvals of the same draft at once: one wins, the other gets 409.
 */
export async function approvePlanVersion(user: Actor, serviceId: string, versionId: string): Promise<PlanWriteResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockRow(tx, "RecoveryPlanVersion", versionId, serviceId))) return refuse(404, PLAN_NOT_FOUND);
    const service = await loadReadable(tx, user, serviceId);
    if (!service) return refuse(404, PLAN_NOT_FOUND);
    if (!canApprovePlan(user, service.ownerId)) return refuse(403, "Only a Risk Owner or an Admin who isn't the service's owner can approve a recovery plan version");
    const version = await tx.recoveryPlanVersion.findUniqueOrThrow({ where: { id: versionId } });
    if (version.status !== "DRAFT") return refuse(409, "This recovery plan version is already approved");
    const before = await currentPlanVersion(tx, serviceId);
    await tx.recoveryPlanVersion.update({ where: { id: versionId }, data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date() } });
    await history(tx, serviceId, "PLAN_APPROVED", `Approved recovery plan version ${version.number}${before ? `, which supersedes version ${before.number}` : ""}`, user.id);
    const recovery = await readRecovery(tx, user, service);
    return { ok: true as const, recovery, version: recovery.planVersions.find((entry) => entry.id === versionId)! };
  });
}

export type ExerciseWriteResult = Result<{ recovery: RecoveryView; exercise: ExerciseView }>;

/**
 * Checks the dependency results against the service: each is a current dependency the editor can see, and every dependency they can
 * see has one. Returns the rows to store (with the targets as they stand now) or the problem.
 */
async function dependencyRows(tx: Db, user: Actor, service: ServiceRow, input: ExerciseInput): Promise<{ rows: Prisma.RecoveryExerciseDependencyCreateManyExerciseInput[] } | { error: string }> {
  const visible = await visibleSystemIds(tx, user, service.systems.map((link) => link.systemId));
  const systems = new Map(service.systems.filter((link) => visible.has(link.systemId)).map((link) => [link.systemId, link]));
  const vendors = new Map(service.vendors.map((link) => [link.vendorId, link]));
  const rows: Prisma.RecoveryExerciseDependencyCreateManyExerciseInput[] = [];
  for (const entry of input.dependencies) {
    const link = entry.systemId ? systems.get(entry.systemId) : vendors.get(entry.vendorId!);
    if (!link) return { error: "A result names something that isn't a dependency of this service" };
    rows.push({
      systemId: entry.systemId ?? null,
      vendorId: entry.vendorId ?? null,
      achievedRecoveryTimeHours: entry.achievedRecoveryTimeHours,
      achievedRecoveryPointMinutes: entry.achievedRecoveryPointMinutes,
      targetRecoveryTimeHours: link.recoveryTimeHours,
      targetRecoveryPointMinutes: link.recoveryPointMinutes,
    });
  }
  if (rows.length !== systems.size + vendors.size) return { error: "Every dependency needs an achieved recovery time and point" };
  return { rows };
}

const exerciseOf = async (tx: Db, user: Actor, service: ServiceRow, id: string) => {
  const recovery = await readRecovery(tx, user, service);
  return { recovery, exercise: recovery.exercises.find((entry) => entry.id === id)! };
};

/**
 * Records an exercise (status Awaiting sign-off), linked to the plan version current now. Only the service's owner, or an Admin. The
 * service row is locked, so the dependencies checked are the ones stored.
 */
export async function recordExercise(user: Actor, serviceId: string, input: ExerciseInput): Promise<ExerciseWriteResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockRow(tx, "BusinessService", serviceId))) return refuse(404, NOT_FOUND);
    const service = await loadReadable(tx, user, serviceId);
    if (!service) return refuse(404, NOT_FOUND);
    if (!canRecordExercise(user, service.ownerId)) return refuse(403, "Only the service's owner or an Admin can record an exercise");
    const checked = await dependencyRows(tx, user, service, input);
    if ("error" in checked) return refuse(400, checked.error);
    const plan = await currentPlanVersion(tx, serviceId);
    const created = await tx.recoveryExercise.create({
      data: {
        serviceId,
        date: new Date(`${input.date}T00:00:00.000Z`),
        scenario: input.scenario,
        result: input.result,
        findings: input.findings || null,
        planVersionId: plan?.id ?? null,
        recordedById: user.id,
        submittedById: user.id,
        dependencies: { createMany: { data: checked.rows } },
      },
      select: { id: true },
    });
    await history(tx, serviceId, "EXERCISE_RECORDED", `Recorded a ${EXERCISE_RESULT_LABELS[input.result].toLowerCase()} exercise dated ${input.date}: ${shorten(input.scenario)}${plan ? ` (plan version ${plan.number})` : " (no approved plan)"}`, user.id);
    return { ok: true as const, ...(await exerciseOf(tx, user, service, created.id)) };
  });
}

/** Edits a RETURNED exercise and resubmits it for sign-off. The owner, or an Admin; any other state is 409. */
export async function resubmitExercise(user: Actor, serviceId: string, exerciseId: string, input: ExerciseInput): Promise<ExerciseWriteResult> {
  return prisma.$transaction(async (tx) => {
    if (!(await lockRow(tx, "RecoveryExercise", exerciseId, serviceId))) return refuse(404, EXERCISE_NOT_FOUND);
    const service = await loadReadable(tx, user, serviceId);
    if (!service) return refuse(404, EXERCISE_NOT_FOUND);
    if (!canRecordExercise(user, service.ownerId)) return refuse(403, "Only the service's owner or an Admin can change an exercise");
    const exercise = await tx.recoveryExercise.findUniqueOrThrow({ where: { id: exerciseId } });
    if (exercise.status !== "RETURNED") return refuse(409, exercise.status === "SIGNED_OFF" ? "A signed-off exercise can't be changed" : "Only a returned exercise can be changed and resubmitted");
    const checked = await dependencyRows(tx, user, service, input);
    if ("error" in checked) return refuse(400, checked.error);
    await tx.recoveryExerciseDependency.deleteMany({ where: { exerciseId } });
    await tx.recoveryExercise.update({
      where: { id: exerciseId },
      data: {
        date: new Date(`${input.date}T00:00:00.000Z`),
        scenario: input.scenario,
        result: input.result,
        findings: input.findings || null,
        status: "SUBMITTED",
        submittedById: user.id,
        decidedById: null,
        decidedAt: null,
        decisionNote: null,
        dependencies: { createMany: { data: checked.rows } },
      },
    });
    await history(tx, serviceId, "EXERCISE_RESUBMITTED", `Resubmitted the ${EXERCISE_RESULT_LABELS[input.result].toLowerCase()} exercise dated ${input.date} for sign-off`, user.id);
    return { ok: true as const, ...(await exerciseOf(tx, user, service, exerciseId)) };
  });
}

/** The Risk a failed exercise opens: names the service and the exercise. */
export function followUpRiskText(input: { serviceId: string; serviceName: string; exerciseDate: string; scenario: string; findings: string }) {
  return {
    title: `Failed recovery exercise: ${input.serviceName}`,
    description: [
      `The recovery exercise of Business Service "${input.serviceName}" dated ${input.exerciseDate} failed and was signed off (/systems/business-services/${input.serviceId}).`,
      `Scenario: ${input.scenario}`,
      `Findings: ${input.findings}`,
    ].join("\n\n"),
  };
}

/**
 * Signs off or returns a submitted exercise. The exercise row is locked first and its state checked, so of two decisions at once one
 * wins and the other gets 409; the owner, anyone who recorded it and anyone but a Risk Owner or an Admin get 403 and nothing changes.
 * Signing off a FAILED exercise opens one Risk on the primary System in this same transaction (409 when there is none, with nothing
 * written); a retry or a second sign-off can't, because the exercise is no longer awaiting one.
 */
export async function decideExercise(user: Actor, serviceId: string, exerciseId: string, input: ExerciseDecisionInput): Promise<ExerciseWriteResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await lockRow(tx, "RecoveryExercise", exerciseId, serviceId))) return refuse(404, EXERCISE_NOT_FOUND);
      const service = await loadReadable(tx, user, serviceId);
      if (!service) return refuse(404, EXERCISE_NOT_FOUND);
      const exercise = await tx.recoveryExercise.findUniqueOrThrow({ where: { id: exerciseId } });
      if (user.id === service.ownerId) return refuse(403, "The service's owner can't sign off or return their own service's exercise");
      if (user.id === exercise.recordedById || user.id === exercise.submittedById) return refuse(403, "Whoever recorded or resubmitted an exercise can't sign it off or return it");
      if (!canDecideExercise(user, service.ownerId, exercise.recordedById, exercise.submittedById)) return refuse(403, "Only a Risk Owner or an Admin can sign off or return an exercise");
      if (exercise.status !== "SUBMITTED") return refuse(409, exercise.status === "SIGNED_OFF" ? "This exercise was already signed off" : "This exercise was already returned and is waiting for its owner");

      const when = day(exercise.date);
      const now = new Date();
      if (input.decision === "RETURN") {
        await tx.recoveryExercise.update({ where: { id: exerciseId }, data: { status: "RETURNED", decidedById: user.id, decidedAt: now, decisionNote: input.note } });
        await history(tx, serviceId, "EXERCISE_RETURNED", `Returned the ${EXERCISE_RESULT_LABELS[exercise.result].toLowerCase()} exercise dated ${when}: ${shorten(input.note ?? "")}`, user.id);
        return { ok: true as const, ...(await exerciseOf(tx, user, service, exerciseId)) };
      }

      let followUp = "";
      if (exercise.result === "FAILED") {
        const primary = service.systems.find((link) => link.role === "PRIMARY");
        if (!primary) return refuse(409, FAILED_HAS_NO_PRIMARY);
        // A closed primary System (Rejected or Not selected, ADR 0015) takes no new Risk; refuse before anything is written.
        const closed = await closedSystemRefusalIn(tx, primary.systemId);
        if (closed) return refuse(409, closed);
        const text = followUpRiskText({ serviceId, serviceName: service.name, exerciseDate: when, scenario: exercise.scenario, findings: exercise.findings ?? "" });
        // The same defaults as a Risk a Nonconformity opens: Medium, Medium, no owner; the Risk Owner adjusts them and assigns one.
        const risk = await tx.risk.create({
          data: { systemId: primary.systemId, recoveryExerciseId: exerciseId, source: "RECOVERY_EXERCISE", title: text.title, description: text.description, severity: "MEDIUM", likelihood: "MEDIUM" },
        });
        await recordRiskStatusChange(tx, { riskId: risk.id, systemId: risk.systemId, from: null, to: risk.status, actorId: user.id });
        await logAutoOpenedRisk(tx, {
          systemId: primary.systemId,
          title: text.title,
          severity: "MEDIUM",
          how: { kind: "recovery-exercise", serviceName: service.name },
          legacyDetail: `Risk "${text.title}" auto-opened (status: OPEN) from a failed recovery exercise`,
        });
        followUp = ", which opened a follow-up Risk on the primary System";
      }
      await tx.recoveryExercise.update({ where: { id: exerciseId }, data: { status: "SIGNED_OFF", decidedById: user.id, decidedAt: now, decisionNote: input.note || null } });
      await history(tx, serviceId, "EXERCISE_SIGNED_OFF", `Signed off the ${EXERCISE_RESULT_LABELS[exercise.result].toLowerCase()} exercise dated ${when}${followUp}${input.note ? `: ${shorten(input.note)}` : ""}`, user.id);
      return { ok: true as const, ...(await exerciseOf(tx, user, service, exerciseId)) };
    });
  } catch (error) {
    // Belt and braces: the lock and the state check already allow one sign-off, so a second Risk can only come from the unique link.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return refuse(409, "This exercise was just signed off by someone else");
    throw error;
  }
}
