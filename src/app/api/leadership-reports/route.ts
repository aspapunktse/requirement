import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/api-authz";
import { createLeadershipReport, listLeadershipReports } from "@/lib/leadership-reports";
import { createLeadershipReportSchema, DUPLICATE_REFUSAL, FORBIDDEN_MESSAGE, RETIRED_SCOPE_REFUSAL } from "@/lib/leadership-report-rules";

/** The Leadership Reports the acting user may read: an Admin's all, a Business Risk Owner's and a Boundary Owner's those of their own scopes (#642). */
export async function GET(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ reports: await listLeadershipReports(auth.user) });
}

/** Creates the draft for one scope and month. Admin, the scope's Business Risk Owner or the Boundary Owner; one per scope and month (409 otherwise). */
export async function POST(request: NextRequest) {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = createLeadershipReportSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });

  const result = await createLeadershipReport(auth.user, parsed.data);
  switch (result.kind) {
    case "ok":
      return NextResponse.json({ report: result.report }, { status: 201 });
    case "scope-not-found":
      return NextResponse.json({ error: "Business Unit or Compliance Boundary not found." }, { status: 404 });
    case "forbidden":
      return NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 });
    case "retired":
      return NextResponse.json({ error: RETIRED_SCOPE_REFUSAL }, { status: 409 });
    case "bad-date":
      return NextResponse.json({ error: result.message }, { status: 400 });
    case "duplicate":
      return NextResponse.json({ error: DUPLICATE_REFUSAL }, { status: 409 });
  }
}
