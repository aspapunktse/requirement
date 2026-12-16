import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { cannotScheduleNext, NON_FINAL_REQUEST } from "@/lib/evidence-renewal-schedule";
import { canManageEvidenceRenewal, NO_NEXT_DUE_DATE_TEXT, renewalIsOverdue, type RenewalRequestState } from "@/lib/evidence-renewal-rules";
import { formatDate, utcToday } from "@/lib/vendor-review-rules";

/**
 * The renewal queue (#578, proposal A "Reviewer's queue" of #575): every open Evidence renewal request the viewer works on, in
 * lanes. A Compliance Manager sees every enabled setup's request; anyone else sees only the requests of the targets they own (the
 * System they own, the Control they are Control Owner of), filtered here on the server, never in the page. A target on a closed
 * System is left out (nothing there can be submitted or reviewed), except a request paused because of it: a Paused request shows in
 * its own lane with its reason (#579). The lane is derived and never stored:
 *
 * - Paused: the target is ineligible for now (the System is closed, the Control left scope, or the coverage is fully inherited); it
 *   resumes with its original due date and is never Overdue meanwhile;
 * - Awaiting review: a submission waits for the reviewer (its original due date stays on the row, and it shows Overdue past it);
 * - Returned: the reviewer sent it back to the owner;
 * - Overdue: still waiting for the owner and the due date has passed;
 * - Due soon: waiting for the owner, not yet due.
 */

export type RenewalLane = "DUE_SOON" | "AWAITING_REVIEW" | "RETURNED" | "OVERDUE" | "PAUSED" | "CANT_SCHEDULE";
export const RENEWAL_LANES: { key: RenewalLane; label: string }[] = [
  { key: "DUE_SOON", label: "Due soon" },
  { key: "AWAITING_REVIEW", label: "Awaiting review" },
  { key: "RETURNED", label: "Returned" },
  { key: "OVERDUE", label: "Overdue" },
  { key: "PAUSED", label: "Paused" },
  // Compliance Managers only: an accepted setup whose next date can't be worked out (no request is open, so no due date).
  { key: "CANT_SCHEDULE", label: "Can't schedule" },
];

export type RenewalQueueRow = {
  id: string;
  lane: RenewalLane;
  /** Null in the Can't schedule lane: no request is open. */
  state: RenewalRequestState | null;
  /** `YYYY-MM-DD`: the original due date; empty in the Can't schedule lane. */
  dueDate: string;
  /** A line under the row: why the next renewal can't be scheduled, or why the request is paused. */
  note: string | null;
  overdue: boolean;
  controlCode: string;
  controlTitle: string;
  /** The System's name, or "Organization". */
  where: string;
  targetKind: "SYSTEM" | "ORGANIZATION";
  owner: string | null;
  reviewer: string;
  /** The API endpoint of the target's renewal card (GET and the writes below it). */
  endpoint: string;
  /** The page the target lives on. */
  href: string;
};

export function laneOf(state: RenewalRequestState, dueDate: Date, today: Date): RenewalLane {
  if (state === "AWAITING_REVIEW") return "AWAITING_REVIEW";
  if (state === "RETURNED") return "RETURNED";
  if (state === "PAUSED") return "PAUSED";
  return renewalIsOverdue(dueDate, today) ? "OVERDUE" : "DUE_SOON";
}

