import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { ROLES_ALLOWED_TO_USE_WORKPAPERS } from "@/lib/workpaper-rules";
import { loadWorkpaper } from "@/lib/workpapers";

/** One Workpaper with its revisions and decisions. Internal Auditors only; anyone else gets 403 and learns nothing. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/workpapers/[id]">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_USE_WORKPAPERS]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const workpaper = await loadWorkpaper(id);
  if (!workpaper) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ workpaper });
}
