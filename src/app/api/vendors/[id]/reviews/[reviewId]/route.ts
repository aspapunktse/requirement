import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { getReviewPageView } from "@/lib/vendor-review-submission";

/**
 * One Vendor review (#569): the questions with their answers, the evidence references, the scope, the gaps, the revisions and the
 * history. Only Admins, Compliance Managers and the review's owner and reviewer may read it (403 for anyone else). A System-specific
 * evidence reference, and any System in the scope, gaps or a revision, is left out for a reader who can't read that System.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, reviewId } = await ctx.params;
  const result = await getReviewPageView(auth.user, id, reviewId);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result.view);
}
