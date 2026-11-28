import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_READ_INTERNAL_AUDITS, ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS } from "@/lib/internal-audit-rules";
import { internalAuditErrorResponse, readJson } from "@/lib/internal-audit-api";
import { recurringTemplateBodySchema } from "@/lib/recurring-audit-api";
import { deleteRecurringTemplate, getRecurringTemplate, updateRecurringTemplate } from "@/lib/recurring-audits";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/recurring-internal-audits/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_READ_INTERNAL_AUDITS);
  if ("response" in auth) return auth.response;

  const template = await getRecurringTemplate((await ctx.params).id);
  if (!template) return NextResponse.json({ error: "Recurring Internal Audit not found" }, { status: 404 });
  return NextResponse.json({ template });
}

/** Edits a template (a field left out stays). Runs already made keep their own copy and are not touched. Internal Auditors only. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/recurring-internal-audits/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS);
  if ("response" in auth) return auth.response;

  const parsed = recurringTemplateBodySchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: "Invalid Recurring Internal Audit" }, { status: 400 });

  const { id } = await ctx.params;
  try {
    await updateRecurringTemplate(id, parsed.data, auth.user.id);
    return NextResponse.json({ template: await getRecurringTemplate(id) });
  } catch (error) {
    return internalAuditErrorResponse(error);
  }
}

/** Deletes a template; its runs stay as ordinary Internal Audits. Internal Auditors only. */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/recurring-internal-audits/[id]">) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS);
  if ("response" in auth) return auth.response;

  try {
    await deleteRecurringTemplate((await ctx.params).id, auth.user.id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return internalAuditErrorResponse(error);
  }
}
