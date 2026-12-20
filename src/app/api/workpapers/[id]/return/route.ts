import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { invalidBody, readJson } from "@/lib/audit-plan-api";
import { ROLES_ALLOWED_TO_USE_WORKPAPERS, returnWorkpaperSchema } from "@/lib/workpaper-rules";
import { decideWorkpaper, loadWorkpaper, workpaperRefusalResponse } from "@/lib/workpapers";

/** A second Internal Auditor returns the submitted Workpaper to its preparer with a required reason. Same refusals as the sign-off. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/workpapers/[id]/return">) {
  const auth = await authorize(request, [...ROLES_ALLOWED_TO_USE_WORKPAPERS]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = returnWorkpaperSchema.safeParse(await readJson(request));
  if (!parsed.success) return invalidBody(parsed.error.issues);
  const outcome = await decideWorkpaper(auth.user, id, "RETURNED", parsed.data.revision, parsed.data.reason);
  if (outcome.kind !== "ok") return workpaperRefusalResponse(outcome);
  return NextResponse.json({ workpaper: await loadWorkpaper(id) });
}
