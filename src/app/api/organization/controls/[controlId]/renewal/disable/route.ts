import { NextRequest } from "next/server";
import { disableRenewalRoute, organizationTarget } from "@/lib/evidence-renewal-routes";

/** Disables renewal on the target, with a required reason (Compliance Managers only). The setup and its history stay. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/organization/controls/[controlId]/renewal/disable">) {
  return disableRenewalRoute(request, async () => {
    const { controlId } = await ctx.params;
    return organizationTarget(controlId);
  });
}
