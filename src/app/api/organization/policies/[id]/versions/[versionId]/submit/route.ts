import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { draftAccessRefusal } from "@/lib/organization-policies";
import { submitVersion } from "@/lib/organization-policy-approval";

type Ctx = { params: Promise<{ id: string; versionId: string }> };

/**
 * Submits a draft version for an Admin's approval (#611). The policy's owner, a Compliance Manager or an Admin; refused (400)
 * without both the version-specific link and the retained copy, and 409 for a version that is not a draft. The User who submits is
 * the version's author: a different Admin approves it. Once submitted the version is read-only.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, versionId } = await params;
  const refusal = await draftAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  const result = await submitVersion(auth.user, id, versionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ submitted: true });
}
