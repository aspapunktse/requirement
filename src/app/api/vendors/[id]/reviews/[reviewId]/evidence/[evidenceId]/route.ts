import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { removeEvidence } from "@/lib/vendor-review-submission";

/** Removes an evidence reference from an open review (#569): the relationship owner only, until they submit. */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/evidence/[evidenceId]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, reviewId, evidenceId } = await ctx.params;
  const result = await removeEvidence(auth.user, id, reviewId, evidenceId);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
