import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { decideExercise } from "@/lib/business-service-recovery";
import { exerciseDecisionSchema } from "@/lib/business-service-recovery-rules";

/**
 * Signs off or returns a submitted exercise (#651): a Risk Owner or an Admin who isn't the service's owner and didn't record it. Signing
 * off a failed exercise opens one follow-up Risk on the primary System in the same transaction (409 when there is no primary System).
 * Of two decisions at once, one wins and the other gets 409.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/exercises/[exerciseId]/decision">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, exerciseId } = await ctx.params;
  const parsed = exerciseDecisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });
  const result = await decideExercise(auth.user, id, exerciseId, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ exercise: result.exercise });
}
