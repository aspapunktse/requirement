import { NextRequest } from "next/server";
import { disableRenewalRoute, systemTarget, systemWriteGuard } from "@/lib/evidence-renewal-routes";

/** Disables renewal on the target, with a required reason (Compliance Managers only). The setup and its history stay. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/assessments/[controlId]/renewal/disable">) {
  return disableRenewalRoute(request, async (user) => {
    const { id, controlId } = await ctx.params;
    return systemTarget(user, id, controlId);
  }, async (user) => systemWriteGuard(user, (await ctx.params).id));
}
