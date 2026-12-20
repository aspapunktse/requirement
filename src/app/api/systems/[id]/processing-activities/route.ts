import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { listProcessingActivitiesForSystem } from "@/lib/processing-activities";

/**
 * The Processing Activities linked to a System (#648), for System Documentation: each with where it stands and the latest decision of
 * the current cycle. A System that doesn't exist or can't be seen is 404. Only activities the User may read are listed or counted.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/processing-activities">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const activities = await listProcessingActivitiesForSystem(auth.user, id);
  if (!activities) return NextResponse.json({ error: "System not found" }, { status: 404 });
  return NextResponse.json({ activities });
}
