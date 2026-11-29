import { NextResponse } from "next/server";
import { ENTRA_FLOW_COOKIE, ENTRA_FLOW_COOKIE_PATH, ENTRA_SESSION_COOKIE } from "@/lib/entra-session";

/**
 * A redirect that keeps the Location as given (an absolute Entra URL, or a relative path in the app, so no request header ever
 * decides the host). 303 so a POST (sign-out) is followed with a GET.
 */
export function redirectTo(location: string) {
  return new NextResponse(null, { status: 303, headers: { location, "cache-control": "no-store" } });
}

export function clearFlowCookie(response: NextResponse) {
  response.cookies.set(ENTRA_FLOW_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: ENTRA_FLOW_COOKIE_PATH,
    maxAge: 0,
  });
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set(ENTRA_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
