import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadLeadershipReport, shareLeadershipReport } from "@/lib/leadership-reports";
import { FORBIDDEN_MESSAGE, NOT_APPROVED_REFUSAL, shareLeadershipReportSchema } from "@/lib/leadership-report-rules";

/** Shares an approved Leadership Report with the chosen Users (#643). The scope's owner or an Admin; a draft answers 409. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/[id]/shares">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = shareLeadershipReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const result = await shareLeadershipReport(auth.user, id, parsed.data.userIds);
  switch (result.kind) {
    case "not-found":
      return NextResponse.json({ error: "Leadership Report not found." }, { status: 404 });
    case "forbidden":
      return NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 });
    case "not-approved":
      return NextResponse.json({ error: NOT_APPROVED_REFUSAL }, { status: 409 });
    case "unknown-users":
      return NextResponse.json({ error: "One of the chosen Users does not exist." }, { status: 400 });
    case "ok": {
      const loaded = await loadLeadershipReport(auth.user, id);
      return loaded.kind === "ok" ? NextResponse.json({ report: loaded.report }, { status: 201 }) : NextResponse.json({ error: "Leadership Report not found." }, { status: 404 });
    }
  }
}
