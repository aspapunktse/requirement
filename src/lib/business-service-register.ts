import type { RecoveryExerciseResult } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import {
  canEditService,
  readableWhere,
  SERVICE_INCLUDE,
  visibleSystemIds,
  type Actor,
  type BusinessServiceListItem,
} from "@/lib/business-services";
import { canApprovePlan, canDecideExercise, canRecordExercise, currentPlanId } from "@/lib/business-service-recovery";
import { EXERCISE_RESULT_LABELS } from "@/lib/business-service-recovery-rules";
import { summarizeTesting, type TestingSummary } from "@/lib/business-service-register-rules";
import type { RecoveryRoleValue, TierValue } from "@/lib/business-service-rules";

/**
 * What the Business Service register (#652, slice 3 of #558; design proposal A) reads in one snapshot: the services the acting User
 * may read with how well each is tested, the User's tasks, the Systems with a recovery role, and the part of a System's Profile that
 * shows the services depending on it. Every read goes through the existing read rule (`readableWhere`, `canReadService`) and the
 * System visibility rule; a service the reader can't read is neither shown nor counted, and a System they can't see is never named.
 * Nothing here writes, and nothing reaches a Control Assessment, score, staged gate, ATO or Change Review (ADR 0008).
 */

const day = (date: Date) => date.toISOString().slice(0, 10);

export type RegisterItem = BusinessServiceListItem &
  TestingSummary & {
    /** The approved version approved last, or null. */
    currentPlanNumber: number | null;
    hasDraftPlan: boolean;
    /** Follow-up Risks of this service's exercises that are still Open. */
    openFollowUpRisks: number;
    exerciseCount: number;
  };

export type RegisterTaskKind = "SIGN_OFF" | "RETURNED" | "APPROVE_PLAN" | "EXERCISE_NEVER" | "EXERCISE_OVERDUE" | "RETEST";
export type RegisterTask = {
  id: string;
  kind: RegisterTaskKind;
  serviceId: string;
  serviceName: string;
  title: string;
  detail: string;
  /** The section of the service panel the task opens on. */
  section: "plan" | "exercises";
  urgent: boolean;
};

export type SystemRoleRow = { system: { id: string; name: string }; services: { id: string; name: string; role: RecoveryRoleValue }[] };

export type ServiceRegisterData = {
  items: RegisterItem[];
  tasks: RegisterTask[];
  /** The Systems the reader can see that some readable service depends on, with the services and the System's role in each. */
  systemRows: SystemRoleRow[];
  /** Every System the reader can see: what the System view offers to pick. */
  systems: { id: string; name: string }[];
};

