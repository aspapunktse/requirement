import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { prisma } from "@/lib/prisma";
import { getVisibleSystem } from "@/lib/system-visibility";
import { withdrawWaiverApproval } from "@/lib/waiver-approvals";
import { endWaiverApprovalSchema } from "@/lib/waiver-approval-rules";

/**
 * Withdraw a pending Waiver Approval request (#605, slice 3 of #550), with a required written reason. Only the System's current owner:
 * 401 without a session, 404 for a request on a System the user can't see, 403 for anyone else (the original requester after a handover
 * included), 400 for a missing reason, 409 when the request isn't pending any more (decided, withdrawn or ended) or the System is
 * closed. A refusal changes nothing. It writes no Assessment status and moves no Framework scoring, Risk, staged gate, ATO or Change Review.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/waiver-approvals/[id]/withdrawal">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const found = await prisma.waiverApproval.findUnique({ where: { id }, select: { systemId: true } });
  const system = found ? await getVisibleSystem(auth.user, found.systemId) : null;
  if (!found || !system) return NextResponse.json({ error: "Waiver Approval not found" }, { status: 404 });

  const parsed = endWaiverApprovalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid withdrawal" }, { status: 400 });

  const result = await withdrawWaiverApproval(auth.user, id, found.systemId, parsed.data.reason);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ waiverApproval: result.value });
}
