import { NextRequest } from "next/server";
import { completeSignIn } from "@/lib/entra-auth";
import { ENTRA_FLOW_COOKIE, ENTRA_SESSION_COOKIE, SESSION_LIFETIME_SECONDS, cookieOptions } from "@/lib/entra-session";
import { clearFlowCookie, redirectTo } from "@/lib/entra-http";

export const runtime = "nodejs";

/**
 * Entra redirects the browser back here (#494). Public by design: it runs before there is a User; the `state` bound to the flow
 * cookie, PKCE and the ID-token checks are its authentication. A refused sign-in sets no session and changes nothing.
 */
export async function GET(request: NextRequest) {
  const result = await completeSignIn(request.nextUrl.searchParams, request.cookies.get(ENTRA_FLOW_COOKIE)?.value);
  const response = redirectTo(result.ok ? result.returnTo : `/?authError=${result.reason}`);
  clearFlowCookie(response); // single use, whatever the outcome
  if (result.ok) response.cookies.set(ENTRA_SESSION_COOKIE, result.sessionCookie, cookieOptions(SESSION_LIFETIME_SECONDS));
  return response;
}
