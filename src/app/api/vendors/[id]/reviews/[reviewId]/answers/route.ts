import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { answersSchema } from "@/lib/vendor-review-rules";
import { saveAnswers } from "@/lib/vendor-review-submission";

/** Saves the draft answers of an open review (#569). Only the review's relationship owner, and only until they submit. */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/answers">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = answersSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { id, reviewId } = await ctx.params;
  const result = await saveAnswers(auth.user, id, reviewId, parsed.data.answers);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
