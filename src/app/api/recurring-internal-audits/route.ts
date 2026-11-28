import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_READ_INTERNAL_AUDITS, ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS } from "@/lib/internal-audit-rules";
import { internalAuditErrorResponse, readJson } from "@/lib/internal-audit-api";
import { recurringTemplateBodySchema } from "@/lib/recurring-audit-api";
import { createRecurringTemplate, getRecurringTemplate, listRecurringTemplates } from "@/lib/recurring-audits";

/** Every Recurring Internal Audit template with its open-run flag (#475). Readable by the roles that read Internal Audits. */
export async function GET(request: NextRequest) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_READ_INTERNAL_AUDITS);
  if ("response" in auth) return auth.response;

  return NextResponse.json({ templates: await listRecurringTemplates() });
}

/** Creates a Recurring Internal Audit template. Internal Auditors only, as for Internal Audits: every other role gets 403, Admin included. */
export async function POST(request: NextRequest) {
  const auth = await authorize(request, ROLES_ALLOWED_TO_WRITE_INTERNAL_AUDITS);
  if ("response" in auth) return auth.response;

  const parsed = recurringTemplateBodySchema.safeParse(await readJson(request));
  if (!parsed.success) return NextResponse.json({ error: "Invalid Recurring Internal Audit" }, { status: 400 });

  try {
    const id = await createRecurringTemplate(parsed.data, auth.user.id);
    return NextResponse.json({ template: await getRecurringTemplate(id) }, { status: 201 });
  } catch (error) {
    return internalAuditErrorResponse(error);
  }
}
