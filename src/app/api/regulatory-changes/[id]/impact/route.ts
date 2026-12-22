import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadRegulatoryChangeImpact } from "@/lib/regulatory-change-impact";

/** The comparison and impact preview of the answering version (#631). Read-only; a change the User may not read is a 404. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/regulatory-changes/[id]/impact">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const preview = await loadRegulatoryChangeImpact(auth.user, id);
  if (!preview) return NextResponse.json({ error: "Regulatory Change not found" }, { status: 404 });
  return NextResponse.json(preview);
}
