import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { readSystemBusinessServices } from "@/lib/business-service-register";

/**
 * The Business Services that depend on a System (#652), for its Profile: the System's recovery role and targets in each, and the
 * newest signed-off exercise. A System that doesn't exist or can't be seen is 404. Only services the User may read are listed or counted.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/business-services">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const services = await readSystemBusinessServices(auth.user, id);
  if (!services) return NextResponse.json({ error: "System not found" }, { status: 404 });
  return NextResponse.json({ services });
}
