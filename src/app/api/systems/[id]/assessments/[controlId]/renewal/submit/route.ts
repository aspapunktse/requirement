import { NextRequest } from "next/server";
import { submitRenewalRoute, systemTarget, systemWriteGuard } from "@/lib/evidence-renewal-routes";

/** The current owner submits Evidence references (or, where the setup allows it, an attestation alone) as a new revision (#578). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/systems/[id]/assessments/[controlId]/renewal/submit">) {
  return submitRenewalRoute(request, async (user) => {
    const { id, controlId } = await ctx.params;
    return systemTarget(user, id, controlId);
  }, async (user) => systemWriteGuard(user, (await ctx.params).id));
}
