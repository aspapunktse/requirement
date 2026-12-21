import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { readRecoveryFor, recordExercise } from "@/lib/business-service-recovery";
import { exerciseSchema } from "@/lib/business-service-recovery-rules";

/** The Recovery Exercises of a Business Service (#651), newest first. A User who may not read the service gets 404. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/exercises">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const recovery = await readRecoveryFor(auth.user, id);
  if (!recovery) return NextResponse.json({ error: "Business Service not found" }, { status: 404 });
  return NextResponse.json({ exercises: recovery.exercises });
}

/**
 * Records an exercise (#651): only the service's owner or an Admin. It waits for a sign-off by a Risk Owner who isn't the owner, and is
 * linked to the plan version current now.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/exercises">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = exerciseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid exercise" }, { status: 400 });
  const result = await recordExercise(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ exercise: result.exercise }, { status: 201 });
}
