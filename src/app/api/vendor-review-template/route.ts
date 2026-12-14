import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { getTemplateView } from "@/lib/vendor-review-submission";

/** The Vendor review questionnaire (#569): the latest published version, the draft and the version history. Compliance Managers and Admins read it. */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const result = await getTemplateView(auth.user);
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result.view);
}
