import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createProcessingActivity, listProcessingActivities } from "@/lib/processing-activities";
import { activityCreateSchema } from "@/lib/processing-activity-rules";

/**
 * The processing register (#646). Any signed-in User asks; the list holds only the activities they may read: those they own, those
 * linked to a System they own, and every one for an Admin or a Privacy Review Group member.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ activities: await listProcessingActivities(auth.user) });
}

/**
 * Creates a Processing Activity. Any signed-in User may create one they own; naming someone else as owner takes an Admin or a
 * Privacy Review Group member. Linked Systems, Information Types and Vendors must exist; a retired Vendor can't be linked.
 */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const parsed = activityCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Processing Activity" }, { status: 400 });

  const result = await createProcessingActivity(auth.user, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ activity: result.activity }, { status: 201 });
}
