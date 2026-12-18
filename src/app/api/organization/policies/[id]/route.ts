import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadPolicyView, updatePolicy } from "@/lib/organization-policies";
import { canManagePolicies, policyEditSchema } from "@/lib/organization-policy-rules";

type Ctx = { params: Promise<{ id: string }> };

/** One policy (#610). A policy the User may not read is a 404, as if it did not exist. The draft and the history go to those who can edit the draft. */
export async function GET(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const policy = await loadPolicyView(auth.user, (await params).id);
  if (!policy) return NextResponse.json({ error: "Policy not found" }, { status: 404 });
  return NextResponse.json({ policy });
}

/** Edits a policy: a field left out is unchanged. Admins and Compliance Managers only; a body that changes nothing writes nothing. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  if (!canManagePolicies(auth.user)) return NextResponse.json({ error: "Only an Admin or a Compliance Manager can edit a policy" }, { status: 403 });

  const parsed = policyEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid policy" }, { status: 400 });

  const id = (await params).id;
  const result = await updatePolicy(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ id, changed: result.changed });
}
