import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { scopeChangeSchema } from "@/lib/vendor-review-rules";
import { changeScope } from "@/lib/vendor-review-submission";

/**
 * Adds a System to, or removes one from, the scope of an open review (#569), with a reason that goes into the review's history. Only
 * the reviewer; only a System currently linked to the Vendor can be added.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/vendors/[id]/reviews/[reviewId]/scope">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = scopeChangeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const { id, reviewId } = await ctx.params;
  const result = await changeScope(auth.user, id, reviewId, parsed.data);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
