import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { evidenceSchema } from "@/lib/vendor-review-rules";
import { addEvidence } from "@/lib/vendor-review-submission";

/**
 * Adds an evidence reference to an open review (#569): a title and a URL or a reference, relationship-wide or covering Systems that
 * are in the review's scope. Only the relationship owner, and only until they submit.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/evidence">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = evidenceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { id, reviewId } = await ctx.params;
  const result = await addEvidence(auth.user, id, reviewId, parsed.data);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, evidenceId: result.evidenceId }, { status: 201 });
}
