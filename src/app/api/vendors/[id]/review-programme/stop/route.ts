import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { canManageVendorReviews, stopScheduleSchema } from "@/lib/vendor-review-rules";
import { stopReviewSchedule } from "@/lib/vendor-reviews";

/**
 * Stops a Vendor's review schedule because the relationship has ended, and ends the open review if there is one, with a reason
 * (#568): Compliance Managers only. No review opens again; the history is kept.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/review-programme/stop">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canManageVendorReviews(auth.user)) {
    return NextResponse.json({ error: "Only a Compliance Manager can stop a Vendor's review schedule" }, { status: 403 });
  }
  const parsed = stopScheduleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const { id } = await ctx.params;
  const result = await stopReviewSchedule(auth.user, id, parsed.data.reason);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ endedReviewId: result.endedReviewId });
}
