import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { loadAuditPlan, submitPlan } from "@/lib/audit-plans";
import { refusalResponse } from "@/lib/audit-plan-api";

/** Submits a draft or returned plan for an Admin's approval. Internal Auditors only; from then on the plan can't change until decided. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/submit">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const outcome = await submitPlan(auth.user, id);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
