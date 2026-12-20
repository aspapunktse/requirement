import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS, addEntriesSchema } from "@/lib/audit-plan-rules";
import { addEntries, loadAuditPlan } from "@/lib/audit-plans";
import { invalidBody, readJson, refusalResponse } from "@/lib/audit-plan-api";

/** Adds Systems, Compliance Boundaries and Organization Controls to a draft or returned plan. Internal Auditors only. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/audit-plans/[id]/entries">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = addEntriesSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await addEntries(auth.user, id, parsed.data.entries);
  if (outcome.kind !== "ok") return refusalResponse(outcome);
  return NextResponse.json({ plan: await loadAuditPlan(id) }, { status: 201 });
}
