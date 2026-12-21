import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { approvePlanVersion } from "@/lib/business-service-recovery";

/**
 * Approves a draft recovery plan version (#651): a Risk Owner or an Admin who isn't the service's owner. Approving makes it the
 * current version; it can't change afterwards. An already approved version, or one approved at the same moment by someone else, is 409.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/business-services/[id]/plan-versions/[versionId]/approve">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, versionId } = await ctx.params;
  const result = await approvePlanVersion(auth.user, id, versionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ version: result.version });
}
