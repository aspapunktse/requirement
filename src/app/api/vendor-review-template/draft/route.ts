import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { templateDraftSchema } from "@/lib/vendor-review-rules";
import { discardTemplateDraft, saveTemplateDraft } from "@/lib/vendor-review-submission";

/** Saves the draft of the Vendor review questionnaire as exactly this ordered list of questions (#569). Compliance Managers only. */
export async function PUT(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = templateDraftSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const result = await saveTemplateDraft(auth.user, parsed.data.questions, parsed.data.version);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, version: result.version });
}

/** Discards the draft (#569). Compliance Managers only; published versions stay. */
export async function DELETE(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const result = await discardTemplateDraft(auth.user);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
