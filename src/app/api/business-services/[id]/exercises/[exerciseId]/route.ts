import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { resubmitExercise } from "@/lib/business-service-recovery";
import { exerciseSchema } from "@/lib/business-service-recovery-rules";

/** Edits a returned exercise and resubmits it for sign-off (#651): the service's owner or an Admin. Any other state is 409. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/exercises/[exerciseId]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, exerciseId } = await ctx.params;
  const parsed = exerciseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid exercise" }, { status: 400 });
  const result = await resubmitExercise(auth.user, id, exerciseId, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ exercise: result.exercise });
}
