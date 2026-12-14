import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { canSetCritical, vendorCriticalSchema } from "@/lib/vendor-review-rules";
import { setVendorCritical } from "@/lib/vendor-reviews";

/**
 * Marks a Vendor Critical or clears the mark, always with a reason (#568): Admins and Compliance Managers only. The change is in the
 * Vendor history. Clearing is refused while the Vendor has a running review schedule.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/critical">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canSetCritical(auth.user)) {
    return NextResponse.json({ error: "Only an Admin or a Compliance Manager can mark a Vendor Critical" }, { status: 403 });
  }
  const parsed = vendorCriticalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await setVendorCritical(auth.user, id, parsed.data.critical, parsed.data.reason);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ critical: result.critical });
}
