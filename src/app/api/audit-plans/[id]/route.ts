import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_READ_AUDIT_PLANS, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS, updateAuditPlanSchema } from "@/lib/audit-plan-rules";
import { loadAuditPlan, updateCapacity } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/** One plan with its ranked entries, score parts and override history. Internal Auditors and Admins only. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_READ_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const plan = await loadAuditPlan(id);
  return plan ? NextResponse.json({ plan }) : NextResponse.json({ error: "Audit Plan not found." }, { status: 404 });
}

/** Sets how many audits the plan holds. Internal Auditors only, and only while the plan is a draft or sent back (409 otherwise). */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = updateAuditPlanSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await updateCapacity(auth.user, id, parsed.data.capacity);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
