// @vitest-environment node
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { GET as signIn } from "@/app/api/auth/sign-in/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { POST as signOut } from "@/app/api/auth/sign-out/route";
import { resolveEntraUser, resolveInTransaction } from "@/lib/entra-user";
import { sanitizeReturnTo } from "@/lib/entra-auth";
import { openSession, openFlow, sealFlow, sealSession } from "@/lib/entra-session";
import {
  BASE_URL,
  CLIENT_ID,
  OTHER_TENANT,
  SESSION_SECRET,
  TENANT,
  beginSignIn,
  callbackRequest,
  createStandInProvider,
  stubEntraEnv,
  type StandInProvider,
} from "@/test/entra-provider";

const OID = "0a0a0a0a-0b0b-4c0c-8d0d-0e0e0e0e0e0e";
const OTHER_OID = "0c0c0c0c-0d0d-4e0e-8f0f-0a0a0a0a0a0a";
const PREFIX = "Test Entra Flow ";
const email = (name: string) => `test-entra-flow-${name}@example.test`;

let provider: StandInProvider;

beforeAll(async () => {
  provider = await createStandInProvider();
});

beforeEach(() => {
  stubEntraEnv();
  provider.install();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.$disconnect();
});

async function userCount() {
  return prisma.user.count({ where: { email: { startsWith: "test-entra-flow-" } } });
}

/** Runs a whole sign-in and returns the callback's response, given the claims and ID-token options the stand-in will issue. */
async function signInWith(
  claims: Record<string, unknown>,
  options: { token?: Parameters<StandInProvider["willIssue"]>[1]; returnTo?: string; mutate?: (flow: Awaited<ReturnType<typeof beginSignIn>>) => { params?: Record<string, string>; flowCookie?: string | undefined } } = {},
) {
  const flow = await beginSignIn(signIn, options.returnTo);
  provider.willIssue(flow.nonce, { ...options.token, claims: { ...claims, ...options.token?.claims } });
  const mutated = options.mutate?.(flow);
  const request = callbackRequest(mutated?.params ?? { code: "stand-in-code", state: flow.state }, {
    "entra-flow": mutated && "flowCookie" in mutated ? mutated.flowCookie : flow.flowCookie,
  });
  return (await callback(request)) as import("next/server").NextResponse;
}

function expectRefused(response: import("next/server").NextResponse, code = "failed") {
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(`/?authError=${code}`);
  expect(response.cookies.get("entra-session")).toBeUndefined();
}

describe("sign-in route", () => {
  it("redirects to the tenant's authorize endpoint with state, nonce and an S256 challenge, and sets an encrypted flow cookie", async () => {
    const { response, location, state, nonce, flowCookie } = await beginSignIn(signIn, "/systems");
    expect(response.status).toBe(303);
    expect(location.origin + location.pathname).toBe(`https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize`);
    expect(location.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(location.searchParams.get("redirect_uri")).toBe(`${BASE_URL}/api/auth/callback`);
    expect(location.searchParams.get("response_type")).toBe("code");
    expect(location.searchParams.get("scope")).toBe("openid profile email");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("code_challenge")).toBeTruthy();
    expect(flowCookie).toBeTruthy();
    expect(flowCookie).not.toContain(state);
    const set = response.cookies.get("entra-flow")!;
    expect(set).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth/callback", maxAge: 600 });
    expect(await openFlow(SESSION_SECRET, flowCookie)).toMatchObject({ state, nonce, returnTo: "/systems" });
  });

  it("answers 503 when Entra is not configured, and with a partial configuration", async () => {
    stubEntraEnv([]);
    const none = await signIn(new NextRequest(`${BASE_URL}/api/auth/sign-in`));
    expect(none.status).toBe(503);
    expect(none.headers.get("location")).toBeNull();

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    stubEntraEnv(["AUTH_ENTRA_TENANT_ID", "AUTH_ENTRA_CLIENT_ID"]);
    const partial = await signIn(new NextRequest(`${BASE_URL}/api/auth/sign-in`));
    expect(partial.status).toBe(503);
    expect(partial.headers.get("location")).toBeNull();
    const logged = error.mock.calls.flat().join(" ");
    expect(logged).toContain("AUTH_ENTRA_CLIENT_SECRET");
    expect(logged).not.toContain(CLIENT_ID);
  });
});

