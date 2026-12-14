import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET } from "../route";
import { POST } from "../link/route";

/** Linking the legacy vendor rows (#562): the grouped report, linking to an existing or a new Vendor, refusals and history. */

const suffix = `${process.pid}${Date.now()}`;
// Letters only (see the Vendor tests): the digits make each run's names its own, so nothing else resembles them.
const TAG = `Qzlv${suffix}`;
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  cm: "COMPLIANCE_MANAGER",
  owner: "SYSTEM_OWNER",
  viewer: "VIEWER",
  riskOwner: "RISK_OWNER",
  auditor: "INTERNAL_AUDITOR",
};
const users: Record<string, string> = {};
const systemIds: string[] = [];
const vendorIds: string[] = [];

async function legacy(name: string, vendor: string | null, extra: Record<string, unknown> = {}) {
  const system = await prisma.system.create({ data: { name: `Test 562 ${name} ${suffix}`, ownerId: users.owner, status: "ONBOARDED", vendor, ...extra } });
  systemIds.push(system.id);
  return system.id;
}
async function makeVendor(name: string, extra: Record<string, unknown> = {}) {
  const vendor = await prisma.vendor.create({ data: { name, ...extra } });
  vendorIds.push(vendor.id);
  return vendor.id;
}
const post = (as: string | null, body: unknown) => POST(requestAs("/api/legacy-vendors/link", as ? users[as] : null, "POST", body));
const events = (ids: string[]) => prisma.changeEvent.findMany({ where: { systemId: { in: ids }, action: "VENDOR_LINK_CHANGED" } });
const rows = (ids: string[]) => prisma.system.findMany({ where: { id: { in: ids } }, select: { id: true, vendor: true, vendorWebsiteUrl: true, vendorTrustUrl: true, vendorId: true }, orderBy: { id: "asc" } });
const mine = async (as = "admin") => {
  const body = await (await GET(requestAs("/api/legacy-vendors", users[as], "GET"))).json();
  return (body.groups as { key: string; name: string; systems: { id: string; closed?: boolean }[]; websiteConflict: boolean; trustConflict: boolean; similarGroups: { name: string }[]; likelyVendors: { id: string; retired: boolean }[] }[]).filter((g) => g.key.startsWith(TAG.toLowerCase()));
};

