import * as client from "openid-client";
import { getEntraConfig, describeConfigProblem, type EntraConfig } from "@/lib/entra-config";
import { openFlow, sealFlow, sealSession } from "@/lib/entra-session";
import { resolveEntraUser } from "@/lib/entra-user";

/**
 * The Entra ID authorization-code flow with PKCE (#494), on `openid-client`: discovery, the authorize URL, the code exchange and
 * the ID-token checks (signature from the tenant's JWKS, `iss`, `aud`, `exp`/`iat`, `nonce`), then the `tid` check and the User.
 * Nothing here logs a token, code, cookie or secret.
 */

export const DEFAULT_RETURN_TO = "/home";
const SCOPE = "openid profile email";
const DISCOVERY_TTL_MS = 60 * 60 * 1000;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** The messages the start page can show after a refused sign-in, by the code the callback redirects with. */
export const AUTH_ERROR_CODES = ["failed", "deactivated", "email-clash", "unavailable"] as const;
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

/**
 * Where to go after signing in: only a same-origin relative path. `//host`, `https://host`, backslashes and control characters
 * (which browsers strip or reinterpret) all fall back to /home.
 */
export function sanitizeReturnTo(value: string | null | undefined): string {
  if (!value || value.length > 2048) return DEFAULT_RETURN_TO;
  if (!/^\/(?![/\\])[^\\\u0000-\u001f\u007f]*$/.test(value)) return DEFAULT_RETURN_TO;
  return value;
}

let cached: { key: string; configuration: client.Configuration; expiresAt: number } | null = null;

/** Drops the cached discovery document (tests; and the one-hour expiry does it in production). */
export function clearEntraDiscoveryCache() {
  cached = null;
}

async function getConfiguration(config: EntraConfig) {
  const key = `${config.authority}|${config.clientId}|${config.clientSecret}`;
  if (cached && cached.key === key && cached.expiresAt > Date.now()) return cached.configuration;
  const configuration = await client.discovery(
    new URL(config.authority),
    config.clientId,
    { id_token_signed_response_alg: "RS256" },
    client.ClientSecretPost(config.clientSecret),
  );
  cached = { key, configuration, expiresAt: Date.now() + DISCOVERY_TTL_MS };
  return configuration;
}

function usableConfig(): EntraConfig | null {
  const result = getEntraConfig();
  if (result.status === "configured") return result.config;
  // A partial configuration is logged by variable name; nothing is logged when nothing is set (the normal state today).
  if (result.status === "partial") console.error(describeConfigProblem(result));
  return null;
}

/** Whether sign-in can run: the stub is irrelevant here, only the Entra variables. */
export function isEntraConfigured() {
  return getEntraConfig().status === "configured";
}

export type SignInStart =
  | { ok: true; redirectTo: string; flowCookie: string }
  | { ok: false; reason: "unavailable" };

export async function startSignIn(returnTo: string | null): Promise<SignInStart> {
  const config = usableConfig();
  if (!config) return { ok: false, reason: "unavailable" };
  try {
    const configuration = await getConfiguration(config);
    const state = client.randomState();
    const nonce = client.randomNonce();
    const codeVerifier = client.randomPKCECodeVerifier();
    const url = client.buildAuthorizationUrl(configuration, {
      response_type: "code",
      response_mode: "query",
      redirect_uri: config.redirectUri,
      scope: SCOPE,
      state,
      nonce,
      code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: "S256",
    });
    const flowCookie = await sealFlow(config.sessionSecret, { state, nonce, codeVerifier, returnTo: sanitizeReturnTo(returnTo) });
    return { ok: true, redirectTo: url.href, flowCookie };
  } catch {
    console.error("Entra sign-in could not start: the tenant's discovery document could not be read");
    return { ok: false, reason: "unavailable" };
  }
}

export type CallbackResult =
  | { ok: true; returnTo: string; sessionCookie: string }
  | { ok: false; reason: AuthErrorCode };

/** Completes a sign-in from the callback URL's query and the flow cookie. Anything wrong refuses with no session and no database write. */
export async function completeSignIn(query: URLSearchParams, flowCookie: string | undefined): Promise<CallbackResult> {
  const config = usableConfig();
  if (!config) return { ok: false, reason: "unavailable" };

  const flow = await openFlow(config.sessionSecret, flowCookie);
  if (!flow) return { ok: false, reason: "failed" };

  let claims: client.IDToken | undefined;
  try {
    const configuration = await getConfiguration(config);
    // The URL is built from AUTH_BASE_URL, never from the request's Host, so the redirect URI sent to the token endpoint is ours.
    const currentUrl = new URL(config.redirectUri);
    currentUrl.search = query.toString();
    const tokens = await client.authorizationCodeGrant(configuration, currentUrl, {
      expectedState: flow.state,
      expectedNonce: flow.nonce,
      pkceCodeVerifier: flow.codeVerifier,
      idTokenExpected: true,
    });
    claims = tokens.claims();
  } catch {
    // State, nonce, issuer, audience, signature, expiry or an error from Entra (access_denied...): all one refusal.
    console.warn("Entra sign-in refused: the authorization response or the ID token did not validate");
    return { ok: false, reason: "failed" };
  }

  const tid = typeof claims?.tid === "string" ? claims.tid.toLowerCase() : "";
  const oid = typeof claims?.oid === "string" ? claims.oid.toLowerCase() : "";
  if (tid !== config.tenantId || !GUID.test(oid)) {
    console.warn("Entra sign-in refused: the ID token's tenant or object id is not acceptable");
    return { ok: false, reason: "failed" };
  }
  const rawEmail = typeof claims?.email === "string" ? claims.email : claims?.preferred_username;
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 320) {
    console.warn("Entra sign-in refused: the ID token has no usable email (add the optional `email` claim)");
    return { ok: false, reason: "failed" };
  }
  const name = (typeof claims?.name === "string" && claims.name.trim().slice(0, 200)) || email;

  const resolution = await resolveEntraUser({ tenantId: tid, objectId: oid, email, name });
  if (!resolution.ok) {
    console.warn(`Entra sign-in refused: ${resolution.reason} (oid ${oid}, User ${resolution.userId})`);
    return { ok: false, reason: resolution.reason };
  }

  const sessionCookie = await sealSession(config.sessionSecret, { userId: resolution.user.id, oid, tid });
  return { ok: true, returnTo: sanitizeReturnTo(flow.returnTo), sessionCookie };
}

/** Entra's logout endpoint, returning to the app's start page; or the start page itself when discovery is unavailable. */
export async function signOutRedirect(): Promise<string> {
  const config = usableConfig();
  if (!config) return "/";
  try {
    const configuration = await getConfiguration(config);
    return client.buildEndSessionUrl(configuration, { post_logout_redirect_uri: config.postLogoutRedirectUri }).href;
  } catch {
    return config.postLogoutRedirectUri;
  }
}
