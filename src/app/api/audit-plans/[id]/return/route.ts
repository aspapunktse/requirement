import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_DECIDE_AUDIT_PLANS, returnSchema } from "@/lib/audit-plan-rules";
import { loadAuditPlan, returnPlan } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/** Sends a submitted plan back to the Internal Auditors with a required reason. An active Admin only; a plan already decided answers 409. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/return">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_DECIDE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = returnSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await returnPlan(auth.user, id, parsed.data.reason);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
