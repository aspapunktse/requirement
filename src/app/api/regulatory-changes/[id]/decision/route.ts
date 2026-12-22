import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { decisionSchema } from "@/lib/regulatory-change-rules";
import { decideRegulatoryChange } from "@/lib/regulatory-changes";

/** The one applicability decision, with a reason (#630). A second one gets 409. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/regulatory-changes/[id]/decision">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;

  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid decision" }, { status: 400 });

  const result = await decideRegulatoryChange(auth.user, id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ change: result.change }, { status: 201 });
}