describe("returnTo", () => {
  it.each([
    ["//evil.example", "/home"],
    ["https://evil.example", "/home"],
    ["/\\evil.example", "/home"],
    ["\\\\evil.example", "/home"],
    ["/\t/evil.example", "/home"],
    ["javascript:alert(1)", "/home"],
    ["", "/home"],
    [undefined, "/home"],
    [null, "/home"],
    ["/systems/abc?tab=risks", "/systems/abc?tab=risks"],
    ["/", "/"],
  ])("%j -> %s", (input, expected) => {
    expect(sanitizeReturnTo(input)).toBe(expected);
  });

  it("an open-redirect returnTo sent to the sign-in route lands on /home after sign-in", async () => {
    const name = `${PREFIX}Redirect`;
    const response = await signInWith({ oid: OID, email: email("redirect"), name }, { returnTo: "//evil.example" });
    expect(response.headers.get("location")).toBe("/home");
    await prisma.user.deleteMany({ where: { name } });
  });
});

describe("callback refusals: no session cookie and no database change", () => {
  async function expectNoDbChange(run: () => Promise<import("next/server").NextResponse>, code = "failed") {
    const before = await userCount();
    const response = await run();
    expectRefused(response, code);
    expect(await userCount()).toBe(before);
    expect(await prisma.user.count({ where: { email: email("refused") } })).toBe(0);
  }
  const claims = { oid: OID, email: email("refused"), name: `${PREFIX}Refused` };

  it("refuses a state mismatch", async () => {
    await expectNoDbChange(() => signInWith(claims, { mutate: () => ({ params: { code: "c", state: "not-the-state" } }) }));
  });

  it("refuses a missing flow cookie", async () => {
    await expectNoDbChange(() => signInWith(claims, { mutate: () => ({ flowCookie: undefined }) }));
  });

  it("refuses an expired flow cookie", async () => {
    await expectNoDbChange(async () => {
      const flow = await beginSignIn(signIn);
      const eleven = Math.floor(Date.now() / 1000) - 11 * 60;
      const old = await sealFlow(SESSION_SECRET, { state: flow.state, nonce: flow.nonce, codeVerifier: "v".repeat(43), returnTo: "/home" }, eleven);
      provider.willIssue(flow.nonce, { claims });
      return (await callback(callbackRequest({ code: "c", state: flow.state }, { "entra-flow": old }))) as import("next/server").NextResponse;
    });
  });

  it("refuses a tampered flow cookie", async () => {
    await expectNoDbChange(() => signInWith(claims, { mutate: (flow) => ({ flowCookie: flow.flowCookie!.slice(0, -4) + "AAAA" }) }));
  });

  it("refuses a nonce mismatch", async () => {
    await expectNoDbChange(() => signInWith(claims, { token: { nonce: "some-other-nonce" } }));
  });

  it("refuses an ID token without a nonce", async () => {
    await expectNoDbChange(() => signInWith(claims, { token: { nonce: null } }));
  });

  it("refuses a token from another tenant (wrong tid)", async () => {
    await expectNoDbChange(() => signInWith({ ...claims, tid: OTHER_TENANT }));
  });

  it("refuses a wrong iss", async () => {
    await expectNoDbChange(() => signInWith(claims, { token: { issuer: `https://login.microsoftonline.com/${OTHER_TENANT}/v2.0` } }));
  });

  it("refuses a wrong aud", async () => {
    await expectNoDbChange(() => signInWith(claims, { token: { audience: "someone-elses-client" } }));
  });

  it("refuses an expired ID token", async () => {
    await expectNoDbChange(() => signInWith(claims, { token: { expiresIn: -120 } }));
  });

  it("refuses an authorization error from Entra (access_denied)", async () => {
    await expectNoDbChange(() =>
      signInWith(claims, { mutate: (flow) => ({ params: { error: "access_denied", error_description: "no", state: flow.state } }) }),
    );
  });

  it("refuses a token with no usable email", async () => {
    await expectNoDbChange(() => signInWith({ oid: OID, name: `${PREFIX}NoEmail`, email: undefined, preferred_username: "not-an-email" }));
  });

  it("refuses when Entra is not configured", async () => {
    const flow = await beginSignIn(signIn);
    provider.willIssue(flow.nonce, { claims });
    stubEntraEnv([]);
    const response = (await callback(callbackRequest({ code: "c", state: flow.state }, { "entra-flow": flow.flowCookie }))) as import("next/server").NextResponse;
    expectRefused(response, "unavailable");
  });

  it("clears the flow cookie, so a code can't be replayed", async () => {
    const response = await signInWith(claims, { mutate: () => ({ params: { code: "c", state: "wrong" } }) });
    expect(response.cookies.get("entra-flow")).toMatchObject({ value: "", maxAge: 0, path: "/api/auth/callback" });
  });
});

