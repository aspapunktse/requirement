import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_DECIDE_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { approvePlan, loadAuditPlan } from "@/lib/audit-plans";
import { refusalResponse } from "@/lib/audit-plan-api";

/**
 * Approves a submitted plan and freezes its scores and ranks. An active Admin only: every other role, a Compliance Manager included, gets
 * 403 before anything is read or written. A plan already decided answers 409, so two decisions at once give one.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/approve">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_DECIDE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const outcome = await approvePlan(auth.user, id);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
