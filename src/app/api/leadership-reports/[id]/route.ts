import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadLeadershipReport, setReportingDate, type WriteResult } from "@/lib/leadership-reports";
import { FORBIDDEN_MESSAGE, FROZEN_REFUSAL, updateLeadershipReportSchema } from "@/lib/leadership-report-rules";

const NOT_FOUND = "Leadership Report not found.";

export function writeResponse(result: WriteResult): NextResponse | null {
  switch (result.kind) {
    case "ok":
      return null;
    case "not-found":
      return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    case "forbidden":
      return NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 });
    case "frozen":
      return NextResponse.json({ error: FROZEN_REFUSAL }, { status: 409 });
    case "bad-date":
      return NextResponse.json({ error: result.message }, { status: 400 });
  }
}

/** One report: live values for a draft, the stored copy for a frozen one. The scope's owners and Admins read a draft or an approved report; a User it was shared with reads the approved report only (#643). */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const result = await loadLeadershipReport(auth.user, id);
  if (result.kind === "not-found") return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
  if (result.kind === "forbidden") return NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 });
  return NextResponse.json({ report: result.report });
}

/** Changes a draft's reporting date. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/[id]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = updateLeadershipReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const refused = writeResponse(await setReportingDate(auth.user, id, parsed.data.reportingDate));
  if (refused) return refused;
  const result = await loadLeadershipReport(auth.user, id);
  return result.kind === "ok" ? NextResponse.json({ report: result.report }) : NextResponse.json({ error: NOT_FOUND }, { status: 404 });
}
