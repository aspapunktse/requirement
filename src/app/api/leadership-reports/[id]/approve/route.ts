import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { approveLeadershipReport, loadLeadershipReport } from "@/lib/leadership-reports";
import { ALREADY_APPROVED_REFUSAL, FORBIDDEN_MESSAGE } from "@/lib/leadership-report-rules";

/**
 * Approves a draft Leadership Report (#643), which freezes it. Only the scope's Business Risk Owner, the Boundary Owner or an Admin;
 * anyone else is refused before anything is written. An approved report answers 409, and two approvals at once give one.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/[id]/approve">) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const result = await approveLeadershipReport(auth.user, id);
  switch (result.kind) {
    case "not-found":
      return NextResponse.json({ error: "Leadership Report not found." }, { status: 404 });
    case "forbidden":
      return NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 });
    case "already-approved":
      return NextResponse.json({ error: ALREADY_APPROVED_REFUSAL }, { status: 409 });
    case "approved": {
      const loaded = await loadLeadershipReport(auth.user, id);
      return loaded.kind === "ok" ? NextResponse.json({ report: loaded.report }) : NextResponse.json({ error: "Leadership Report not found." }, { status: 404 });
    }
  }
}
