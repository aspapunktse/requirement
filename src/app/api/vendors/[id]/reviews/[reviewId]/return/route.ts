import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { returnSchema } from "@/lib/vendor-review-rules";
import { returnReview } from "@/lib/vendor-review-submission";

/** Returns a submitted, open review to its owner for updates, with a comment (#569). Only the reviewer. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/return">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = returnSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { id, reviewId } = await ctx.params;
  const result = await returnReview(auth.user, id, reviewId, parsed.data.comment);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
