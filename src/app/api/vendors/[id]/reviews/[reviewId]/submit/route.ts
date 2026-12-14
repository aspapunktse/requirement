import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { submitReview } from "@/lib/vendor-review-submission";

/**
 * Submits an open review (#569): stores an immutable revision of the answers, evidence references, scope and gaps. Only the
 * relationship owner, never the reviewer; the due date is unchanged.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/submit">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, reviewId } = await ctx.params;
  const result = await submitReview(auth.user, id, reviewId);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, revision: result.revision }, { status: 201 });
}