export async function loadServiceRegister(user: Actor, now = new Date()): Promise<ServiceRegisterData> {
  const today = day(now);
  return prisma.$transaction(async (tx) => {
    const rows = await tx.businessService.findMany({ where: readableWhere(user), include: SERVICE_INCLUDE, orderBy: [{ name: "asc" }, { id: "asc" }] });
    const serviceIds = rows.map((row) => row.id);
    const [visible, plans, exercises, systems] = await Promise.all([
      visibleSystemIds(tx, user, [...new Set(rows.flatMap((row) => row.systems.map((link) => link.systemId)))]),
      tx.recoveryPlanVersion.findMany({ where: { serviceId: { in: serviceIds } }, select: { id: true, serviceId: true, number: true, status: true, approvedAt: true } }),
      tx.recoveryExercise.findMany({
        where: { serviceId: { in: serviceIds } },
        select: { id: true, serviceId: true, date: true, createdAt: true, result: true, status: true, recordedById: true, submittedById: true, followUpRisk: { select: { status: true } } },
      }),
      tx.system.findMany({ where: await visibleSystemsWhere(user, tx), select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
    ]);

    const items: RegisterItem[] = [];
    const tasks: RegisterTask[] = [];
    const roleRows = new Map<string, SystemRoleRow>();
    for (const row of rows) {
      const shown = row.systems.filter((link) => visible.has(link.systemId));
      const primary = row.systems.find((link) => link.role === "PRIMARY");
      const servicePlans = plans.filter((plan) => plan.serviceId === row.id);
      const serviceExercises = exercises.filter((exercise) => exercise.serviceId === row.id);
      const current = currentPlanId(servicePlans);
      const testing = summarizeTesting(
        serviceExercises.map((exercise) => ({ date: day(exercise.date), createdAt: exercise.createdAt.toISOString(), status: exercise.status, result: exercise.result })),
        today,
      );
      items.push({
        id: row.id,
        name: row.name,
        ownerName: row.owner.name,
        tier: row.tier as TierValue,
        recoveryTimeHours: row.recoveryTimeHours,
        recoveryPointMinutes: row.recoveryPointMinutes,
        systemCount: shown.length,
        hiddenSystemCount: row.systems.length - shown.length,
        vendorCount: row.vendors.length,
        primarySystemName: primary && visible.has(primary.systemId) ? primary.system.name : null,
        hasPrimary: primary !== undefined,
        canEdit: canEditService(user, row.ownerId),
        updatedAt: row.updatedAt.toISOString(),
        ...testing,
        currentPlanNumber: servicePlans.find((plan) => plan.id === current)?.number ?? null,
        hasDraftPlan: servicePlans.some((plan) => plan.status === "DRAFT"),
        openFollowUpRisks: serviceExercises.filter((exercise) => exercise.followUpRisk?.status === "OPEN").length,
        exerciseCount: serviceExercises.length,
      });

      for (const link of shown) {
        const entry = roleRows.get(link.systemId) ?? { system: { id: link.system.id, name: link.system.name }, services: [] };
        entry.services.push({ id: row.id, name: row.name, role: link.role });
        roleRows.set(link.systemId, entry);
      }

      // My tasks: derived on every read from the same state, never stored.
      const isOwner = row.ownerId === user.id;
      for (const exercise of serviceExercises) {
        const when = `${EXERCISE_RESULT_LABELS[exercise.result as RecoveryExerciseResult].toLowerCase()} on ${day(exercise.date)}`;
        if (exercise.status === "SUBMITTED" && canDecideExercise(user, row.ownerId, exercise.recordedById, exercise.submittedById)) {
          tasks.push({ id: `${exercise.id}:sign-off`, kind: "SIGN_OFF", serviceId: row.id, serviceName: row.name, title: `Sign off the exercise of ${row.name}`, detail: `${when}, waiting for a decision`, section: "exercises", urgent: exercise.result === "FAILED" });
        }
        if (exercise.status === "RETURNED" && canRecordExercise(user, row.ownerId)) {
          tasks.push({ id: `${exercise.id}:returned`, kind: "RETURNED", serviceId: row.id, serviceName: row.name, title: `Fix and resubmit the exercise of ${row.name}`, detail: `${when} was returned`, section: "exercises", urgent: true });
        }
      }
      for (const plan of servicePlans) {
        if (plan.status === "DRAFT" && canApprovePlan(user, row.ownerId)) {
          tasks.push({ id: `${plan.id}:approve`, kind: "APPROVE_PLAN", serviceId: row.id, serviceName: row.name, title: `Approve plan version ${plan.number} of ${row.name}`, detail: "A draft waits for an approver who isn't the owner", section: "plan", urgent: false });
        }
      }
      if (isOwner) {
        if (testing.state === "NEVER") tasks.push({ id: `${row.id}:never`, kind: "EXERCISE_NEVER", serviceId: row.id, serviceName: row.name, title: `Exercise ${row.name}`, detail: "The recovery plan has never been tested", section: "exercises", urgent: true });
        else if (testing.state === "OVERDUE") tasks.push({ id: `${row.id}:overdue`, kind: "EXERCISE_OVERDUE", serviceId: row.id, serviceName: row.name, title: `Exercise ${row.name} again`, detail: `Was due ${testing.nextDue}`, section: "exercises", urgent: true });
        else if (testing.state === "FAILED" || testing.state === "PARTLY") tasks.push({ id: `${row.id}:retest`, kind: "RETEST", serviceId: row.id, serviceName: row.name, title: `Re-test ${row.name}`, detail: testing.state === "FAILED" ? "The last exercise failed" : "The last exercise only partly passed", section: "exercises", urgent: true });
      }
    }
    return {
      items,
      tasks: tasks.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.serviceName.localeCompare(b.serviceName) || a.id.localeCompare(b.id)),
      systemRows: [...roleRows.values()].sort((a, b) => a.system.name.localeCompare(b.system.name)),
      systems,
    };
  }, READ_SNAPSHOT);
}

/** One row of a System's Profile: a service that depends on the System, the System's role in it and the last signed-off result. */
export type SystemServiceItem = {
  serviceId: string;
  name: string;
  ownerName: string;
  tier: TierValue;
  /** The System's recovery role and its own targets in this service. */
  role: RecoveryRoleValue;
  recoveryTimeHours: number;
  recoveryPointMinutes: number;
  /** The service's own targets, to compare with. */
  serviceRecoveryTimeHours: number;
  serviceRecoveryPointMinutes: number;
  /** The newest signed-off exercise of the service (date and result), or null. */
  lastSignedOff: { date: string; result: RecoveryExerciseResult } | null;
};

/**
 * The Business Services the reader may read that depend on a System, for its Profile. Null when the System doesn't exist or the
 * reader can't see it (the two look the same). A service the reader may not read is neither listed nor counted.
 */
export async function readSystemBusinessServices(user: Actor, systemId: string): Promise<SystemServiceItem[] | null> {
  return prisma.$transaction(async (tx) => {
    const system = await tx.system.findFirst({ where: { AND: [{ id: systemId }, await visibleSystemsWhere(user, tx)] }, select: { id: true } });
    if (!system) return null;
    const rows = await tx.businessService.findMany({
      where: { AND: [readableWhere(user), { systems: { some: { systemId } } }] },
      include: SERVICE_INCLUDE,
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const signed = await tx.recoveryExercise.findMany({
      where: { serviceId: { in: rows.map((row) => row.id) }, status: "SIGNED_OFF" },
      select: { serviceId: true, date: true, result: true },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map((row) => {
      const link = row.systems.find((entry) => entry.systemId === systemId)!;
      const last = signed.find((exercise) => exercise.serviceId === row.id);
      return {
        serviceId: row.id,
        name: row.name,
        ownerName: row.owner.name,
        tier: row.tier as TierValue,
        role: link.role,
        recoveryTimeHours: link.recoveryTimeHours,
        recoveryPointMinutes: link.recoveryPointMinutes,
        serviceRecoveryTimeHours: row.recoveryTimeHours,
        serviceRecoveryPointMinutes: row.recoveryPointMinutes,
        lastSignedOff: last ? { date: day(last.date), result: last.result } : null,
      };
    });
  }, READ_SNAPSHOT);
}
