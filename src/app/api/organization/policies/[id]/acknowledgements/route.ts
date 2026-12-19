import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { acknowledgementsAccessRefusal, loadPolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Who has acknowledged the policy's current version and who has not (#612): the owner, Compliance Managers and Admins only. Anyone
 * else gets 403 and no names.
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const id = (await params).id;
  const refusal = await acknowledgementsAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

  const loaded = await loadPolicyAcknowledgements(auth.user, id);
  if (!loaded) return NextResponse.json({ error: "Policy not found" }, { status: 404 });
  return NextResponse.json({ owner: loaded.owner });
}
