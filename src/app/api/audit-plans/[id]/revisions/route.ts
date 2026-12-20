import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { createRevision, loadAuditPlan } from "@/lib/audit-plans";
import { refusalResponse } from "@/lib/audit-plan-api";

/**
 * Makes a new draft revision of the approved plan, the only way to change an approved plan; it needs approval again. Internal Auditors
 * only. The plan must be the year's approved one (409 otherwise), and a year has one open revision at a time.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/revisions">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const outcome = await createRevision(auth.user, id);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(outcome.value) }, { status: 201 });
}
