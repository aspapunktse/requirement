import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { updatePlanVersion } from "@/lib/business-service-recovery";
import { planUpdateSchema } from "@/lib/business-service-recovery-rules";

/** Edits a draft recovery plan version (#651). An approved version is immutable: 409, nothing changes. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/plan-versions/[versionId]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, versionId } = await ctx.params;
  const parsed = planUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid recovery plan version" }, { status: 400 });
  const result = await updatePlanVersion(auth.user, id, versionId, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ version: result.version });
}
