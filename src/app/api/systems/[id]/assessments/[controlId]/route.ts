import { reconcileEvidenceRenewalForSystem } from "@/lib/evidence-renewal-eligibility";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ControlAssessmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { getVisibleSystem } from "@/lib/system-visibility";
import { assessmentEditAccess, canEditAssessment, isSystemOwnerOrAdmin, WAIVE_GATED_STATUSES } from "@/lib/system-permissions";
import { checkWaiveGate, getControlForAssessmentEdit, removeStaleAssessment } from "@/lib/control-assessments";
import { logChangeEvent } from "@/lib/change-events";
import { runAssessmentEdit, reopenStepsAfterEdit } from "@/lib/assessment-edit";
import { assessmentValuesChanged } from "@/lib/review-steps";
import { loadEffectiveStatus, toOwnAssessment } from "@/lib/effective-status-data";
import { describeOwnEditEffect } from "@/lib/effective-status";
import { refuseIfSystemClosed } from "@/lib/system-closed";
import { recordAssessmentStatusChange } from "@/lib/status-history";

const updateAssessmentSchema = z.object({
  status: z.enum(ControlAssessmentStatus),
  evidence: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/systems/[id]/assessments/[controlId]">,
) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id, controlId } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) {
    return NextResponse.json({ error: "System not found" }, { status: 404 });
  }

  // Seeing a System is not enough to edit its Assessments (#78).
  if (assessmentEditAccess(auth.user, system) === "none") {
    return NextResponse.json(
      { error: "Only the System's owner or an Admin can edit this System's Control Assessments" },
      { status: 403 },
    );
  }

  const closed = await refuseIfSystemClosed(id);
  if (closed) return closed;

  const parsed = updateAssessmentSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }
  const { status, evidence, notes } = parsed.data;

  // A Risk Owner who doesn't own the System may only waive / mark Not Applicable.
  if (!canEditAssessment(auth.user, system, status)) {
    return NextResponse.json(
      { error: "Only the System's owner or an Admin can edit this System's Control Assessments" },
      { status: 403 },
    );
  }

  const control = await getControlForAssessmentEdit(system, controlId);
  if (!control) {
    return NextResponse.json({ error: "Control not found" }, { status: 404 });
  }

  const existing = await prisma.controlAssessment.findUnique({
    where: { systemId_controlId: { systemId: system.id, controlId } },
  });

  // A Risk Owner who doesn't own the System may change only the status and
  // the justification note, never the evidence (#91). Reject rather than
  // silently ignore, so the client learns it wasn't applied. Re-sending the
  // stored value is not a change.
  if (
    assessmentEditAccess(auth.user, system) === "waive-only" &&
    evidence !== undefined &&
    evidence !== (existing?.evidence ?? null)
  ) {
    return NextResponse.json(
      { error: "A Risk Owner who doesn't own this System can't change evidence" },
      { status: 400 },
    );
  }

  if (WAIVE_GATED_STATUSES.includes(status)) {
    const gate = checkWaiveGate(auth.user, system, control, notes);
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
  }

  // A Provider's own status is what the Systems depending on it inherit from (#124, F-IN.7):
  // for a Provider the write, its event and the events on the dependents it moves are one
  // transaction under the Provider lock (re-reading the previous status inside it). For
  // any other System this is the plain write it always was. On a System In Review the write also
  // reopens the approved Review Steps whose remit holds the Control (#200), in the same transaction.
  const assessment = await runAssessmentEdit(system, controlId, async (db, locked) => {
    const previous = locked
      ? await db.controlAssessment.findUnique({ where: { systemId_controlId: { systemId: system.id, controlId } } })
      : existing;
    const saved = await db.controlAssessment.upsert({
      where: { systemId_controlId: { systemId: system.id, controlId } },
      create: {
        systemId: system.id,
        controlId,
        status,
        evidence,
        notes,
        assessedById: auth.user.id,
        assessedAt: new Date(),
      },
      update: {
        status,
        evidence,
        notes,
        assessedById: auth.user.id,
        assessedAt: new Date(),
      },
      include: { assessedBy: true },
    });
    await recordAssessmentStatusChange(db, { assessmentId: saved.id, systemId: system.id, controlId, from: previous?.status ?? null, to: saved.status, actorId: auth.user.id });
    await reopenStepsAfterEdit(db, locked, system, control, auth.user, assessmentValuesChanged(previous, { status, evidence, notes }));

    if ((previous?.status ?? "NOT_STARTED") !== status) {
      // The stored status can differ from what the Control effectively is (a Fulfilled
      // own half held at In Progress while a Shared Provider hasn't done its half, #125):
      // say so in the same event. Read on `db`, so inside the Provider's transaction it is `tx`.
      const effect = describeOwnEditEffect(status, await loadEffectiveStatus(system.id, control, toOwnAssessment(saved), db));
      await logChangeEvent(
        system.id,
        "ASSESSMENT_STATUS_CHANGED",
        `${control.code} status changed from ${previous?.status ?? "NOT_STARTED"} to ${status}${effect ? ` (${effect})` : ""}`,
        auth.user.id,
        db,
      );
    }
    return saved;
  });

  // A person-set status ends the inheritance of this Control (or a reset restores it): pause or resume its renewal request (#579).
  await reconcileEvidenceRenewalForSystem(system.id);
  return NextResponse.json({ assessment });
}

/**
 * Remove a *stale* Control Assessment (#109): one whose Control no longer
 * applies to the System. The System's owner or an Admin only; a Control that
 * still applies keeps its row (409), and so does one with an open Assessment
 * Query (409). The removal is recorded in a Change Event (see
 * `removeStaleAssessment`).
 */
export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/systems/[id]/assessments/[controlId]">,
) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id, controlId } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) {
    return NextResponse.json({ error: "System not found" }, { status: 404 });
  }

  if (!isSystemOwnerOrAdmin(auth.user, system)) {
    return NextResponse.json(
      { error: "Only the System's owner or an Admin can remove a stale Control Assessment" },
      { status: 403 },
    );
  }

  const closed = await refuseIfSystemClosed(id);
  if (closed) return closed;

  const result = await removeStaleAssessment(system, controlId, auth.user);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ removed: true });
}
