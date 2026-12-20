import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_USE_WORKPAPERS } from "@/lib/workpaper-rules";
import { decideWorkpaper, loadWorkpaper, workpaperRefusalResponse } from "@/lib/workpapers";

/**
 * A second Internal Auditor signs the submitted Workpaper off; final. 403 for any other role and for the preparer, 409 when it is not
 * waiting for sign-off (already decided, or still a draft). Allowed after the Internal Audit has closed.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/workpapers/[id]/sign-off">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_USE_WORKPAPERS]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const outcome = await decideWorkpaper(auth.user, id, "SIGNED_OFF", null);
  if (outcome.kind !== "ok") return workpaperRefusalResponse(outcome);
  return NextResponse.json({ workpaper: await loadWorkpaper(id) });
}
