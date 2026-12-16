import { NextRequest } from "next/server";
import { reviewRenewalRoute, organizationTarget } from "@/lib/evidence-renewal-routes";

/** The named reviewer accepts the Awaiting review revision, marking each item required or optional, or returns it with a reason (#578). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/organization/controls/[controlId]/renewal/review">) {
  return reviewRenewalRoute(request, async () => {
    const { controlId } = await ctx.params;
    return organizationTarget(controlId);
  });
}
