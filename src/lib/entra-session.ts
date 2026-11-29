import { hkdfSync } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { ACTIVE_USER } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { getEntraConfig } from "@/lib/entra-config";

/**
 * The Entra session (#494): an encrypted and authenticated cookie (JWE, `dir` + `A256GCM`) keyed from AUTH_SESSION_SECRET. It
 * holds the User id and the Entra identity and has an absolute 8-hour lifetime. It is never trusted on its own: every request
 * loads the User from the database by id and identity, so a deactivated User, or a row that no longer matches, resolves to nobody.
 */

export const ENTRA_SESSION_COOKIE = "entra-session";
export const ENTRA_FLOW_COOKIE = "entra-flow";
/** The flow cookie only travels to the callback. */
export const ENTRA_FLOW_COOKIE_PATH = "/api/auth/callback";
export const SESSION_LIFETIME_SECONDS = 8 * 60 * 60;
export const FLOW_LIFETIME_SECONDS = 10 * 60;

const ALG = "dir";
const ENC = "A256GCM";
const CLOCK_TOLERANCE_SECONDS = 5;

/** Separate keys for the two cookie kinds, so a flow cookie can never be replayed as a session. */
function keyFor(secret: string, purpose: "session" | "flow") {
  return new Uint8Array(hkdfSync("sha256", secret, "requirement-entra-cookie", `requirement/${purpose}/v1`, 32));
}

export function cookieOptions(maxAgeSeconds: number, path = "/") {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path,
    maxAge: maxAgeSeconds,
  };
}

export type SessionClaims = { sub: string; oid: string; tid: string; iat: number; exp: number };

/** Seals a session for `user`, valid for 8 hours from `nowSeconds`. */
export async function sealSession(
  secret: string,
  identity: { userId: string; oid: string; tid: string },
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  return new EncryptJWT({ oid: identity.oid, tid: identity.tid })
    .setProtectedHeader({ alg: ALG, enc: ENC })
    .setSubject(identity.userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + SESSION_LIFETIME_SECONDS)
    .encrypt(keyFor(secret, "session"));
}

/** The session's claims, or null when it is missing, tampered with, expired, issued in the future or lives too long. */
export async function openSession(secret: string, token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, keyFor(secret, "session"), {
      keyManagementAlgorithms: [ALG],
      contentEncryptionAlgorithms: [ENC],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
    const { sub, oid, tid, iat, exp } = payload;
    if (typeof sub !== "string" || typeof oid !== "string" || typeof tid !== "string") return null;
    if (typeof iat !== "number" || typeof exp !== "number") return null;
    // Absolute lifetime: a token claiming a longer life than we ever issue is refused.
    if (exp - iat > SESSION_LIFETIME_SECONDS) return null;
    return { sub, oid, tid, iat, exp };
  } catch {
    return null;
  }
}

export type FlowState = { state: string; nonce: string; codeVerifier: string; returnTo: string };

export async function sealFlow(secret: string, flow: FlowState, nowSeconds = Math.floor(Date.now() / 1000)) {
  return new EncryptJWT({ ...flow })
    .setProtectedHeader({ alg: ALG, enc: ENC })
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + FLOW_LIFETIME_SECONDS)
    .encrypt(keyFor(secret, "flow"));
}

export async function openFlow(secret: string, token: string | undefined): Promise<FlowState | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, keyFor(secret, "flow"), {
      keyManagementAlgorithms: [ALG],
      contentEncryptionAlgorithms: [ENC],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
    });
    const { state, nonce, codeVerifier, returnTo } = payload;
    if (![state, nonce, codeVerifier, returnTo].every((value) => typeof value === "string" && value)) return null;
    return { state: state as string, nonce: nonce as string, codeVerifier: codeVerifier as string, returnTo: returnTo as string };
  } catch {
    return null;
  }
}

/**
 * The User behind an Entra session cookie, or null. Needs the full configuration (fails closed otherwise) and loads the User
 * from the database by id AND Entra identity, active only (#365).
 */
export async function resolveEntraSessionUser(token: string | undefined) {
  if (!token) return null;
  const configured = getEntraConfig();
  if (configured.status !== "configured") return null;
  const { config } = configured;
  const claims = await openSession(config.sessionSecret, token);
  if (!claims || claims.tid.toLowerCase() !== config.tenantId) return null;
  return prisma.user.findFirst({
    where: { id: claims.sub, entraTenantId: claims.tid, entraObjectId: claims.oid, ...ACTIVE_USER },
  });
}
