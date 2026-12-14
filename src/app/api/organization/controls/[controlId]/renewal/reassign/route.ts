import { NextRequest } from "next/server";
import { reassignRenewalRoute, organizationTarget } from "@/lib/evidence-renewal-routes";

/** Names a new reviewer, with a required reason (Compliance Managers only): an active Compliance Manager other than the owner. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/organization/controls/[controlId]/renewal/reassign">) {
  return reassignRenewalRoute(request, async () => {
    const { controlId } = await ctx.params;
    return organizationTarget(controlId);
  });
}
