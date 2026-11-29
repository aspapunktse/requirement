/**
 * Entra ID sign-in configuration (#494), read from environment variables only. One module parses it so every caller agrees on
 * what "configured" means. Values are never logged: callers get variable NAMES for what is missing or invalid.
 */

export const ENTRA_ENV_NAMES = [
  "AUTH_ENTRA_TENANT_ID",
  "AUTH_ENTRA_CLIENT_ID",
  "AUTH_ENTRA_CLIENT_SECRET",
  "AUTH_SESSION_SECRET",
  "AUTH_BASE_URL",
] as const;

export type EntraConfig = {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
  /** The app's own origin, with no trailing slash. Every redirect and the redirect URI are built from it, never from the request. */
  baseUrl: string;
  /** `https://login.microsoftonline.com/<tenant>/v2.0`: tenant-specific, never `common` or `organizations`. */
  authority: string;
  redirectUri: string;
  postLogoutRedirectUri: string;
};

export type EntraConfigResult =
  | { status: "configured"; config: EntraConfig }
  /** No Entra variable is set at all. */
  | { status: "not-configured" }
  /** Some variables are missing (`missing`) or unusable (`invalid`), by name. Treated as not configured, and fails closed. */
  | { status: "partial"; missing: string[]; invalid: string[] };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MIN_SESSION_SECRET_LENGTH = 32;

function parseBaseUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return url;
}

export function getEntraConfig(env: NodeJS.ProcessEnv = process.env): EntraConfigResult {
  const raw = Object.fromEntries(ENTRA_ENV_NAMES.map((name) => [name, env[name]?.trim() ?? ""])) as Record<
    (typeof ENTRA_ENV_NAMES)[number],
    string
  >;
  const missing = ENTRA_ENV_NAMES.filter((name) => !raw[name]);
  if (missing.length === ENTRA_ENV_NAMES.length) return { status: "not-configured" };

  const invalid: string[] = [];
  // The tenant must be its GUID: it is compared with the ID token's `tid`, and `common` / `organizations` would accept any tenant.
  if (raw.AUTH_ENTRA_TENANT_ID && !GUID.test(raw.AUTH_ENTRA_TENANT_ID)) invalid.push("AUTH_ENTRA_TENANT_ID");
  if (raw.AUTH_SESSION_SECRET && raw.AUTH_SESSION_SECRET.length < MIN_SESSION_SECRET_LENGTH) invalid.push("AUTH_SESSION_SECRET");
  const base = raw.AUTH_BASE_URL ? parseBaseUrl(raw.AUTH_BASE_URL) : null;
  if (raw.AUTH_BASE_URL && !base) invalid.push("AUTH_BASE_URL");

  if (missing.length > 0 || invalid.length > 0 || !base) return { status: "partial", missing: [...missing], invalid };

  const baseUrl = base.origin + (base.pathname === "/" ? "" : base.pathname.replace(/\/$/, ""));
  const tenantId = raw.AUTH_ENTRA_TENANT_ID.toLowerCase();
  return {
    status: "configured",
    config: {
      tenantId,
      clientId: raw.AUTH_ENTRA_CLIENT_ID,
      clientSecret: raw.AUTH_ENTRA_CLIENT_SECRET,
      sessionSecret: raw.AUTH_SESSION_SECRET,
      baseUrl,
      authority: `https://login.microsoftonline.com/${tenantId}/v2.0`,
      redirectUri: `${baseUrl}/api/auth/callback`,
      postLogoutRedirectUri: `${baseUrl}/`,
    },
  };
}

/** The log line for an unusable configuration: variable names only. */
export function describeConfigProblem(result: EntraConfigResult): string {
  if (result.status === "configured") return "Entra sign-in is configured";
  if (result.status === "not-configured") return "Entra sign-in is not configured";
  const parts = [];
  if (result.missing.length) parts.push(`missing ${result.missing.join(", ")}`);
  if (result.invalid.length) parts.push(`invalid ${result.invalid.join(", ")}`);
  return `Entra sign-in is partially configured: ${parts.join("; ")}`;
}
