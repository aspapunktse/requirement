import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { markFollowUpDone } from "@/lib/vendor-review-decisions";

/** Marks a Vendor review follow-up done (#570): its owner, the reviewer of the review that made it, or a Compliance Manager. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/follow-ups/[followUpId]/done">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, followUpId } = await ctx.params;
  const result = await markFollowUpDone(auth.user, id, followUpId);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
