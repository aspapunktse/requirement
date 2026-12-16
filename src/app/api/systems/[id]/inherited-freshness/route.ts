import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { getVisibleSystem } from "@/lib/system-visibility";
import { loadInheritedFreshness } from "@/lib/inherited-freshness";

/**
 * The Evidence freshness of the System's fully inherited Controls (#579): a summary only, from the source's dates and renewal
 * state, under the source record's permissions (a Provider the viewer can't open reveals nothing). Any signed-in User who can
 * open the System may read it.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/inherited-freshness">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const system = await getVisibleSystem(auth.user, id);
  if (!system) return NextResponse.json({ error: "System not found" }, { status: 404 });
  return NextResponse.json({ controls: await loadInheritedFreshness(auth.user, system.id) });
}
