import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { prisma } from "@/lib/prisma";
import { getVisibleSystem } from "@/lib/system-visibility";
import { revokeWaiverApproval } from "@/lib/waiver-approvals";
import { endWaiverApprovalSchema, WAIVER_DECIDER_ROLES } from "@/lib/waiver-approval-rules";

/**
 * Revoke a current Waiver Approval (#605, slice 3 of #550), with a required written reason. Risk Owners and Admins only (a Business
 * Risk Owner can't): 401/403 by role first, 404 for an approval on a System the user can't see, then 403 for the System's current
 * owner, 400 for a missing reason, 409 when it isn't a current approval (pending, rejected, expired, superseded, already revoked or
 * ended) or the System is closed. Authorization ends at once. A refusal changes nothing. It writes no Assessment status and moves no
 * Framework scoring, Risk, staged gate, ATO or Change Review.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/waiver-approvals/[id]/revocation">) {
  const auth = await authorize(request, WAIVER_DECIDER_ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const found = await prisma.waiverApproval.findUnique({ where: { id }, select: { systemId: true } });
  if (!found || !(await getVisibleSystem(auth.user, found.systemId))) {
    return NextResponse.json({ error: "Waiver Approval not found" }, { status: 404 });
  }

  const parsed = endWaiverApprovalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid revocation" }, { status: 400 });

  const result = await revokeWaiverApproval(auth.user, id, found.systemId, parsed.data.reason);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ waiverApproval: result.value });
}
