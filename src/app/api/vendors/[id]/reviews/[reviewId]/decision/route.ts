import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { decisionSchema } from "@/lib/vendor-review-rules";
import { decideReview } from "@/lib/vendor-review-decisions";

/**
 * Decides a submitted Vendor review (#570): Approved, Approved with follow-up (with its actions) or Escalate (naming a recipient),
 * each with a rationale. Only the review's reviewer; the review becomes Completed and the schedule moves on in the same transaction.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/decision">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { id, reviewId } = await ctx.params;
  const result = await decideReview(auth.user, id, reviewId, parsed.data);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, nextDueDate: result.nextDueDate });
}