describe("callback: which User signs in", () => {
  afterEach(async () => {
    await prisma.user.deleteMany({ where: { name: { startsWith: PREFIX } } });
  });

  it("creates a Viewer just in time, stores the Entra identity and sets an 8 hour session", async () => {
    const response = await signInWith({ oid: OID, email: "Test-Entra-Flow-New@Example.Test", name: `${PREFIX}New` }, { returnTo: "/systems" });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/systems");

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "test-entra-flow-new@example.test" } });
    expect(user).toMatchObject({ role: "VIEWER", name: `${PREFIX}New`, entraTenantId: TENANT, entraObjectId: OID, deactivatedAt: null });

    const cookie = response.cookies.get("entra-session")!;
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 8 * 3600 });
    const claims = await openSession(SESSION_SECRET, cookie.value);
    expect(claims).toMatchObject({ sub: user.id, oid: OID, tid: TENANT });
    expect(claims!.exp - claims!.iat).toBe(8 * 3600);
    expect(cookie.value).not.toContain(user.id);
    expect(provider.tokenRequests().at(-1)!.body).toContain("code_verifier=");
  });

  it("links a User with the same email (case-insensitive) and no Entra id, keeping their role", async () => {
    const existing = await prisma.user.create({ data: { name: `${PREFIX}Linked`, email: "Test-Entra-Flow-Linked@Example.Test", role: "ADMIN" } });
    const before = await userCount();
    const response = await signInWith({ oid: OID, email: email("linked"), name: `${PREFIX}Linked` });
    expect(response.cookies.get("entra-session")).toBeDefined();
    expect(await userCount()).toBe(before);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: existing.id } });
    expect(after).toMatchObject({ role: "ADMIN", entraTenantId: TENANT, entraObjectId: OID });
    expect((await openSession(SESSION_SECRET, response.cookies.get("entra-session")!.value))!.sub).toBe(existing.id);
  });

  it("matches a returning User by oid even after an email change, with the same User id", async () => {
    const existing = await prisma.user.create({
      data: { name: `${PREFIX}Returning`, email: email("returning-old"), role: "COMPLIANCE_MANAGER", entraTenantId: TENANT, entraObjectId: OID },
    });
    const response = await signInWith({ oid: OID, email: email("returning-new"), name: `${PREFIX}Returning Renamed` });
    expect(response.cookies.get("entra-session")).toBeDefined();
    const after = await prisma.user.findUniqueOrThrow({ where: { id: existing.id } });
    expect(after).toMatchObject({ role: "COMPLIANCE_MANAGER", email: email("returning-new"), name: `${PREFIX}Returning Renamed` });
    expect(await prisma.user.count({ where: { email: email("returning-new") } })).toBe(1);
  });

  it("keeps the old email when another User already holds the new one", async () => {
    const existing = await prisma.user.create({
      data: { name: `${PREFIX}Keeper`, email: email("keeper"), entraTenantId: TENANT, entraObjectId: OID },
    });
    await prisma.user.create({ data: { name: `${PREFIX}Holder`, email: email("holder") } });
    const response = await signInWith({ oid: OID, email: email("holder"), name: `${PREFIX}Keeper` });
    expect(response.cookies.get("entra-session")).toBeDefined();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: existing.id } })).email).toBe(email("keeper"));
  });

  it("refuses an email held by a User linked to another oid: nothing linked, nothing created, no session", async () => {
    const holder = await prisma.user.create({
      data: { name: `${PREFIX}Clash`, email: email("clash"), entraTenantId: TENANT, entraObjectId: OTHER_OID },
    });
    const before = await userCount();
    const response = await signInWith({ oid: OID, email: email("clash"), name: `${PREFIX}Intruder` });
    expectRefused(response, "email-clash");
    expect(await userCount()).toBe(before);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: holder.id } })).toMatchObject({ entraObjectId: OTHER_OID, name: `${PREFIX}Clash` });
  });

  it("refuses a deactivated User matched by oid, with no session and no change", async () => {
    const user = await prisma.user.create({
      data: { name: `${PREFIX}Gone`, email: email("gone"), entraTenantId: TENANT, entraObjectId: OID, deactivatedAt: new Date() },
    });
    const response = await signInWith({ oid: OID, email: email("gone-new"), name: `${PREFIX}Gone Renamed` });
    expectRefused(response, "deactivated");
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ email: email("gone"), name: `${PREFIX}Gone` });
  });

  it("refuses a deactivated unlinked User with the same email, and does not link it", async () => {
    const user = await prisma.user.create({ data: { name: `${PREFIX}Gone Unlinked`, email: email("gone-unlinked"), deactivatedAt: new Date() } });
    const response = await signInWith({ oid: OID, email: email("gone-unlinked"), name: `${PREFIX}Gone Unlinked` });
    expectRefused(response, "deactivated");
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ entraObjectId: null, entraTenantId: null });
  });

  it("two concurrent first sign-ins of the same Entra account end with one User (the unique-constraint race re-reads)", async () => {
    const identity = { tenantId: TENANT, objectId: OID, email: email("race"), name: `${PREFIX}Race` };
    const results = await Promise.all([resolveEntraUser(identity), resolveEntraUser(identity), resolveEntraUser(identity)]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect(new Set(results.map((result) => (result.ok ? result.user.id : ""))).size).toBe(1);
    expect(await prisma.user.count({ where: { entraObjectId: OID } })).toBe(1);
  });
});