let a1: string, a2: string, a3: string, b1: string, c1: string, c2: string, d1: string, plain: string;
let activeVendor: string, retiredVendor: string;

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-562-${key}-${suffix}@example.com`, name: `Test 562 ${key}`, role } })).id;
  }
  a1 = await legacy("A1", `${TAG} Alpha Inc.`, { vendorWebsiteUrl: "https://alpha.example", vendorTrustUrl: "https://trust.alpha.example" });
  a2 = await legacy("A2", `${TAG} ALPHA inc`, { vendorWebsiteUrl: "https://alpha.eu" });
  a3 = await legacy("A3", `${TAG} Alpha Inc.`);
  b1 = await legacy("B1", `${TAG} Betta`);
  c1 = await legacy("C1", `${TAG} Betta Labs`);
  c2 = await legacy("C2", `${TAG} Gamma Works`);
  d1 = await legacy("D1", `${TAG} Delta`);
  plain = await legacy("None", null);
  activeVendor = await makeVendor(`${TAG} Delta Active`);
  retiredVendor = await makeVendor(`${TAG} Delta Gone`, { retiredAt: new Date(), retiredReason: "test" });
});

afterAll(async () => {
  await prisma.changeEvent.deleteMany({ where: { systemId: { in: systemIds } } });
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  // Vendors created by the tests carry the tag.
  await prisma.vendorChange.deleteMany({ where: { actorId: { in: Object.values(users) } } });
  await prisma.vendor.deleteMany({ where: { OR: [{ id: { in: vendorIds } }, { name: { startsWith: TAG } }] } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("GET /api/legacy-vendors", { timeout: 30_000 }, () => {
  it.each(["admin", "cm"])("shows %s the groups, conflicts, variants and likely Vendors", async (who) => {
    const groups = await mine(who);
    const alpha = groups.find((g) => g.name.toLowerCase().includes("alpha"))!;
    expect(alpha.systems.map((s) => s.id).sort()).toEqual([a1, a2, a3].sort());
    expect(alpha.websiteConflict).toBe(true);
    expect(alpha.trustConflict).toBe(false);
    const betta = groups.find((g) => g.name.endsWith("Betta"))!;
    // The long shared tag lets other names fall within the edit-distance limit too; the prefix match is the one asserted.
    expect(betta.similarGroups.map((s) => s.name)).toContain(`${TAG} Betta Labs`);
    const delta = groups.find((g) => g.name.endsWith("Delta"))!;
    expect(delta.likelyVendors.map((v) => [v.id, v.retired]).sort()).toEqual([[activeVendor, false], [retiredVendor, true]].sort());
    // A System with no legacy vendor is not a candidate; every fixture System is in exactly one group.
    expect(groups.flatMap((g) => g.systems.map((s) => s.id)).sort()).toEqual([a1, a2, a3, b1, c1, c2, d1].sort());
    expect(groups.flatMap((g) => g.systems.map((s) => s.id))).not.toContain(plain);
  });

  it.each(["owner", "viewer", "riskOwner", "auditor"])("refuses %s", async (who) => {
    expect((await GET(requestAs("/api/legacy-vendors", users[who], "GET"))).status).toBe(403);
  });
  it("refuses a request with no acting user", async () => {
    expect((await GET(requestAs("/api/legacy-vendors", null, "GET"))).status).toBe(401);
  });
});

describe("POST /api/legacy-vendors/link", { timeout: 30_000 }, () => {
  it.each(["owner", "viewer", "riskOwner", "auditor"])("refuses %s and changes nothing", async (who) => {
    const before = { r: await rows([d1]), e: await events([d1]), v: await prisma.vendor.count({ where: { name: { startsWith: TAG } } }) };
    expect((await post(who, { systemIds: [d1], vendorId: activeVendor })).status).toBe(403);
    expect((await post(who, { systemIds: [d1], create: { name: `${TAG} Delta Fresh`, createAnyway: true } })).status).toBe(403);
    expect({ r: await rows([d1]), e: await events([d1]), v: await prisma.vendor.count({ where: { name: { startsWith: TAG } } }) }).toEqual(before);
  });
  it("refuses a request with no acting user", async () => {
    expect((await post(null, { systemIds: [d1], vendorId: activeVendor })).status).toBe(401);
    expect((await rows([d1]))[0].vendorId).toBeNull();
  });

  it.each([
    ["no body", undefined],
    ["no Systems", { systemIds: [], vendorId: "x" }],
    ["neither target", { systemIds: [d1] }],
    ["both targets", { systemIds: [d1], vendorId: activeVendor, create: { name: "X" } }],
    ["an unknown field", { systemIds: [d1], vendorId: activeVendor, extra: 1 }],
    ["a bad URL", { systemIds: [d1], create: { name: "X", websiteUrl: "not a url" } }],
  ])("refuses %s with 400 and writes nothing", async (_label, body) => {
    expect((await post("admin", body)).status).toBe(400);
    expect((await rows([d1]))[0].vendorId).toBeNull();
    expect(await events([d1])).toHaveLength(0);
  });

  it("refuses a retired target and a missing Vendor, leaving the Systems unlinked", async () => {
    expect((await post("admin", { systemIds: [d1], vendorId: retiredVendor })).status).toBe(400);
    expect((await post("admin", { systemIds: [d1], vendorId: "no-such-vendor" })).status).toBe(404);
    expect((await rows([d1]))[0].vendorId).toBeNull();
    expect(await events([d1])).toHaveLength(0);
  });

  it("refuses the whole request when one System is missing, already linked or has no legacy vendor", async () => {
    const linkedBefore = await legacy("Linked", `${TAG} Linked`, { vendorId: activeVendor });
    for (const [bad, status] of [[linkedBefore, 409], [plain, 409], ["no-such-system", 404]] as const) {
      const before = await rows([d1, linkedBefore, plain]);
      expect((await post("admin", { systemIds: [d1, bad], vendorId: activeVendor })).status).toBe(status);
      expect(await rows([d1, linkedBefore, plain])).toEqual(before);
      expect(await events([d1, linkedBefore, plain])).toHaveLength(0);
    }
    // Creating a Vendor from legacy values is rolled back too.
    expect((await post("admin", { systemIds: [d1, linkedBefore], create: { name: `${TAG} Rolled Back`, createAnyway: true } })).status).toBe(409);
    expect(await prisma.vendor.count({ where: { name: `${TAG} Rolled Back` } })).toBe(0);
  });

  it("refuses a batch holding a closed System, before creating a Vendor or updating anything, but lists it", async () => {
    const closedId = await legacy("Closed", `${TAG} Closed Co`, { status: "REJECTED", evaluationClosedAt: new Date() });
    const openId = await legacy("Open", `${TAG} Closed Co`);
    const group = (await mine()).find((g) => g.name.endsWith("Closed Co"))!;
    expect(group.systems.map((s) => s.id).sort()).toEqual([closedId, openId].sort());
    expect((group.systems as { id: string; closed: boolean }[]).find((s) => s.id === closedId)!.closed).toBe(true);
    const before = { r: await rows([closedId, openId]), v: await prisma.vendor.count({ where: { name: { startsWith: TAG } } }) };
    expect((await post("admin", { systemIds: [openId, closedId], vendorId: activeVendor })).status).toBe(409);
    expect((await post("admin", { systemIds: [openId, closedId], create: { name: `${TAG} Closed Co`, createAnyway: true } })).status).toBe(409);
    expect({ r: await rows([closedId, openId]), v: await prisma.vendor.count({ where: { name: { startsWith: TAG } } }) }).toEqual(before);
    expect(await events([closedId, openId])).toHaveLength(0);
    // The open System alone still links.
    expect((await post("admin", { systemIds: [openId], vendorId: activeVendor })).status).toBe(200);
  });

  it("links a subset to an existing active Vendor, keeping the legacy strings, one event each, and drops it from the list", async () => {
    const before = await rows([a1, a2]);
    const response = await post("cm", { systemIds: [a1, a2], vendorId: activeVendor });
    expect(response.status).toBe(200);
    expect((await response.json()).linked).toBe(2);
    const after = await rows([a1, a2]);
    expect(after.map((r) => r.vendorId)).toEqual([activeVendor, activeVendor]);
    const legacyOnly = (list: typeof after) => list.map((r) => [r.vendor, r.vendorWebsiteUrl, r.vendorTrustUrl]);
    expect(legacyOnly(after)).toEqual(legacyOnly(before));
    const logged = await events([a1, a2]);
    expect(logged).toHaveLength(2);
    expect(logged.every((e) => e.actorId === users.cm && e.detail === `Vendor changed from none to "${TAG} Delta Active"`)).toBe(true);
    // The split group keeps its other System.
    const groups = await mine();
    const alpha = groups.find((g) => g.name.toLowerCase().includes("alpha"))!;
    expect(alpha.systems.map((s) => s.id)).toEqual([a3]);
    expect(alpha.websiteConflict).toBe(false);
  });

  it("refuses to link a System that is already linked, and does not change its Vendor", async () => {
    const other = await makeVendor(`${TAG} Other`);
    expect((await post("admin", { systemIds: [a1], vendorId: other })).status).toBe(409);
    expect((await rows([a1]))[0].vendorId).toBe(activeVendor);
  });

  it("creates a Vendor from the legacy values and links the group; a likely match needs createAnyway", async () => {
    const created = await post("admin", { systemIds: [b1, c1], create: { name: `${TAG} Betta`, websiteUrl: "https://betta.example" } });
    // No Vendor resembles "Betta" yet, so it is created.
    expect(created.status).toBe(201);
    const { vendor } = await created.json();
    expect(vendor).toMatchObject({ name: `${TAG} Betta`, websiteUrl: "https://betta.example", trustUrl: null });
    vendorIds.push(vendor.id);
    expect((await rows([b1, c1])).map((r) => r.vendorId)).toEqual([vendor.id, vendor.id]);
    expect((await rows([b1, c1])).map((r) => r.vendor).sort()).toEqual([`${TAG} Betta`, `${TAG} Betta Labs`]);
    expect(await events([b1, c1])).toHaveLength(2);
    const history = await prisma.vendorChange.findMany({ where: { vendorId: vendor.id } });
    expect(history.map((h) => [h.kind, h.actorId])).toEqual([["CREATED", users.admin]]);

    // Now "Gamma Works" has no match, but a name close to the new Vendor does.
    const sim = await post("admin", { systemIds: [c2], create: { name: `${TAG} Bettta` } });
    expect(sim.status).toBe(409);
    const body = await sim.json();
    expect(body.matches.map((m: { id: string }) => m.id)).toContain(vendor.id);
    expect((await rows([c2]))[0].vendorId).toBeNull();
    expect(await events([c2])).toHaveLength(0);
    expect(await prisma.vendor.count({ where: { name: `${TAG} Bettta` } })).toBe(0);

    const anyway = await post("admin", { systemIds: [c2], create: { name: `${TAG} Bettta`, createAnyway: true } });
    expect(anyway.status).toBe(201);
    expect((await rows([c2]))[0].vendorId).toBe((await anyway.json()).vendor.id);
  });

  it("works with no legacy rows left among the fixtures (report has none of them)", async () => {
    await post("admin", { systemIds: [a3, d1], vendorId: activeVendor });
    // Only the closed System, which stays listed but can't be linked, is left.
    expect((await mine()).map((g) => g.name.replace(`${TAG} `, ""))).toEqual(["Closed Co"]);
  });
});

describe("scripts/check-vendor-migration.ts", { timeout: 120_000 }, () => {
  it("reports the groups and writes nothing", async () => {
    const id = await legacy("Script", `${TAG} Scripted`, { vendorWebsiteUrl: "https://a.example" });
    await legacy("Script2", `${TAG} Scripted`, { vendorWebsiteUrl: "https://b.example" });
    const snapshot = async () => ({
      systems: await prisma.system.findMany({ where: { id: { in: systemIds } }, orderBy: { id: "asc" } }),
      vendors: await prisma.vendor.count(),
      events: await prisma.changeEvent.count({ where: { systemId: { in: systemIds } } }),
      changes: await prisma.vendorChange.count(),
    });
    const before = await snapshot();
    const out = execFileSync("npx", ["tsx", "scripts/check-vendor-migration.ts"], { encoding: "utf8", env: process.env });
    expect(out).toContain(`${TAG} Scripted: 2 System(s)`);
    expect(out).toContain("CONFLICT, website: https://a.example | https://b.example");
    expect(out).toContain("Nothing was written.");
    expect(await snapshot()).toEqual(before);
    expect((await rows([id]))[0].vendorId).toBeNull();
  });
});
