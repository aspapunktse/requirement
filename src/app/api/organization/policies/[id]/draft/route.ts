import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createDraft, draftAccessRefusal, updateDraft } from "@/lib/organization-policies";
import { draftCreateSchema, draftEditSchema } from "@/lib/organization-policy-rules";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Creates the policy's draft version (#610): the version-specific link (required) and a summary of what changed. The policy's
 * owner, Compliance Managers and Admins only (checked on the locked policy). A policy with a draft already answers 409.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const id = (await params).id;
  const refusal = await draftAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

  const parsed = draftCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid draft" }, { status: 400 });

  const result = await createDraft(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ id: result.draftId }, { status: 201 });
}

/** Edits the policy's draft: a field left out is unchanged. The owner, Compliance Managers and Admins only. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const id = (await params).id;
  const refusal = await draftAccessRefusal(auth.user, id);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

  const parsed = draftEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid draft" }, { status: 400 });

  const result = await updateDraft(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ changed: result.changed });
}
