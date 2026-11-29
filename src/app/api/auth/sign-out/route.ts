import { NextRequest, NextResponse } from "next/server";
import { getEntraConfig } from "@/lib/entra-config";
import { signOutRedirect } from "@/lib/entra-auth";
import { clearSessionCookie, redirectTo } from "@/lib/entra-http";

export const runtime = "nodejs";

/**
 * Signs out (#494): clears the session cookie, then goes to Entra's logout endpoint, which returns to the start page. Public by
 * design: it only ever clears the caller's own cookie. A cross-origin POST is refused.
 */
export async function POST(request: NextRequest) {
  const configured = getEntraConfig();
  const origin = request.headers.get("origin");
  if (configured.status === "configured" && origin && origin !== new URL(configured.config.baseUrl).origin) {
    return NextResponse.json({ error: "Cross-origin sign-out refused" }, { status: 403 });
  }
  const response = redirectTo(await signOutRedirect());
  clearSessionCookie(response);
  return response;
}