describe("first sign-in race, interleaved deterministically", () => {
  afterEach(async () => {
    await prisma.user.deleteMany({ where: { name: { startsWith: PREFIX } } });
  });

  it("treats a User linked to this very identity, seen only by the email lookup, as a match", async () => {
    await prisma.user.deleteMany({ where: { name: { startsWith: PREFIX } } });
    // The other call committed its create after our identity lookup (which saw nothing) and before our email lookup.
    const existing = await prisma.user.create({
      data: { name: `${PREFIX}Interleaved`, email: email("interleaved"), entraTenantId: TENANT, entraObjectId: OID },
    });
    const identity = { tenantId: TENANT, objectId: OID, email: email("interleaved"), name: `${PREFIX}Interleaved` };
    const result = await prisma.$transaction(async (tx) => {
      const blind = new Proxy(tx, {
        get(target, prop, receiver) {
          const value = Reflect.get(target, prop, receiver);
          if (prop !== "user") return value;
          return new Proxy(value, {
            get(model, method, r) {
              if (method === "findUnique") return async () => null;
              const fn = Reflect.get(model, method, r);
              return typeof fn === "function" ? fn.bind(model) : fn;
            },
          });
        },
      });
      return resolveInTransaction(blind, identity);
    });
    expect(result).toMatchObject({ ok: true, how: "matched" });
    if (result.ok) expect(result.user.id).toBe(existing.id);
    expect(await userCount()).toBe(1);
  });
});

describe("two different Entra accounts with one email, against one unlinked User", () => {
  afterEach(async () => {
    await prisma.user.deleteMany({ where: { name: { startsWith: PREFIX } } });
  });

  it.each([1, 2, 3, 4, 5])("exactly one links; the other is an email clash; the row keeps the winner's oid (run %i)", async () => {
    const existing = await prisma.user.create({ data: { name: `${PREFIX}Race Admin`, email: email("race-admin"), role: "ADMIN" } });
    const identity = (objectId: string) => ({ tenantId: TENANT, objectId, email: email("race-admin"), name: `${PREFIX}Race Admin` });
    const results = await Promise.all([resolveEntraUser(identity(OID)), resolveEntraUser(identity(OTHER_OID))]);
    const wins = results.filter((result) => result.ok);
    const refused = results.filter((result) => !result.ok);
    expect(wins).toHaveLength(1);
    expect(refused).toEqual([{ ok: false, reason: "email-clash", userId: existing.id }]);
    const winner = results[0].ok ? OID : OTHER_OID;
    expect(wins[0]).toMatchObject({ ok: true, how: "linked" });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: existing.id } })).toMatchObject({ entraObjectId: winner, entraTenantId: TENANT, role: "ADMIN" });
  });
});

describe("sign-out", () => {
  it("clears the session cookie and goes to Entra's logout endpoint, returning to the start page", async () => {
    const token = await sealSession(SESSION_SECRET, { userId: "u", oid: OID, tid: TENANT });
    const request = new NextRequest(`${BASE_URL}/api/auth/sign-out`, { method: "POST", headers: { cookie: `entra-session=${token}`, origin: BASE_URL } });
    const response = (await signOut(request)) as import("next/server").NextResponse;
    expect(response.status).toBe(303);
    expect(response.cookies.get("entra-session")).toMatchObject({ value: "", maxAge: 0, path: "/" });
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe(`/${TENANT}/oauth2/v2.0/logout`);
    expect(location.searchParams.get("post_logout_redirect_uri")).toBe(`${BASE_URL}/`);
  });

  it("refuses a cross-origin POST and leaves the cookie alone", async () => {
    const request = new NextRequest(`${BASE_URL}/api/auth/sign-out`, { method: "POST", headers: { origin: "https://evil.example" } });
    const response = (await signOut(request)) as import("next/server").NextResponse;
    expect(response.status).toBe(403);
    expect(response.cookies.get("entra-session")).toBeUndefined();
  });

  it("still clears the cookie when Entra is not configured", async () => {
    stubEntraEnv([]);
    const response = (await signOut(new NextRequest(`${BASE_URL}/api/auth/sign-out`, { method: "POST" }))) as import("next/server").NextResponse;
    expect(response.headers.get("location")).toBe("/");
    expect(response.cookies.get("entra-session")).toMatchObject({ value: "", maxAge: 0 });
  });
});
