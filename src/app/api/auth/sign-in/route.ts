import { NextRequest, NextResponse } from "next/server";
import { startSignIn } from "@/lib/entra-auth";
import { ENTRA_FLOW_COOKIE, ENTRA_FLOW_COOKIE_PATH, FLOW_LIFETIME_SECONDS, cookieOptions } from "@/lib/entra-session";
import { redirectTo } from "@/lib/entra-http";

export const runtime = "nodejs";

/**
 * Starts the Entra sign-in (#494). Public by design: it runs before there is a User. Without a complete Entra configuration it
 * answers 503 and sends nobody anywhere.
 */
export async function GET(request: NextRequest) {
  const start = await startSignIn(request.nextUrl.searchParams.get("returnTo"));
  if (!start.ok) {
    return NextResponse.json({ error: "Sign-in is not available: Entra ID is not configured" }, { status: 503 });
  }
  const response = redirectTo(start.redirectTo);
  response.cookies.set(ENTRA_FLOW_COOKIE, start.flowCookie, cookieOptions(FLOW_LIFETIME_SECONDS, ENTRA_FLOW_COOKIE_PATH));
  return response;
}
