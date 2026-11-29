import { describe, expect, it } from "vitest";
import { getEntraConfig } from "@/lib/entra-config";
import { ENTRA_ENV } from "@/test/entra-provider";

const env = (overrides: Record<string, string | undefined> = {}) => ({ ...ENTRA_ENV, ...overrides }) as unknown as NodeJS.ProcessEnv;

describe("getEntraConfig", () => {
  it("is configured with all five variables, and builds the URLs from AUTH_BASE_URL", () => {
    const result = getEntraConfig(env({ AUTH_BASE_URL: "https://app.example.com/" }));
    expect(result.status).toBe("configured");
    if (result.status !== "configured") return;
    expect(result.config.authority).toBe(`https://login.microsoftonline.com/${ENTRA_ENV.AUTH_ENTRA_TENANT_ID}/v2.0`);
    expect(result.config.redirectUri).toBe("https://app.example.com/api/auth/callback");
    expect(result.config.postLogoutRedirectUri).toBe("https://app.example.com/");
  });

  it("is not configured when none is set", () => {
    expect(getEntraConfig({} as NodeJS.ProcessEnv)).toEqual({ status: "not-configured" });
    expect(getEntraConfig(env(Object.fromEntries(Object.keys(ENTRA_ENV).map((name) => [name, "  "]))))).toEqual({ status: "not-configured" });
  });

  it("is partial when some are set, naming the missing variables and never their values", () => {
    const result = getEntraConfig(env({ AUTH_ENTRA_CLIENT_SECRET: undefined, AUTH_BASE_URL: "" }));
    expect(result).toEqual({ status: "partial", missing: ["AUTH_ENTRA_CLIENT_SECRET", "AUTH_BASE_URL"], invalid: [] });
  });

  it.each([
    ["a tenant that is not a GUID (common)", { AUTH_ENTRA_TENANT_ID: "common" }, "AUTH_ENTRA_TENANT_ID"],
    ["organizations", { AUTH_ENTRA_TENANT_ID: "organizations" }, "AUTH_ENTRA_TENANT_ID"],
    ["a short session secret", { AUTH_SESSION_SECRET: "too-short" }, "AUTH_SESSION_SECRET"],
    ["an http base URL that is not localhost", { AUTH_BASE_URL: "http://app.example.com" }, "AUTH_BASE_URL"],
    ["a base URL with credentials", { AUTH_BASE_URL: "https://user:pw@app.example.com" }, "AUTH_BASE_URL"],
    ["a base URL that is not a URL", { AUTH_BASE_URL: "app.example.com" }, "AUTH_BASE_URL"],
  ])("is partial with %s", (_name, overrides, name) => {
    const result = getEntraConfig(env(overrides));
    expect(result).toMatchObject({ status: "partial", invalid: [name] });
  });

  it("accepts http on localhost for a local trial", () => {
    expect(getEntraConfig(env({ AUTH_BASE_URL: "http://localhost:3000" })).status).toBe("configured");
  });
});
