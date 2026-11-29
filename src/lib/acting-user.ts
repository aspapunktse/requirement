import { cookies } from "next/headers";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTIVE_USER } from "@/lib/active-user";
import { ENTRA_SESSION_COOKIE, resolveEntraSessionUser } from "@/lib/entra-session";

export const ACTING_USER_COOKIE = "acting-user-id";

/** The subset of a User's fields safe to expose for picking who to act as. */
export type PublicUser = { id: string; name: string; email: string; role: UserRole };

/**
 * The dev-only "acting as" mechanism (this route, the switcher, and the
 * seeded-user list) is disabled outside development so it can never become
 * the de facto production auth once real SSO/OIDC ships. `ALLOW_DEV_AUTH_STUB`
 * is a narrow, explicit escape hatch for a demo/staging deployment that
 * still builds with NODE_ENV=production (e.g. Vercel) but has no real auth
 * yet either — set it only on environments where that's a deliberate
 * choice, never on a real customer-facing production.
 */
export function isDevAuthStubEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_DEV_AUTH_STUB === "true";
}

export function resolveActingUser(userId: string | undefined) {
  if (!userId) return null;
  // A deactivated User resolves to nobody (#365): every API route refuses them with 401 and every page asks to pick a User.
  return prisma.user.findFirst({ where: { id: userId, ...ACTIVE_USER } });
}

/**
 * The signed-in User for a request, given a cookie reader: the one place that switches between the two ways to act (#494).
 * With the dev stub on, the acting-user cookie decides, exactly as before, and an Entra session is ignored. With it off, only a
 * valid Entra session does, and when Entra is not (fully) configured nobody resolves: it fails closed.
 */
export function resolveUserFromCookies(read: (name: string) => string | undefined) {
  if (isDevAuthStubEnabled()) return resolveActingUser(read(ACTING_USER_COOKIE));
  return resolveEntraSessionUser(read(ENTRA_SESSION_COOKIE));
}

/**
 * The signed-in User for the current request: the dev-only "acting as" user (read from a cookie) while the stub is on, the
 * Entra session's User when it is off. Returns null when nobody is signed in, or the cookie no longer matches an active User.
 */
export async function getActingUser() {
  const store = await cookies();
  return resolveUserFromCookies((name) => store.get(name)?.value);
}
