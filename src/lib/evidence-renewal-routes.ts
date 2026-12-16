import { NextRequest, NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/lib/api-authz";
import { getVisibleSystem } from "@/lib/system-visibility";
import { refuseIfSystemClosed } from "@/lib/system-closed";
import { getControlForAssessmentEdit } from "@/lib/control-assessments";
import { getOrganizationControl } from "@/lib/organization-implementation";
import {
  canManageEvidenceRenewal,
  disableRenewalSchema,
  reassignRenewalSchema,
  renewalSetupSchema,
  reviewRenewalSchema,
  submitRenewalSchema,
} from "@/lib/evidence-renewal-rules";
import { reviewRenewal, submitRenewal } from "@/lib/evidence-renewal-review";
import { disableRenewal, loadRenewalView, reassignRenewalReviewer, saveRenewalSetup, type RenewalResult, type RenewalTarget } from "@/lib/evidence-renewal";

/**
 * The shared body of the Evidence renewal routes of both target kinds (#576): the System's Control Assessment
 * (`/api/systems/[id]/assessments/[controlId]/renewal`) and the Organization Control Implementation
 * (`/api/organization/controls/[controlId]/renewal`). Order of checks: signed in (401); the target is visible and exists (404);
 * for a write, the user is a Compliance Manager (403, nothing read or written); the body (400); then the write itself, whose
 * refusals (400, 404, 409) leave the database unchanged.
 */

type User = { id: string; role: UserRole };
type Resolved = { target: RenewalTarget } | { response: NextResponse };

const json = (result: RenewalResult<{ outcome?: string }>) =>
  result.status === 200 ? NextResponse.json({ ok: true, ...("outcome" in result && result.outcome ? { outcome: result.outcome } : {}) }) : NextResponse.json({ error: result.error }, { status: result.status });

/** The System-level guard of a write: 404 if the user can't see the System, 409 if it is closed. */
export async function systemWriteGuard(user: User, systemId: string): Promise<NextResponse | null> {
  if (!(await getVisibleSystem(user, systemId))) return NextResponse.json({ error: "System not found" }, { status: 404 });
  return refuseIfSystemClosed(systemId);
}

/** A System's target: 404 for a System the user can't see, or a Control that isn't the System's. */
export async function systemTarget(user: User, systemId: string, controlId: string): Promise<Resolved> {
  const system = await getVisibleSystem(user, systemId);
  if (!system) return { response: NextResponse.json({ error: "System not found" }, { status: 404 }) };
  const control = await getControlForAssessmentEdit(system, controlId);
  if (!control) return { response: NextResponse.json({ error: "Control not found" }, { status: 404 }) };
  return { target: { kind: "SYSTEM", systemId, controlId } };
}

/** An Organization target: 404 for a Control that is Per-System (it has no Organization Control Implementation) or unknown. */
export async function organizationTarget(controlId: string): Promise<Resolved> {
  const control = await getOrganizationControl(prisma, controlId);
  if (!control) return { response: NextResponse.json({ error: "Organizational or Both Control not found" }, { status: 404 }) };
  return { target: { kind: "ORGANIZATION", controlId } };
}

type Resolve = (user: User) => Promise<Resolved>;
/** Runs right after authentication on a write: a System the user can't see is 404, then a closed one 409 (ADR 0015), both before any role check, as on every System write route. */
type Guard = (user: User) => Promise<NextResponse | null>;

const FORBIDDEN = { error: "Only a Compliance Manager can set up Evidence renewal" };

export async function getRenewal(request: NextRequest, resolve: Resolve) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const resolved = await resolve(auth.user);
  if ("response" in resolved) return resolved.response;
  const result = await loadRenewalView(auth.user, resolved.target);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result.view);
}

export async function putRenewal(request: NextRequest, resolve: Resolve, guard?: Guard) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const refused = guard ? await guard(auth.user) : null;
  if (refused) return refused;
  if (!canManageEvidenceRenewal(auth.user)) return NextResponse.json(FORBIDDEN, { status: 403 });
  const resolved = await resolve(auth.user);
  if ("response" in resolved) return resolved.response;
  const parsed = renewalSetupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  return json(await saveRenewalSetup(auth.user, resolved.target, parsed.data));
}

export async function disableRenewalRoute(request: NextRequest, resolve: Resolve, guard?: Guard) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const refused = guard ? await guard(auth.user) : null;
  if (refused) return refused;
  if (!canManageEvidenceRenewal(auth.user)) return NextResponse.json(FORBIDDEN, { status: 403 });
  const resolved = await resolve(auth.user);
  if ("response" in resolved) return resolved.response;
  const parsed = disableRenewalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  return json(await disableRenewal(auth.user, resolved.target, parsed.data.reason));
}

export async function reassignRenewalRoute(request: NextRequest, resolve: Resolve, guard?: Guard) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const refused = guard ? await guard(auth.user) : null;
  if (refused) return refused;
  if (!canManageEvidenceRenewal(auth.user)) return NextResponse.json(FORBIDDEN, { status: 403 });
  const resolved = await resolve(auth.user);
  if ("response" in resolved) return resolved.response;
  const parsed = reassignRenewalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  return json(await reassignRenewalReviewer(auth.user, resolved.target, parsed.data.reviewerId, parsed.data.reason));
}

/**
 * `POST .../renewal/submit` (#578): the current owner submits a revision. Signed in (401), the System visible and open (404, 409),
 * the target exists (404), the body (400), then the write, which refuses a user who isn't the owner (403) and the rest (400, 409)
 * with nothing written.
 */
export async function submitRenewalRoute(request: NextRequest, resolve: Resolve, guard?: Guard) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const refused = guard ? await guard(auth.user) : null;
  if (refused) return refused;
  const resolved = await resolve(auth.user);
  if ("response" in resolved) return resolved.response;
  const parsed = submitRenewalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  return json(await submitRenewal(auth.user, resolved.target, parsed.data));
}

/** `POST .../renewal/review` (#578): the named reviewer accepts (marking each item) or returns with a reason; same order of checks. */
export async function reviewRenewalRoute(request: NextRequest, resolve: Resolve, guard?: Guard) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const refused = guard ? await guard(auth.user) : null;
  if (refused) return refused;
  const resolved = await resolve(auth.user);
  if ("response" in resolved) return resolved.response;
  const parsed = reviewRenewalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  return json(await reviewRenewal(auth.user, resolved.target, parsed.data));
}
