import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { refuseIfSystemClosed } from "@/lib/system-closed";
import { getVisibleSystem } from "@/lib/system-visibility";
import { getWaiverRequestOptions, listWaiverApprovals, requestWaiverApproval } from "@/lib/waiver-approvals";
import { canRequestWaiverApproval, requestWaiverApprovalSchema } from "@/lib/waiver-approval-rules";

/**
 * The Waiver Approvals of one System (#603, slice 1 of #550).
 *
 * GET: every approval of the System, newest first (`?controlId=` narrows it to one Control), for anyone who can see the System. With
 * `controlId`, an owner who may request also gets `requestOptions` (the other applicable Controls, the System's Risks, the Waived
 * Assessment to link) to fill the form.
 *
 * POST: the System's current owner requests one. 404 for a System the user can't see, 409 for a closed System (checked first, for every role), 403 for anyone but the current owner, 409 for a
 * request already pending or a current approval, 400 for an invalid body or link. Writes nothing on a refusal.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/waiver-approvals">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  // One RepeatableRead snapshot: visibility, the list and the request options agree (a concurrent request can't leave an empty list beside hasPending).
  const result = await prisma.$transaction(async (tx) => {
    const system = await getVisibleSystem(auth.user, id, tx);
    if (!system) return null;
    const controlId = request.nextUrl.searchParams.get("controlId") ?? undefined;
    const waiverApprovals = await listWaiverApprovals(auth.user, system.id, controlId, new Date(), tx);
    const requestOptions = controlId && canRequestWaiverApproval(auth.user, system) && !system.evaluationClosedAt ? await getWaiverRequestOptions(system, controlId, tx) : null;
    return { waiverApprovals, requestOptions };
  }, READ_SNAPSHOT);
  if (!result) return NextResponse.json({ error: "System not found" }, { status: 404 });
  return NextResponse.json(result);
}

export async function POST(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/waiver-approvals">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) return NextResponse.json({ error: "System not found" }, { status: 404 });
  const closed = await refuseIfSystemClosed(system.id);
  if (closed) return closed;
  if (!canRequestWaiverApproval(auth.user, system)) {
    return NextResponse.json({ error: "Only the System's current owner can request a Waiver Approval" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestWaiverApprovalSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const result = await requestWaiverApproval(auth.user, system, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ waiverApproval: { id: result.value.id } }, { status: 201 });
}
