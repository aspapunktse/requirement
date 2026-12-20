import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { loadLeadershipReport, unshareLeadershipReport } from "@/lib/leadership-reports";
import { FORBIDDEN_MESSAGE } from "@/lib/leadership-report-rules";

/** Removes one User's share of a Leadership Report (#643). The scope's owner or an Admin. */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/[id]/shares/[userId]">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id, userId } = await ctx.params;
  const result = await unshareLeadershipReport(auth.user, id, userId);
  switch (result.kind) {
    case "not-found":
      return NextResponse.json({ error: "Leadership Report or share not found." }, { status: 404 });
    case "forbidden":
      return NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 });
    case "ok": {
      const loaded = await loadLeadershipReport(auth.user, id);
      return loaded.kind === "ok" ? NextResponse.json({ report: loaded.report }) : NextResponse.json({ error: "Leadership Report not found." }, { status: 404 });
    }
  }
}
