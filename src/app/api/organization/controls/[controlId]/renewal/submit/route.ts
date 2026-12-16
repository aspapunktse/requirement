import { NextRequest } from "next/server";
import { submitRenewalRoute, organizationTarget } from "@/lib/evidence-renewal-routes";

/** The current owner submits Evidence references (or, where the setup allows it, an attestation alone) as a new revision (#578). */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/organization/controls/[controlId]/renewal/submit">) {
  return submitRenewalRoute(request, async () => {
    const { controlId } = await ctx.params;
    return organizationTarget(controlId);
  });
}
