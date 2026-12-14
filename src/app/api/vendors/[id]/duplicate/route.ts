import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { markVendorDuplicate } from "@/lib/vendors";
import { canCurateVendors, vendorDuplicateSchema } from "@/lib/vendor-rules";

/**
 * Marks a Vendor as a duplicate of another active Vendor (#563): its Systems with an open evaluation are relinked to the kept Vendor
 * and the duplicate is retired with a reason, in one transaction. Admins and Compliance Managers only. The answer says what moved
 * and what stayed; Systems the caller can't see are counted, never named.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/duplicate">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canCurateVendors(auth.user)) {
    return NextResponse.json({ error: "Only an Admin or a Compliance Manager can mark a Vendor as a duplicate" }, { status: 403 });
  }

  const parsed = vendorDuplicateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await markVendorDuplicate(auth.user, id, parsed.data.targetVendorId, parsed.data.reason);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  const { status: _status, ...body } = result; // eslint-disable-line @typescript-eslint/no-unused-vars
  return NextResponse.json(body);
}
