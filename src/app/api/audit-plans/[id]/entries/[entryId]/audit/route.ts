import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS, entryAuditSchema } from "@/lib/audit-plan-rules";
import { linkEntryAudit, loadAuditPlan, startEntryAudit } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/**
 * Starts a draft Internal Audit from an entry of the approved plan (`action: "start"`), or links an existing one (`action: "link"`).
 * Internal Auditors only; the plan must be the approved one and the entry inside its capacity.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/entries/[entryId]/audit">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id, entryId } = await ctx.params;
  const parsed = entryAuditSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome =
    parsed.data.action === "start"
      ? await startEntryAudit(auth.user, id, entryId, parsed.data)
      : await linkEntryAudit(auth.user, id, entryId, parsed.data.internalAuditId);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ internalAuditId: outcome.value, plan: await loadAuditPlan(id) }, { status: parsed.data.action === "start" ? 201 : 200 });
}
