import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS } from "@/lib/audit-plan-rules";
import { loadAuditPlan, removeEntry } from "@/lib/audit-plans";
import { refusalResponse } from "@/lib/audit-plan-api";

/** Removes an entry (and its override history) from a draft or returned plan. Internal Auditors only. */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/entries/[entryId]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id, entryId } = await ctx.params;
  const outcome = await removeEntry(auth.user, id, entryId);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
