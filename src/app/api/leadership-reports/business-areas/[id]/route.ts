import { NextRequest, NextResponse } from "next/server";
import { authorize } from "@/lib/api-authz";
import { loadBusinessAreaReports } from "@/lib/leadership-report-area";
import { areaMonthSchema } from "@/lib/leadership-report-rules";

/**
 * The Business Area view (#644): every Business Unit in the area with its Leadership Report for `?month=YYYY-MM` (approved, draft or
 * missing) and one total built from the approved (frozen) reports, each System counted once. An Admin, or the Business Risk Owner
 * assigned this Business Area; another area's owner and every other role get 403, an unknown area 404. Read-only.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/leadership-reports/business-areas/[id]">) {
  const auth = await authorize(request, ["ADMIN", "BUSINESS_RISK_OWNER"]);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const parsed = areaMonthSchema.safeParse(request.nextUrl.searchParams.get("month"));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const result = await loadBusinessAreaReports(auth.user, id, parsed.data);
  if (result.kind === "not-found") return NextResponse.json({ error: "Business Area not found." }, { status: 404 });
  if (result.kind === "forbidden") return NextResponse.json({ error: "Only an Admin or the Business Risk Owner assigned to this Business Area can open it." }, { status: 403 });
  return NextResponse.json({ view: result.view });
}
