import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { canManageVendorReviews, reassignSchema } from "@/lib/vendor-review-rules";
import { reassignReview } from "@/lib/vendor-reviews";

/**
 * Reassigns the relationship owner or the reviewer of a Vendor's review, with a reason (#568): Compliance Managers only. The due
 * date is unchanged. The new reviewer must be an active Compliance Manager other than the owner.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/review-programme/reassign">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canManageVendorReviews(auth.user)) {
    return NextResponse.json({ error: "Only a Compliance Manager can reassign a Vendor review" }, { status: 403 });
  }
  const parsed = reassignSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await reassignReview(auth.user, id, parsed.data);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
