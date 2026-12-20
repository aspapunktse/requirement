import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { invalidBody, readJson } from "@/lib/audit-plan-api";
import { ROLES_ALLOWED_TO_USE_WORKPAPERS, workpaperContentSchema } from "@/lib/workpaper-rules";
import { internalAuditExists, loadWorkpaper, loadWorkpaperForAudit, saveWorkpaper, workpaperRefusalResponse } from "@/lib/workpapers";

const ROLES = [...ROLES_ALLOWED_TO_USE_WORKPAPERS];

/** The Workpaper of an Internal Audit with its history (`workpaper: null` when there is none yet). Internal Auditors only; anyone else gets 403. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/internal-audits/[id]/workpaper">) {
  const auth = await authorize(request, ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!(await internalAuditExists(id))) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ workpaper: await loadWorkpaperForAudit(id) });
}

/**
 * Saves the working copy: the first save creates the Workpaper (the acting Internal Auditor becomes its preparer), later saves are the
 * preparer's, while it is a draft or returned. The audit must be launched (409 otherwise, a closed audit included).
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/internal-audits/[id]/workpaper">) {
  const auth = await authorize(request, ROLES);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = workpaperContentSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);

  const outcome = await saveWorkpaper(auth.user, id, parsed.data);
  if (outcome.kind !== "ok") return workpaperRefusalResponse(outcome);
  return NextResponse.json({ workpaper: await loadWorkpaper(outcome.value) });
}
