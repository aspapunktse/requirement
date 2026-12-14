import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { publishTemplateDraft } from "@/lib/vendor-review-submission";

/** Publishes the draft as the next questionnaire version (#569): Compliance Managers only. Reviews already open keep their version. */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const result = await publishTemplateDraft(auth.user);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, version: result.version }, { status: 201 });
}
