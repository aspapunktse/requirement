import { NextRequest } from "next/server";
import { SignJWT, exportJWK, generateKeyPair, type JWK } from "jose";
import { vi } from "vitest";
import { clearEntraDiscoveryCache } from "@/lib/entra-auth";

/**
 * A stand-in Entra ID for the sign-in tests (#494): never a real tenant. It serves the discovery document, the JWKS and the
 * token endpoint through a stubbed global `fetch`, and signs the ID tokens itself with a key pair generated here.
 */

export const TENANT = "11111111-2222-4333-8444-555555555555";
export const OTHER_TENANT = "99999999-8888-4777-8666-555555555555";
export const CLIENT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
export const BASE_URL = "https://app.test.example";
export const AUTHORITY = `https://login.microsoftonline.com/${TENANT}/v2.0`;
export const SESSION_SECRET = "test-session-secret-that-is-at-least-32-characters";

export const ENTRA_ENV = {
  AUTH_ENTRA_TENANT_ID: TENANT,
  AUTH_ENTRA_CLIENT_ID: CLIENT_ID,
  AUTH_ENTRA_CLIENT_SECRET: "test-client-secret",
  AUTH_SESSION_SECRET: SESSION_SECRET,
  AUTH_BASE_URL: BASE_URL,
} as const;

/** Turns the dev stub off (production, no escape hatch) and sets the Entra variables (or just `only` of them). */
export function stubEntraEnv(only?: Array<keyof typeof ENTRA_ENV>) {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ALLOW_DEV_AUTH_STUB", "");
  for (const [name, value] of Object.entries(ENTRA_ENV)) vi.stubEnv(name, !only || only.includes(name as keyof typeof ENTRA_ENV) ? value : "");
  clearEntraDiscoveryCache();
}

export type IdTokenOptions = {
  claims?: Record<string, unknown>;
  issuer?: string;
  audience?: string;
  /** Seconds from now; negative = already expired. */
  expiresIn?: number;
  /** Omit the nonce (or use another) to test the nonce check. */
  nonce?: string | null;
};

export async function createStandInProvider() {
  const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
  const requests: Array<{ url: string; method: string; body: string }> = [];
  let nextIdToken: (() => Promise<string>) | null = null;

  async function signIdToken(options: IdTokenOptions & { nonce: string }) {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ tid: TENANT, oid: "0a0a0a0a-0b0b-4c0c-8d0d-0e0e0e0e0e0e", ...options.claims, ...(options.nonce ? { nonce: options.nonce } : {}) })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer(options.issuer ?? AUTHORITY)
      .setAudience(options.audience ?? CLIENT_ID)
      .setSubject(String(options.claims?.sub ?? "pairwise-subject"))
      .setIssuedAt(now - 30)
      .setExpirationTime(now + (options.expiresIn ?? 300))
      .sign(privateKey);
  }

  const fetchStub = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    requests.push({ url, method: init?.method ?? "GET", body: String(init?.body ?? "") });
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    if (url === `${AUTHORITY}/.well-known/openid-configuration`) {
      return json({
        issuer: AUTHORITY,
        authorization_endpoint: `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize`,
        token_endpoint: `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`,
        jwks_uri: `https://login.microsoftonline.com/${TENANT}/discovery/v2.0/keys`,
        end_session_endpoint: `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/logout`,
        response_types_supported: ["code", "id_token"],
        subject_types_supported: ["pairwise"],
        id_token_signing_alg_values_supported: ["RS256"],
        token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
      });
    }
    if (url === `https://login.microsoftonline.com/${TENANT}/discovery/v2.0/keys`) return json({ keys: [jwk] });
    if (url === `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`) {
      if (!nextIdToken) return new Response("{}", { status: 400, headers: { "content-type": "application/json" } });
      return json({ token_type: "Bearer", access_token: "stand-in-access-token", expires_in: 3600, id_token: await nextIdToken() });
    }
    return new Response("not found", { status: 404 });
  });

  return {
    requests,
    install() {
      vi.stubGlobal("fetch", fetchStub);
    },
    /** The ID token the token endpoint will return for the next code exchange. `nonce` defaults to the flow's own. */
    willIssue(flowNonce: string, options: IdTokenOptions = {}) {
      nextIdToken = () => signIdToken({ ...options, nonce: options.nonce === undefined ? flowNonce : (options.nonce ?? "") });
    },
    tokenRequests: () => requests.filter((request) => request.url.endsWith("/oauth2/v2.0/token")),
  };
}

export type StandInProvider = Awaited<ReturnType<typeof createStandInProvider>>;

/** Starts a sign-in through the route and returns what the browser would carry to the callback. */
export async function beginSignIn(signIn: (request: NextRequest) => Promise<Response>, returnTo?: string) {
  const query = returnTo === undefined ? "" : `?returnTo=${encodeURIComponent(returnTo)}`;
  const response = (await signIn(new NextRequest(`${BASE_URL}/api/auth/sign-in${query}`))) as import("next/server").NextResponse;
  const location = new URL(response.headers.get("location")!);
  return {
    response,
    location,
    state: location.searchParams.get("state")!,
    nonce: location.searchParams.get("nonce")!,
    flowCookie: response.cookies.get("entra-flow")?.value,
  };
}

export function callbackRequest(params: Record<string, string>, cookies: Record<string, string | undefined> = {}) {
  const headers = new Headers();
  const cookie = Object.entries(cookies)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  if (cookie) headers.set("cookie", cookie);
  return new NextRequest(`${BASE_URL}/api/auth/callback?${new URLSearchParams(params)}`, { headers });
}
