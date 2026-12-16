import { NextRequest } from "next/server";
import { reviewRenewalRoute, systemTarget, systemWriteGuard } from "@/lib/evidence-renewal-routes";

/** The named reviewer accepts the Awaiting review revision, marking each item required or optional, or returns it with a reason (#578). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/assessments/[controlId]/renewal/review">) {
  return reviewRenewalRoute(request, async (user) => {
    const { id, controlId } = await ctx.params;
    return systemTarget(user, id, controlId);
  }, async (user) => systemWriteGuard(user, (await ctx.params).id));
}
