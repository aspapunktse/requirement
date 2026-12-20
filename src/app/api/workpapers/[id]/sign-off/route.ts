import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { invalidBody, readJson } from "@/lib/audit-plan-api";
import { ROLES_ALLOWED_TO_USE_WORKPAPERS, signOffWorkpaperSchema } from "@/lib/workpaper-rules";
import { decideWorkpaper, loadWorkpaper, workpaperRefusalResponse } from "@/lib/workpapers";

/**
 * A second Internal Auditor signs the submitted Workpaper off; final. 403 for any other role and for the preparer, 409 when it is not
 * waiting for sign-off, or when the revision named in the body is no longer the one waiting (already decided, or still a draft). Allowed after the Internal Audit has closed.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/workpapers/[id]/sign-off">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_USE_WORKPAPERS]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = signOffWorkpaperSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);
  const outcome = await decideWorkpaper(auth.user, id, "SIGNED_OFF", parsed.data.revision, null);
  if (outcome.kind !== "ok") return workpaperRefusalResponse(outcome);
  return NextResponse.json({ workpaper: await loadWorkpaper(id) });
}
