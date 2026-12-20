import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { decideProcessingActivity } from "@/lib/processing-activities";
import { decisionSchema } from "@/lib/processing-activity-rules";

/**
 * Records a screening or DPIA decision on a Processing Activity (#647). There is no route that edits or deletes a decision: they are
 * immutable. A User who may not read the activity gets 404, a reader who may not decide gets 403, a step already decided (or an activity
 * re-opened since the decider looked) gets 409, and none of them changes anything.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/processing-activities/[id]/decisions">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });

  const result = await decideProcessingActivity(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ activity: result.activity }, { status: 201 });
}
