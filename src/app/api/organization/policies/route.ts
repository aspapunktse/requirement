import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createPolicy, listPolicies } from "@/lib/organization-policies";
import { canManagePolicies, policyCreateSchema } from "@/lib/organization-policy-rules";

/** The Organization Policies the acting User may read (#610): before a version is approved, only the owner, Compliance Managers and Admins. */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ policies: await listPolicies(auth.user) });
}

/** Creates a policy: title, owner (an active User), Organizational Controls, readers and cadence. Admins and Compliance Managers only. */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canManagePolicies(auth.user)) return NextResponse.json({ error: "Only an Admin or a Compliance Manager can create a policy" }, { status: 403 });

  const parsed = policyCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid policy" }, { status: 400 });

  const result = await createPolicy(auth.user, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ id: result.policyId }, { status: 201 });
}
