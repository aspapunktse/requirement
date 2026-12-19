import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { acknowledgeVersion } from "@/lib/organization-policy-acknowledgements";

type Ctx = { params: Promise<{ id: string; versionId: string }> };

/**
 * The acting User acknowledges the version they were shown (#612). No body: the User is the caller and the version is in the path.
 * 201 with the record's time and the version's number. 403 when they aren't a reader of the policy, 409 when the version is no
 * longer the current one or they are already covered; nothing is written then.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const { id, versionId } = await params;
  const result = await acknowledgeVersion(auth.user, id, versionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ acknowledgedAt: result.acknowledgedAt, label: result.label }, { status: 201 });
}
