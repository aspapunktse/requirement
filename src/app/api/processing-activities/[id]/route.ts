import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { readProcessingActivityFor, updateProcessingActivity } from "@/lib/processing-activities";
import { activityUpdateSchema } from "@/lib/processing-activity-rules";

/** One Processing Activity (#646). A User who may not read it gets 404, as for an id that doesn't exist. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/processing-activities/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const activity = await readProcessingActivityFor(auth.user, id);
  if (!activity) return NextResponse.json({ error: "Processing Activity not found" }, { status: 404 });
  return NextResponse.json({ activity });
}

/** Changes the fields sent. The owner, Privacy Review Group members and Admins may; another reader gets 403, anyone else 404. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/processing-activities/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = activityUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid Processing Activity" }, { status: 400 });

  const result = await updateProcessingActivity(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ activity: result.activity, changed: result.changed, canRead: result.canRead });
}
