import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_USE_WORKPAPERS } from "@/lib/workpaper-rules";
import { loadWorkpaper, submitWorkpaper, workpaperRefusalResponse } from "@/lib/workpapers";

/** The preparer sends a draft or returned Workpaper for sign-off: a new revision. 403 for anyone else, 409 when it can't be submitted. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/workpapers/[id]/submit">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_USE_WORKPAPERS]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const outcome = await submitWorkpaper(auth.user, id);
  if (outcome.kind !== "ok") return workpaperRefusalResponse(outcome);
  return NextResponse.json({ workpaper: await loadWorkpaper(id) });
}
