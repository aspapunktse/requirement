import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";
import { POST as POST_STATUS } from "../[id]/status/route";

/** The shared Vendor record (#561): create with a likely-match prompt, curate, retire and reactivate, history, and who sees what. */

const suffix = `${process.pid}${Date.now()}`;
// Letters only, so no other test file's Vendor looks like these names; the digits make each run's names its own.
const TAG = `Qzxv${suffix}`;
const ROLES: Record<string, UserRole> = {
  owner: "SYSTEM_OWNER",
  other: "SYSTEM_OWNER",
  viewer: "VIEWER",
  cm: "COMPLIANCE_MANAGER",
  admin: "ADMIN",
  riskOwner: "RISK_OWNER",
  auditor: "INTERNAL_AUDITOR",
};
const users: Record<string, string> = {};
const vendorIds: string[] = [];
const systemIds: string[] = [];
let onboardedId: string;
let draftOtherId: string;
let draftOwnId: string;
let vendorId: string;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (response: Response) => response.json();

async function makeVendor(name: string, extra: Record<string, unknown> = {}) {
  const vendor = await prisma.vendor.create({ data: { name, ...extra } });
  vendorIds.push(vendor.id);
  return vendor.id;
}

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-561-${key}-${suffix}@example.com`, name: `Test 561 ${key}`, role } })).id;
  }
  vendorId = await makeVendor(`${TAG} Alpha Cloud`, { websiteUrl: "https://alpha.example", createdById: users.admin });
  const make = async (name: string, ownerId: string, status: "DRAFT" | "ONBOARDED", sensitivityLevel: number | null) => {
    const system = await prisma.system.create({ data: { name, ownerId, status, vendorId, sensitivityLevel } });
    systemIds.push(system.id);
    return system.id;
  };
  onboardedId = await make(`Test 561 Onboarded ${suffix}`, users.other, "ONBOARDED", null);
  draftOtherId = await make(`Test 561 Secret Draft ${suffix}`, users.other, "DRAFT", null);
  draftOwnId = await make(`Test 561 Own Draft ${suffix}`, users.owner, "DRAFT", null);
});

afterAll(async () => {
  await prisma.changeEvent.deleteMany({ where: { systemId: { in: systemIds } } });
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

const counts = async () => ({
  vendors: await prisma.vendor.count({ where: { id: { in: vendorIds } } }),
  all: await prisma.vendor.count({ where: { name: { startsWith: TAG } } }),
  changes: await prisma.vendorChange.count({ where: { actorId: { in: Object.values(users) } } }),
  events: await prisma.changeEvent.count({ where: { systemId: { in: systemIds } } }),
});

describe("POST /api/vendors: create", { timeout: 30_000 }, () => {
  it.each([
    ["owner", "Orchid Labs"],
    ["other", "Basalt Works"],
    ["cm", "Cedar Foods"],
    ["admin", "Delta Mining"],
    ["riskOwner", "Ember Optics"],
  ])("lets %s create a minimal Vendor and writes a CREATED history row", async (who, base) => {
    const name = `${TAG} ${base}`;
    const response = await POST(requestAs("/api/vendors", users[who], "POST", { name: `  ${name}  `, websiteUrl: "https://x.example", trustUrl: "https://trust.x.example" }));
    expect(response.status).toBe(201);
    const { vendor } = await json(response);
    vendorIds.push(vendor.id);
    expect(vendor).toMatchObject({ name, websiteUrl: "https://x.example", trustUrl: "https://trust.x.example", retired: false });
    const row = await prisma.vendor.findUniqueOrThrow({ where: { id: vendor.id }, include: { changes: true } });
    expect(row.createdById).toBe(users[who]);
    expect(row.changes.map((c) => [c.kind, c.actorId])).toEqual([["CREATED", users[who]]]);
  });

  it.each(["viewer", "auditor"])("refuses %s with 403 and creates nothing", async (who) => {
    const before = await counts();
    const response = await POST(requestAs("/api/vendors", users[who], "POST", { name: `${TAG} Refused ${who}` }));
    expect(response.status).toBe(403);
    expect(await counts()).toEqual(before);
  });

  it("refuses an unauthenticated request with 401 and creates nothing", async () => {
    const before = await counts();
    expect((await POST(requestAs("/api/vendors", null, "POST", { name: `${TAG} Anon` }))).status).toBe(401);
    expect(await counts()).toEqual(before);
  });

  it.each([
    ["a blank name", { name: "   " }],
    ["no name", {}],
    ["a name over 200 characters", { name: "n".repeat(201) }],
    ["a javascript: website", { name: `${TAG} Bad`, websiteUrl: "javascript:alert(1)" }],
    ["an ftp: trust page", { name: `${TAG} Bad`, trustUrl: "ftp://x.example" }],
  ])("refuses %s with 400 and creates nothing", async (_label, body) => {
    const before = await counts();
    const response = await POST(requestAs("/api/vendors", users.owner, "POST", body));
    expect(response.status).toBe(400);
    expect(typeof (await json(response)).error).toBe("string");
    expect(await counts()).toEqual(before);
  });

  it("answers a name that resembles an existing Vendor with 409 and the matches, writing nothing", async () => {
    const before = await counts();
    const response = await POST(requestAs("/api/vendors", users.owner, "POST", { name: `${TAG.toUpperCase()} alpha cloud inc.` }));
    expect(response.status).toBe(409);
    const body = await json(response);
    expect(body.matches).toEqual([expect.objectContaining({ id: vendorId, name: `${TAG} Alpha Cloud`, match: "same", retired: false })]);
    expect(await counts()).toEqual(before);
  });

  it("flags a close spelling and a longer name as matches, and a retired Vendor as retired", async () => {
    const retired = await makeVendor(`${TAG} Retiredco`, { retiredAt: new Date(), retiredReason: "Gone" });
    const close = await POST(requestAs("/api/vendors", users.owner, "POST", { name: `${TAG} Alpha Clod` }));
    expect(close.status).toBe(409);
    expect((await json(close)).matches[0]).toMatchObject({ id: vendorId, match: "close" });
    const longer = await POST(requestAs("/api/vendors", users.owner, "POST", { name: `${TAG} Retiredco Europe` }));
    expect(longer.status).toBe(409);
    expect((await json(longer)).matches[0]).toMatchObject({ id: retired, match: "contains", retired: true });
  });

  it("creates a distinct Vendor with the same name when the body says createAnyway, and keeps both", async () => {
    const name = `${TAG} Alpha Cloud`;
    const response = await POST(requestAs("/api/vendors", users.owner, "POST", { name, createAnyway: true }));
    expect(response.status).toBe(201);
    const { vendor } = await json(response);
    vendorIds.push(vendor.id);
    expect(vendor.id).not.toBe(vendorId);
    expect(await prisma.vendor.count({ where: { name } })).toBe(2);
  });

  it("does not match an unrelated name", async () => {
    const response = await POST(requestAs("/api/vendors", users.owner, "POST", { name: `${TAG} Wholly Different Supplier` }));
    expect(response.status).toBe(201);
    vendorIds.push((await json(response)).vendor.id);
  });
});

describe("GET /api/vendors and /api/vendors/[id]: visibility and counts", { timeout: 30_000 }, () => {
  const list = async (who: string, query = "") => {
    const response = await GET(requestAs(`/api/vendors?q=${encodeURIComponent(`${TAG} Alpha Cloud`)}${query}`, users[who], "GET"));
    expect(response.status).toBe(200);
    return (await json(response)).vendors as { id: string; name: string; systemCount: number }[];
  };
  const countOf = async (who: string) => (await list(who)).find((v) => v.id === vendorId)?.systemCount;
  const profile = async (who: string) => {
    const response = await GET_ONE(requestAs(`/api/vendors/${vendorId}`, users[who], "GET"), ctx(vendorId));
    expect(response.status).toBe(200);
    return json(response);
  };

  it("requires a signed-in User", async () => {
    expect((await GET(requestAs("/api/vendors", null, "GET"))).status).toBe(401);
    expect((await GET_ONE(requestAs(`/api/vendors/${vendorId}`, null, "GET"), ctx(vendorId))).status).toBe(401);
  });

  it.each([
    ["admin", 3],
    ["cm", 3],
    ["riskOwner", 3],
    ["auditor", 3],
    ["other", 2],
    ["owner", 2],
    ["viewer", 1],
  ])("counts for %s only the linked Systems they can see: %i", async (who, expected) => {
    expect(await countOf(who)).toBe(expected);
    const body = await profile(who);
    expect(body.systemCount).toBe(expected);
    expect(body.systems).toHaveLength(expected);
  });

  it("never names a System the viewer can't see, nor counts it by status", async () => {
    const body = await profile("viewer");
    expect(JSON.stringify(body)).not.toContain("Secret Draft");
    expect(JSON.stringify(body)).not.toContain("Own Draft");
    expect(body.systems.map((s: { id: string }) => s.id)).toEqual([onboardedId]);
    expect(body.statusCounts).toEqual({ ONBOARDED: 1 });
    const owner = await profile("owner");
    expect(owner.systems.map((s: { id: string }) => s.id).sort()).toEqual([draftOwnId, onboardedId].sort());
    expect(owner.statusCounts).toEqual({ ONBOARDED: 1, DRAFT: 1 });
    expect(JSON.stringify(owner)).not.toContain("Secret Draft");
    expect(draftOtherId).toBeTruthy();
  });

  it("shows each System's Onboarding Status and Sensitivity Level", async () => {
    const level = await prisma.sensitivityLevel.findFirst({ orderBy: { level: "asc" } });
    if (level) await prisma.system.update({ where: { id: onboardedId }, data: { sensitivityLevel: level.level } });
    const body = await profile("viewer");
    expect(body.systems[0]).toMatchObject({ id: onboardedId, status: "ONBOARDED", sensitivityLevel: level?.level ?? null });
    await prisma.system.update({ where: { id: onboardedId }, data: { sensitivityLevel: null } });
  });

  it("searches Vendor names only: a hidden System's name finds nothing", async () => {
    const response = await GET(requestAs(`/api/vendors?q=${encodeURIComponent(`Secret Draft ${suffix}`)}`, users.viewer, "GET"));
    expect((await json(response)).vendors).toEqual([]);
  });

  it("filters by status and refuses an unknown one", async () => {
    const retiredId = await makeVendor(`${TAG} Alpha Cloud Retired Branch`, { retiredAt: new Date(), retiredReason: "Done" });
    const active = (await list("viewer", "&status=active")).map((v) => v.id);
    const retired = (await list("viewer", "&status=retired")).map((v) => v.id);
    const all = (await list("viewer", "&status=all")).map((v) => v.id);
    expect(active).toContain(vendorId);
    expect(active).not.toContain(retiredId);
    expect(retired).toContain(retiredId);
    expect(retired).not.toContain(vendorId);
    expect(all).toEqual(expect.arrayContaining([vendorId, retiredId]));
    expect((await GET(requestAs("/api/vendors?status=nope", users.viewer, "GET"))).status).toBe(400);
  });

  it("is a 404 for a Vendor that does not exist, and tells only curators they can curate", async () => {
    expect((await GET_ONE(requestAs("/api/vendors/nope", users.admin, "GET"), ctx("nope"))).status).toBe(404);
    expect((await profile("admin")).canCurate).toBe(true);
    expect((await profile("cm")).canCurate).toBe(true);
    expect((await profile("owner")).canCurate).toBe(false);
  });
});

describe("PATCH /api/vendors/[id], POST /api/vendors/[id]/status: curating", { timeout: 30_000 }, () => {
  let id: string;
  let linked: string;
  const events = (systemId: string) => prisma.changeEvent.findMany({ where: { systemId, action: "VENDOR_CHANGED" }, orderBy: { createdAt: "asc" } });
  const changes = () => prisma.vendorChange.findMany({ where: { vendorId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const edit = (who: string | null, body: unknown) => PATCH(requestAs(`/api/vendors/${id}`, who ? users[who] : null, "PATCH", body), ctx(id));
  const setStatus = (who: string | null, body: unknown) => POST_STATUS(requestAs(`/api/vendors/${id}/status`, who ? users[who] : null, "POST", body), ctx(id));

  beforeAll(async () => {
    id = await makeVendor(`${TAG} Curated Corp`, { websiteUrl: "https://old.example" });
    const system = await prisma.system.create({ data: { name: `Test 561 Curated Link ${suffix}`, ownerId: users.owner, status: "ONBOARDED", vendorId: id } });
    linked = system.id;
    systemIds.push(linked);
  });

  it.each(["owner", "other", "viewer", "riskOwner", "auditor"])("refuses %s an edit and a retire with 403, changing nothing", async (who) => {
    const before = { vendor: await prisma.vendor.findUniqueOrThrow({ where: { id } }), counts: await counts() };
    expect((await edit(who, { name: "Hijacked" })).status).toBe(403);
    expect((await setStatus(who, { status: "RETIRED", reason: "No" })).status).toBe(403);
    expect(await prisma.vendor.findUniqueOrThrow({ where: { id } })).toEqual(before.vendor);
    expect(await counts()).toEqual(before.counts);
  });

  it("refuses an unauthenticated edit and retire with 401, changing nothing", async () => {
    const before = await counts();
    expect((await edit(null, { name: "Hijacked" })).status).toBe(401);
    expect((await setStatus(null, { status: "RETIRED", reason: "No" })).status).toBe(401);
    expect(await counts()).toEqual(before);
  });

  it.each([
    ["an empty body", {}],
    ["a blank name", { name: " " }],
    ["a non-http website", { websiteUrl: "javascript:alert(1)" }],
  ])("refuses an edit with %s with 400, changing nothing", async (_label, body) => {
    const before = await counts();
    expect((await edit("admin", body)).status).toBe(400);
    expect(await counts()).toEqual(before);
  });

  it("edits the shared name and URLs for an Admin and a Compliance Manager, with history and an event on every linked System", async () => {
    const response = await edit("cm", { name: `${TAG} Curated Renamed`, websiteUrl: "https://new.example", trustUrl: "https://trust.example" });
    expect(response.status).toBe(200);
    expect((await json(response)).vendor).toMatchObject({ name: `${TAG} Curated Renamed`, websiteUrl: "https://new.example", trustUrl: "https://trust.example" });
    const history = await changes();
    expect(history.at(-1)).toMatchObject({ kind: "EDITED", actorId: users.cm });
    expect(history.at(-1)!.detail).toContain(`Name: "${TAG} Curated Corp" → "${TAG} Curated Renamed"`);
    expect(history.at(-1)!.detail).toContain('Website: "https://old.example" → "https://new.example"');
    const logged = await events(linked);
    expect(logged).toHaveLength(1);
    expect(logged[0].actorId).toBe(users.cm);
    expect(logged[0].detail).toContain("edited");
    // Live: the System reads the new name through its link, and the legacy column was never touched.
    const system = await prisma.system.findUniqueOrThrow({ where: { id: linked }, include: { vendorRecord: true } });
    expect(system.vendorRecord?.name).toBe(`${TAG} Curated Renamed`);
    expect(system.vendor).toBeNull();
    expect((await edit("admin", { websiteUrl: null })).status).toBe(200);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id } })).websiteUrl).toBeNull();
  });

  it("writes nothing when an edit changes nothing", async () => {
    const before = await counts();
    expect((await edit("admin", { name: `${TAG} Curated Renamed` })).status).toBe(200);
    expect(await counts()).toEqual(before);
  });

  it("retires with a reason, keeps the existing link, records history and events, and hides the Vendor from the active list", async () => {
    expect((await setStatus("admin", { status: "RETIRED", reason: "  " })).status).toBe(400);
    expect((await setStatus("admin", { status: "RETIRED" })).status).toBe(400);
    expect((await setStatus("admin", { status: "GONE", reason: "x" })).status).toBe(400);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id } })).retiredAt).toBeNull();

    const response = await setStatus("admin", { status: "RETIRED", reason: "Contract ended" });
    expect(response.status).toBe(200);
    const row = await prisma.vendor.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ retiredById: users.admin, retiredReason: "Contract ended" });
    expect(row.retiredAt).not.toBeNull();
    expect((await prisma.system.findUniqueOrThrow({ where: { id: linked } })).vendorId).toBe(id);
    expect((await changes()).at(-1)).toMatchObject({ kind: "RETIRED", actorId: users.admin, detail: "Retired: Contract ended" });
    expect((await events(linked)).at(-1)!.detail).toContain("retired");
    const active = await GET(requestAs(`/api/vendors?status=active&q=${encodeURIComponent(TAG + " Curated")}`, users.viewer, "GET"));
    expect((await json(active)).vendors).toEqual([]);
  });

  it("refuses to retire a retired Vendor, writing nothing", async () => {
    const before = await counts();
    expect((await setStatus("admin", { status: "RETIRED", reason: "Again" })).status).toBe(409);
    expect(await counts()).toEqual(before);
  });

  it("reactivates, clearing the retirement fields and keeping both reasons in the history", async () => {
    expect((await setStatus("cm", { status: "ACTIVE", reason: "Renewed" })).status).toBe(200);
    expect(await prisma.vendor.findUniqueOrThrow({ where: { id } })).toMatchObject({ retiredAt: null, retiredById: null, retiredReason: null });
    expect((await changes()).map((c) => c.kind)).toEqual(["CREATED", "EDITED", "EDITED", "RETIRED", "REACTIVATED"].filter((k) => k !== "CREATED"));
    expect((await changes()).map((c) => c.detail)).toEqual(expect.arrayContaining(["Retired: Contract ended", "Reactivated: Renewed"]));
    expect((await setStatus("cm", { status: "ACTIVE", reason: "Again" })).status).toBe(409);
  });

  it("shows the history on the profile, newest first, with who did it", async () => {
    const body = await json(await GET_ONE(requestAs(`/api/vendors/${id}`, users.viewer, "GET"), ctx(id)));
    expect(body.history[0]).toMatchObject({ kind: "REACTIVATED", who: "Test 561 cm" });
    expect(body.history.map((h: { kind: string }) => h.kind)).toEqual(["REACTIVATED", "RETIRED", "EDITED", "EDITED"]);
  });

  it("is a 404 for a Vendor that does not exist", async () => {
    expect((await PATCH(requestAs("/api/vendors/nope", users.admin, "PATCH", { name: "X" }), ctx("nope"))).status).toBe(404);
    expect((await POST_STATUS(requestAs("/api/vendors/nope/status", users.admin, "POST", { status: "RETIRED", reason: "x" }), ctx("nope"))).status).toBe(404);
  });
});
