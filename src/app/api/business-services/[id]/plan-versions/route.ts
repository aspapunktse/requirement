import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createPlanVersion, readRecoveryFor } from "@/lib/business-service-recovery";
import { planCreateSchema } from "@/lib/business-service-recovery-rules";

/** The recovery plan versions of a Business Service (#651), newest first. A User who may not read the service gets 404. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/plan-versions">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const recovery = await readRecoveryFor(auth.user, id);
  if (!recovery) return NextResponse.json({ error: "Business Service not found" }, { status: 404 });
  return NextResponse.json({ planVersions: recovery.planVersions, currentPlanNumber: recovery.currentPlanNumber });
}

/** Adds a draft version (link and summary). The owner, Risk Owners and Admins; another reader gets 403, anyone else 404. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/plan-versions">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = planCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid recovery plan version" }, { status: 400 });
  const result = await createPlanVersion(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ version: result.version }, { status: 201 });
}
