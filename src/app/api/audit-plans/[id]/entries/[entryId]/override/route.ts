import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS, overrideSchema } from "@/lib/audit-plan-rules";
import { loadAuditPlan, setOverride } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/**
 * Overrides an entry's rank (`rank`), or removes the override (`rank: null`), with a required reason. Every change is kept in the entry's
 * history. Internal Auditors only, and only while the plan is a draft or sent back.
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/entries/[entryId]/override">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id, entryId } = await ctx.params;
  const parsed = overrideSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await setOverride(auth.user, id, entryId, parsed.data);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) });
}
