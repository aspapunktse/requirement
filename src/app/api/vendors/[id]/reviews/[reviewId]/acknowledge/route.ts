import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { acknowledgeEscalation } from "@/lib/vendor-review-decisions";

/** The person an escalated Vendor review was sent to acknowledges it (#570); only that person. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/acknowledge">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, reviewId } = await ctx.params;
  const result = await acknowledgeEscalation(auth.user, id, reviewId);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
