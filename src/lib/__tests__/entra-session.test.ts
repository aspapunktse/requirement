// @vitest-environment node
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE, isDevAuthStubEnabled, resolveUserFromCookies } from "@/lib/acting-user";
import { authenticate, authorize } from "@/lib/api-authz";
import { openSession, sealFlow, sealSession } from "@/lib/entra-session";
import { OTHER_TENANT, SESSION_SECRET, TENANT, stubEntraEnv } from "@/test/entra-provider";

const OID = "5e5e5e5e-5f5f-4a0a-8b0b-5c5c5c5c5c5c";
const PREFIX = "Test Entra Session ";

let linked: User;
let stubTarget: User;

beforeAll(async () => {
  linked = await prisma.user.create({
    data: { name: `${PREFIX}Linked`, email: "test-entra-session-linked@example.test", role: "ADMIN", entraTenantId: TENANT, entraObjectId: OID },
  });
  stubTarget = await prisma.user.create({ data: { name: `${PREFIX}Stub`, email: "test-entra-session-stub@example.test", role: "VIEWER" } });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.$disconnect();
});

const identity = () => ({ userId: linked.id, oid: OID, tid: TENANT });
const reqWith = (cookies: Record<string, string>) =>
  new NextRequest("http://localhost/api/users", {
    headers: { cookie: Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; ") },
  });
const sessionRequest = async (overrides: Partial<ReturnType<typeof identity>> = {}, now?: number) =>
  reqWith({ "entra-session": await sealSession(SESSION_SECRET, { ...identity(), ...overrides }, now) });

describe("with the stub off and Entra configured", () => {
  beforeEach(() => stubEntraEnv());

  it("a valid session resolves to its User, through authenticate and authorize", async () => {
    const auth = await authenticate(await sessionRequest());
    expect("user" in auth && auth.user.id).toBe(linked.id);
    const admin = await authorize(await sessionRequest(), ["ADMIN"]);
    expect("user" in admin && admin.user.id).toBe(linked.id);
    const viewerOnly = await authorize(await sessionRequest(), ["VIEWER"]);
    expect("response" in viewerOnly && viewerOnly.response.status).toBe(403);
  });

  it("an expired session is a 401", async () => {
    const nineHoursAgo = Math.floor(Date.now() / 1000) - 9 * 3600;
    const auth = await authenticate(await sessionRequest({}, nineHoursAgo));
    expect("response" in auth && auth.response.status).toBe(401);
  });

  it("a session just inside its 8 hours still works", async () => {
    const sevenHoursAgo = Math.floor(Date.now() / 1000) - 7 * 3600;
    const auth = await authenticate(await sessionRequest({}, sevenHoursAgo));
    expect("user" in auth).toBe(true);
  });

  it("a tampered session is a 401", async () => {
    const token = await sealSession(SESSION_SECRET, identity());
    const auth = await authenticate(reqWith({ "entra-session": token.slice(0, -4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA") }));
    expect("response" in auth && auth.response.status).toBe(401);
  });

  it("a session sealed with another secret, or a flow cookie replayed as a session, is a 401", async () => {
    const other = await sealSession("another-secret-that-is-also-32-characters-long", identity());
    expect("response" in (await authenticate(reqWith({ "entra-session": other })))).toBe(true);
    const flow = await sealFlow(SESSION_SECRET, { state: "s", nonce: "n", codeVerifier: "v", returnTo: "/home" });
    expect("response" in (await authenticate(reqWith({ "entra-session": flow })))).toBe(true);
  });

  it("an unsigned (alg none) token and plain text are refused", async () => {
    const none = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: linked.id, oid: OID, tid: TENANT, exp: 9999999999 })).toString("base64url")}.`;
    expect(await openSession(SESSION_SECRET, none)).toBeNull();
    expect(await openSession(SESSION_SECRET, linked.id)).toBeNull();
    expect("response" in (await authenticate(reqWith({ "entra-session": linked.id })))).toBe(true);
  });

  it("a session whose oid or tid no longer matches the row is a 401", async () => {
    const wrongOid = await authenticate(await sessionRequest({ oid: "0c0c0c0c-0d0d-4e0e-8f0f-0a0a0a0a0a0a" }));
    expect("response" in wrongOid && wrongOid.response.status).toBe(401);
    const wrongTid = await authenticate(await sessionRequest({ tid: OTHER_TENANT }));
    expect("response" in wrongTid && wrongTid.response.status).toBe(401);
  });

  it("a session for a User with no Entra identity (a stub-only row) is a 401", async () => {
    const auth = await authenticate(await sessionRequest({ userId: stubTarget.id }));
    expect("response" in auth && auth.response.status).toBe(401);
  });

  it("a User deactivated after signing in is a 401 on the next request, and back again once reactivated", async () => {
    const request = await sessionRequest();
    expect("user" in (await authenticate(request))).toBe(true);
    await prisma.user.update({ where: { id: linked.id }, data: { deactivatedAt: new Date() } });
    try {
      const auth = await authenticate(request);
      expect("response" in auth && auth.response.status).toBe(401);
    } finally {
      await prisma.user.update({ where: { id: linked.id }, data: { deactivatedAt: null } });
    }
    expect("user" in (await authenticate(request))).toBe(true);
  });

  it("ignores the acting-user cookie: with the stub off, only an Entra session acts", async () => {
    expect(isDevAuthStubEnabled()).toBe(false);
    const auth = await authenticate(reqWith({ [ACTING_USER_COOKIE]: stubTarget.id }));
    expect("response" in auth && auth.response.status).toBe(401);
    const both = await authenticate(
      reqWith({ [ACTING_USER_COOKIE]: stubTarget.id, "entra-session": await sealSession(SESSION_SECRET, identity()) }),
    );
    expect("user" in both && both.user.id).toBe(linked.id);
  });
});

describe("with the stub off and Entra not (fully) configured: nobody resolves", () => {
  it.each([
    ["nothing set", [] as never[]],
    ["partial", ["AUTH_ENTRA_TENANT_ID", "AUTH_SESSION_SECRET"] as const],
  ])("%s", async (_name, only) => {
    // A session sealed before the configuration was lost is worthless without the full configuration.
    const token = await sealSession(SESSION_SECRET, identity());
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubEntraEnv([...only]);
    const auth = await authenticate(reqWith({ "entra-session": token, [ACTING_USER_COOKIE]: stubTarget.id }));
    expect("response" in auth && auth.response.status).toBe(401);
    expect(await resolveUserFromCookies((name) => ({ "entra-session": token, [ACTING_USER_COOKIE]: stubTarget.id })[name])).toBeNull();
  });
});

describe("with the stub on: behaviour unchanged", () => {
  it("the acting-user cookie still works, outside production", async () => {
    stubEntraEnv();
    vi.stubEnv("NODE_ENV", "test");
    expect(isDevAuthStubEnabled()).toBe(true);
    const auth = await authenticate(reqWith({ [ACTING_USER_COOKIE]: stubTarget.id }));
    expect("user" in auth && auth.user.id).toBe(stubTarget.id);
  });

  it("an Entra session is ignored, and the acting-user cookie decides", async () => {
    stubEntraEnv();
    vi.stubEnv("NODE_ENV", "test");
    const token = await sealSession(SESSION_SECRET, identity());
    const onlyEntra = await authenticate(reqWith({ "entra-session": token }));
    expect("response" in onlyEntra && onlyEntra.response.status).toBe(401);
    const both = await authenticate(reqWith({ "entra-session": token, [ACTING_USER_COOKIE]: stubTarget.id }));
    expect("user" in both && both.user.id).toBe(stubTarget.id);
  });

  it("works with no Entra variables at all, as today's deployment does", async () => {
    stubEntraEnv([]);
    vi.stubEnv("NODE_ENV", "test");
    const auth = await authenticate(reqWith({ [ACTING_USER_COOKIE]: stubTarget.id }));
    expect("user" in auth && auth.user.id).toBe(stubTarget.id);
  });

  it("the rule itself: on outside production, and in production only with ALLOW_DEV_AUTH_STUB=true", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isDevAuthStubEnabled()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_DEV_AUTH_STUB", "");
    expect(isDevAuthStubEnabled()).toBe(false);
    vi.stubEnv("ALLOW_DEV_AUTH_STUB", "true");
    expect(isDevAuthStubEnabled()).toBe(true);
    vi.stubEnv("ALLOW_DEV_AUTH_STUB", "1");
    expect(isDevAuthStubEnabled()).toBe(false);
  });
});
