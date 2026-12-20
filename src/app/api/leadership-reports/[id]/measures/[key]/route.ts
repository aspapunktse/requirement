import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadLeadershipReport, setCommentary } from "@/lib/leadership-reports";
import { commentarySchema, measureKeySchema } from "@/lib/leadership-report-rules";
import { writeResponse } from "../../route";

/** Writes or clears the commentary on one measure of a draft. Only the scope's owners and Admins; a frozen report answers 409. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/[id]/measures/[key]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, key } = await ctx.params;
  const parsedKey = measureKeySchema.safeParse(key);
  if (!parsedKey.success) return NextResponse.json({ error: "Unknown measure." }, { status: 404 });
  const parsed = commentarySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const refused = writeResponse(await setCommentary(auth.user, id, parsedKey.data, parsed.data.commentary));
  if (refused) return refused;
  const result = await loadLeadershipReport(auth.user, id);
  return result.kind === "ok" ? NextResponse.json({ report: result.report }) : NextResponse.json({ error: "Leadership Report not found." }, { status: 404 });
}