export async function loadRenewalQueue(user: { id: string; role: UserRole }, now = new Date()): Promise<RenewalQueueRow[]> {
  const today = utcToday(now);
  const manager = canManageEvidenceRenewal(user);
  return prisma.$transaction(async (tx) => {
    const systemWhere = await visibleSystemsWhere(user, tx);
    const open = { state: NON_FINAL_REQUEST };
    const [system, organization] = await Promise.all([
      tx.evidenceRenewalRequest.findMany({
        where: { ...open, setup: { enabled: true, controlAssessment: { system: { ...systemWhere, ...(manager ? {} : { ownerId: user.id }) } } } },
        select: {
          id: true,
          state: true,
          dueDate: true,
          pauseReason: true,
          setup: {
            select: {
              reviewer: { select: { name: true } },
              controlAssessment: { select: { control: { select: { id: true, code: true, title: true } }, system: { select: { id: true, name: true, evaluationClosedAt: true, owner: { select: { name: true } } } } } },
            },
          },
        },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      }),
      tx.evidenceRenewalRequest.findMany({
        where: { ...open, setup: { enabled: true, implementation: manager ? { isNot: null } : { control: { ownerId: user.id } } } },
        select: {
          id: true,
          state: true,
          dueDate: true,
          pauseReason: true,
          setup: { select: { reviewer: { select: { name: true } }, implementation: { select: { control: { select: { id: true, code: true, title: true, owner: { select: { name: true } } } } } } } },
        },
        orderBy: [{ dueDate: "asc" }, { id: "asc" }],
      }),
    ]);
    const rows: RenewalQueueRow[] = [];
    const base = (request: { id: string; state: string; dueDate: Date; pauseReason: string | null }) => {
      const state = request.state as RenewalRequestState;
      // A paused request is never Overdue, and says why it is paused.
      return {
        id: request.id,
        state,
        lane: laneOf(state, request.dueDate, today),
        dueDate: formatDate(request.dueDate),
        overdue: state !== "PAUSED" && renewalIsOverdue(request.dueDate, today),
        note: state === "PAUSED" ? (request.pauseReason ?? "Paused") : null,
      };
    };
    for (const request of system) {
      const assessment = request.setup.controlAssessment;
      if (!assessment) continue;
      // A closed System has no work; a request paused because of it is still listed, as Paused.
      if (assessment.system.evaluationClosedAt && request.state !== "PAUSED") continue;
      const { control } = assessment;
      rows.push({
        ...base(request),
        controlCode: control.code,
        controlTitle: control.title,
        where: assessment.system.name,
        targetKind: "SYSTEM",
        owner: assessment.system.owner?.name ?? null,
        reviewer: request.setup.reviewer.name,
        endpoint: `/api/systems/${assessment.system.id}/assessments/${control.id}/renewal`,
        href: `/systems/${assessment.system.id}#controls/${encodeURIComponent(control.code)}`,
      });
    }
    for (const request of organization) {
      const control = request.setup.implementation?.control;
      if (!control) continue;
      rows.push({
        ...base(request),
        controlCode: control.code,
        controlTitle: control.title,
        where: "Organization",
        targetKind: "ORGANIZATION",
        owner: control.owner?.name ?? null,
        reviewer: request.setup.reviewer.name,
        endpoint: `/api/organization/controls/${control.id}/renewal`,
        href: `/organization/controls#control-${control.id}/renewal`,
      });
    }
    if (manager) {
      // Accepted expiry setups with nothing to count the next due date from: told to Compliance Managers here, no new notification.
      const candidates = await tx.evidenceRenewalSetup.findMany({
        where: {
          enabled: true,
          mode: "EXPIRY",
          requests: { none: open },
          OR: [
            { controlAssessment: { system: { ...systemWhere, evaluationClosedAt: null } } },
            { implementation: { isNot: null } },
          ],
        },
        select: {
          id: true,
          reviewer: { select: { name: true } },
          controlAssessment: { select: { control: { select: { id: true, code: true, title: true } }, system: { select: { id: true, name: true, owner: { select: { name: true } } } } } },
          implementation: { select: { control: { select: { id: true, code: true, title: true, owner: { select: { name: true } } } } } },
        },
        orderBy: { id: "asc" },
      });
      for (const setup of candidates) {
        if (!(await cannotScheduleNext(tx, setup.id))) continue;
        const assessment = setup.controlAssessment;
        const control = assessment?.control ?? setup.implementation?.control;
        if (!control) continue;
        rows.push({
          id: `setup:${setup.id}`,
          lane: "CANT_SCHEDULE",
          state: null,
          dueDate: "",
          overdue: false,
          note: NO_NEXT_DUE_DATE_TEXT,
          controlCode: control.code,
          controlTitle: control.title,
          where: assessment ? assessment.system.name : "Organization",
          targetKind: assessment ? "SYSTEM" : "ORGANIZATION",
          owner: assessment ? (assessment.system.owner?.name ?? null) : (setup.implementation?.control.owner?.name ?? null),
          reviewer: setup.reviewer.name,
          endpoint: assessment ? `/api/systems/${assessment.system.id}/assessments/${control.id}/renewal` : `/api/organization/controls/${control.id}/renewal`,
          href: assessment ? `/systems/${assessment.system.id}#controls/${encodeURIComponent(control.code)}` : `/organization/controls#control-${control.id}/renewal`,
        });
      }
    }
    const order = new Map(RENEWAL_LANES.map((lane, index) => [lane.key, index]));
    return rows.sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.id.localeCompare(b.id) || (order.get(a.lane) ?? 0) - (order.get(b.lane) ?? 0));
  }, READ_SNAPSHOT);
}
