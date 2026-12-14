import { NextRequest } from "next/server";
import { reassignRenewalRoute, systemTarget, systemWriteGuard } from "@/lib/evidence-renewal-routes";

/** Names a new reviewer, with a required reason (Compliance Managers only): an active Compliance Manager other than the owner. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/assessments/[controlId]/renewal/reassign">) {
  return reassignRenewalRoute(request, async (user) => {
    const { id, controlId } = await ctx.params;
    return systemTarget(user, id, controlId);
  }, async (user) => systemWriteGuard(user, (await ctx.params).id));
}
