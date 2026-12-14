import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { setVendorStatus } from "@/lib/vendors";
import { canCurateVendors, vendorStatusSchema } from "@/lib/vendor-rules";

/**
 * Retires or reactivates a Vendor, always with a reason (#561): Admins and Compliance Managers only. A retired Vendor is refused
 * for new links; the Systems already linked keep the link and stay valid.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/status">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canCurateVendors(auth.user)) {
    return NextResponse.json({ error: "Only an Admin or a Compliance Manager can retire or reactivate a Vendor" }, { status: 403 });
  }

  const parsed = vendorStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await setVendorStatus(auth.user, id, parsed.data.status, parsed.data.reason);
  if (result.status === 404) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
  if (result.status === 409) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ vendor: result.vendor });
}
