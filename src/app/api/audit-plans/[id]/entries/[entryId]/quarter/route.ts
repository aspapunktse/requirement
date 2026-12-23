import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS, plannedQuarterSchema } from "@/lib/audit-plan-rules";
import { loadAuditPlan, setPlannedQuarter } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/**
 * Sets the quarter an entry is planned for (`quarter`, 1 to 4), or clears it (`quarter: null`). Internal Auditors only, and only while the
 * plan is a draft or sent back.
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/entries/[entryId]/quarter">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id, entryId } = await ctx.params;
  const parsed = plannedQuarterSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await setPlannedQuarter(auth.user, id, entryId, parsed.data.quarter);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
