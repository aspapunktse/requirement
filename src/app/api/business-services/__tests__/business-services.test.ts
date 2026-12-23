import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";

/**
 * The Business Service record (#650, slice 1 of #558): who reads and edits, what must exist, the one primary System, the history and
 * that none of it touches Control Inheritance. Fixtures are `Test 650 ...` and removed in afterAll.
 */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  riskOwner: "RISK_OWNER",
  owner: "SYSTEM_OWNER",
  sysOwner: "SYSTEM_OWNER",
  stranger: "VIEWER",
  deactivated: "SYSTEM_OWNER",
};
const users: Record<string, string> = {};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const serviceIds: string[] = [];
let sysA: string; // onboarded, owned by sysOwner
let sysB: string; // onboarded, owned by owner
let sysC: string; // onboarded, owned by admin
let draftSys: string; // a draft owned by admin: hidden from `owner` (a System Owner)
let vendorId: string;
let otherVendorId: string;
let retiredVendorId: string;

const dep = (systemId: string, role = "SUPPORTING", rto = 4, rpo = 30) => ({ systemId, role, recoveryTimeHours: rto, recoveryPointMinutes: rpo });
const vdep = (id: string, role = "EXTERNAL_PROVIDER", rto = 12, rpo = 60) => ({ vendorId: id, role, recoveryTimeHours: rto, recoveryPointMinutes: rpo });
const body = (extra: Record<string, unknown> = {}) => ({
  name: `Test 650 Payroll ${suffix}`,
  summary: "Monthly salary runs",
  ownerId: users.owner,
  recoveryTimeHours: 8,
  recoveryPointMinutes: 60,
  tier: "CRITICAL",
  maxOutageHours: 24,
  impact: { financial: "HIGH", legal: "CRITICAL", safety: "LOW", reputation: "MODERATE", note: "A missed run breaches the agreement" },
  systems: [dep(sysB, "PRIMARY", 8, 60)],
  vendors: [],
  ...extra,
});
const create = async (userKey: string | null, extra: Record<string, unknown> = {}) => {
  const response = await POST(requestAs("/api/business-services", userKey ? users[userKey] : null, "POST", body(extra)));
  const json = await response.json();
  if (response.status === 201) serviceIds.push(json.service.id);
  return { status: response.status, json };
};
const patch = async (userKey: string | null, id: string, payload: unknown) => {
  const response = await PATCH(requestAs(`/api/business-services/${id}`, userKey ? users[userKey] : null, "PATCH", payload), ctx(id));
  return { status: response.status, json: await response.json() };
};
const read = async (userKey: string | null, id: string) => {
  const response = await GET_ONE(requestAs(`/api/business-services/${id}`, userKey ? users[userKey] : null, "GET"), ctx(id));
  return { status: response.status, json: await response.json() };
};
const count = () => prisma.businessService.count({ where: { name: { contains: suffix } } });
const snapshot = async (id: string) =>
  JSON.stringify(await prisma.businessService.findUnique({ where: { id }, include: { systems: { orderBy: { systemId: "asc" } }, vendors: { orderBy: { vendorId: "asc" } }, history: { orderBy: { id: "asc" } } } }));

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-650-${key}-${suffix}@example.com`, name: `Test 650 ${key}`, role, deactivatedAt: key === "deactivated" ? new Date() : null } })).id;
  }
  sysA = (await prisma.system.create({ data: { name: `Test 650 A ${suffix}`, ownerId: users.sysOwner, status: "ONBOARDED" } })).id;
  sysB = (await prisma.system.create({ data: { name: `Test 650 B ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
  sysC = (await prisma.system.create({ data: { name: `Test 650 C ${suffix}`, ownerId: users.admin, status: "ONBOARDED" } })).id;
  draftSys = (await prisma.system.create({ data: { name: `Test 650 Secret Draft ${suffix}`, ownerId: users.admin, status: "DRAFT" } })).id;
  vendorId = (await prisma.vendor.create({ data: { name: `Qzxw650 Active ${suffix}` } })).id;
  otherVendorId = (await prisma.vendor.create({ data: { name: `Qzxw650 Other ${suffix}` } })).id;
  retiredVendorId = (await prisma.vendor.create({ data: { name: `Qzxw650 Retired ${suffix}`, retiredAt: new Date(), retiredReason: "Test" } })).id;
});

afterAll(async () => {
  await prisma.businessService.deleteMany({ where: { id: { in: serviceIds } } });
  await prisma.businessService.deleteMany({ where: { name: { contains: suffix } } });
  await prisma.changeEvent.deleteMany({ where: { actorId: { in: Object.values(users) } } });
  await prisma.system.deleteMany({ where: { id: { in: [sysA, sysB, sysC, draftSys] } } });
  await prisma.vendor.deleteMany({ where: { id: { in: [vendorId, otherVendorId, retiredVendorId] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("creating a Business Service", () => {
  it("records the service, its System and Vendor dependencies with targets and roles, and a CREATED history row", async () => {
    const { status, json } = await create("owner", { systems: [dep(sysB, "PRIMARY", 8, 60), dep(sysA, "DATA_SOURCE", 24, 240)], vendors: [vdep(vendorId)] });
    expect(status).toBe(201);
    expect(json.service).toMatchObject({ tier: "CRITICAL", recoveryTimeHours: 8, recoveryPointMinutes: 60, maxOutageHours: 24, canEdit: true, hasPrimary: true, hiddenSystemCount: 0 });
    expect(json.service.impact).toMatchObject({ financial: "HIGH", legal: "CRITICAL", reputation: "MODERATE", note: "A missed run breaches the agreement" });
    expect(json.service.primarySystem).toEqual({ id: sysB, name: `Test 650 B ${suffix}` });
    expect(json.service.systems.map((s: { systemId: string; role: string; recoveryTimeHours: number }) => [s.systemId, s.role, s.recoveryTimeHours])).toEqual([[sysB, "PRIMARY", 8], [sysA, "DATA_SOURCE", 24]]);
    expect(json.service.vendors[0]).toMatchObject({ vendorId, role: "EXTERNAL_PROVIDER", recoveryTimeHours: 12, recoveryPointMinutes: 60 });
    const history = await prisma.businessServiceHistory.findMany({ where: { serviceId: json.service.id } });
    expect(history.map((h) => [h.kind, h.actorId])).toEqual([["CREATED", users.owner]]);
  });

  it("allows a service with no dependencies yet", async () => {
    const { status, json } = await create("owner", { systems: [], vendors: [] });
    expect(status).toBe(201);
    expect(json.service).toMatchObject({ hasPrimary: false, systems: [], vendors: [] });
  });

  it("refuses an unsigned request with 401 and changes nothing", async () => {
    const before = await count();
    expect((await create(null)).status).toBe(401);
    expect(await count()).toBe(before);
  });

  it.each([
    ["no primary System", { systems: [dep(sysB, "SUPPORTING")] }],
    ["two primary Systems", { systems: [dep(sysB, "PRIMARY"), dep(sysA, "PRIMARY")] }],
    ["only Vendors", { systems: [], vendors: [vdep(vendorId)] }],
    ["a Vendor with the Primary role", { vendors: [vdep(vendorId, "PRIMARY")] }],
    ["the same System twice", { systems: [dep(sysB, "PRIMARY"), dep(sysB, "SUPPORTING")] }],
    ["the same Vendor twice", { vendors: [vdep(vendorId), vdep(vendorId)] }],
    ["a negative recovery time", { systems: [dep(sysB, "PRIMARY", -1, 0)] }],
    ["a fractional recovery time", { systems: [dep(sysB, "PRIMARY", 1.5, 0)] }],
    ["a fractional recovery point", { systems: [dep(sysB, "PRIMARY", 1, 0.5)] }],
    ["a missing recovery point", { systems: [{ systemId: sysB, role: "PRIMARY", recoveryTimeHours: 1 }] }],
    ["a negative service target", { recoveryTimeHours: -2 }],
    ["an unknown recovery role", { systems: [dep(sysB, "BACKUP")] }],
    ["an unknown tier", { tier: "MINOR" }],
    ["a blank name", { name: "   " }],
    ["a missing impact note", { impact: { financial: "LOW", legal: "LOW", safety: "LOW", reputation: "LOW", note: "" } }],
    ["an unknown field", { surprise: true }],
  ])("refuses %s with 400 and writes nothing", async (_label, extra) => {
    const before = await count();
    expect((await create("owner", extra)).status).toBe(400);
    expect(await count()).toBe(before);
  });

  it("refuses a dependency on a System or Vendor that does not exist, a System the creator can't see and a retired Vendor", async () => {
    const before = await count();
    expect((await create("owner", { systems: [dep("missing-system", "PRIMARY")] })).json.error).toMatch(/System does not exist/);
    expect((await create("owner", { systems: [dep(sysB, "PRIMARY")], vendors: [vdep("missing-vendor")] })).json.error).toMatch(/Vendor does not exist/);
    expect((await create("owner", { systems: [dep(draftSys, "PRIMARY")] })).json.error).toMatch(/System does not exist/);
    const retired = await create("owner", { vendors: [vdep(retiredVendorId)] });
    expect(retired.status).toBe(400);
    expect(retired.json.error).toMatch(/retired/);
    expect(await count()).toBe(before);
  });

  it("lets only an Admin or a Risk Owner name someone else as owner, and only an active owner", async () => {
    const before = await count();
    expect((await create("stranger", { ownerId: users.owner })).status).toBe(403);
    expect((await create("riskOwner", { ownerId: users.deactivated })).status).toBe(400);
    expect(await count()).toBe(before);
    expect((await create("riskOwner", { ownerId: users.owner })).status).toBe(201);
    expect((await create("admin", { ownerId: users.owner })).status).toBe(201);
  });
});

describe("reading Business Services", () => {
  let id: string;
  beforeAll(async () => {
    id = (await create("owner", { name: `Test 650 Readable ${suffix}`, systems: [dep(sysB, "PRIMARY"), dep(sysA, "SUPPORTING")] })).json.service.id;
  });

  it("lets the owner, a Risk Owner, an Admin and the owner of a depended-on System read it, but only the editors see the history", async () => {
    for (const key of ["owner", "riskOwner", "admin", "sysOwner"]) {
      const result = await read(key, id);
      expect(result.status).toBe(200);
      expect(Array.isArray(result.json.service.history)).toBe(["owner", "riskOwner", "admin"].includes(key));
      expect(result.json.service.canEdit).toBe(key !== "sysOwner");
    }
  });

  it("gives anyone else, and an unsigned request, nothing", async () => {
    expect((await read("stranger", id)).status).toBe(404);
    expect((await read(null, id)).status).toBe(401);
    expect((await read("owner", "missing-id")).status).toBe(404);
  });

  it("lists only the services the viewer may read", async () => {
    const list = async (key: string) => {
      const response = await GET(requestAs("/api/business-services", users[key], "GET"));
      return ((await response.json()).services as { id: string }[]).map((s) => s.id);
    };
    expect(await list("owner")).toContain(id);
    expect(await list("sysOwner")).toContain(id);
    expect(await list("riskOwner")).toContain(id);
    expect(await list("stranger")).not.toContain(id);
    expect((await GET(requestAs("/api/business-services", null, "GET"))).status).toBe(401);
  });
});

describe("changing a Business Service", () => {
  let id: string;
  beforeAll(async () => {
    id = (await create("owner", { name: `Test 650 Editable ${suffix}`, systems: [dep(sysB, "PRIMARY", 8, 60), dep(sysA, "SUPPORTING", 4, 30)], vendors: [vdep(vendorId)] })).json.service.id;
  });

  it("lets the owner, a Risk Owner and an Admin edit, each with one EDITED history row", async () => {
    for (const [key, change] of [["owner", { summary: "Salary by the owner" }], ["riskOwner", { summary: "Salary by a Risk Owner" }], ["admin", { summary: "Salary by an Admin" }]] as const) {
      const before = await prisma.businessServiceHistory.count({ where: { serviceId: id } });
      const result = await patch(key, id, change);
      expect(result.status).toBe(200);
      expect(result.json).toMatchObject({ changed: true, service: { summary: change.summary } });
      const rows = await prisma.businessServiceHistory.findMany({ where: { serviceId: id }, orderBy: { createdAt: "asc" } });
      expect(rows).toHaveLength(before + 1);
      expect(rows[rows.length - 1]).toMatchObject({ kind: "EDITED", actorId: users[key], detail: "Summary changed" });
    }
  });

  it("refuses a reader who may not edit with 403, anyone else with 404 and an unsigned request with 401, and changes nothing", async () => {
    const before = await snapshot(id);
    expect((await patch("sysOwner", id, { name: `Test 650 Hijack ${suffix}` })).status).toBe(403);
    expect((await patch("stranger", id, { name: `Test 650 Hijack ${suffix}` })).status).toBe(404);
    expect((await patch(null, id, { name: `Test 650 Hijack ${suffix}` })).status).toBe(401);
    expect((await patch("sysOwner", id, { systems: [] , vendors: [] })).status).toBe(403);
    expect(await snapshot(id)).toBe(before);
  });

  it("refuses a bad request with 400 and changes nothing", async () => {
    const before = await snapshot(id);
    for (const payload of [{}, { surprise: 1 }, { recoveryTimeHours: -1 }, { systems: [dep(sysB, "PRIMARY"), dep(sysA, "PRIMARY")] }, { systems: [dep(sysA, "SUPPORTING")] }, { systems: [], vendors: [vdep(vendorId)] }, { systems: [dep("missing-system", "PRIMARY")] }, { ownerId: users.deactivated }]) {
      expect((await patch("owner", id, payload)).status).toBe(400);
    }
    expect(await snapshot(id)).toBe(before);
  });

  it("changes nothing and writes no history when nothing differs", async () => {
    const before = await snapshot(id);
    const result = await patch("owner", id, { name: `Test 650 Editable ${suffix}`, recoveryTimeHours: 8 });
    expect(result.status).toBe(200);
    expect(result.json.changed).toBe(false);
    expect(await snapshot(id)).toBe(before);
  });

  it("moves the primary System to another one in a single edit", async () => {
    const result = await patch("owner", id, { systems: [dep(sysB, "STANDBY", 8, 60), dep(sysA, "PRIMARY", 4, 30)] });
    expect(result.status).toBe(200);
    expect(result.json.service.primarySystem.id).toBe(sysA);
    expect(await prisma.businessServiceSystem.count({ where: { serviceId: id, role: "PRIMARY" } })).toBe(1);
    const last = (await prisma.businessServiceHistory.findMany({ where: { serviceId: id }, orderBy: { createdAt: "desc" } }))[0];
    expect(last.detail).toBe("Systems: 2 changed; Primary System changed");
    expect(last.detail).not.toContain(`Test 650`);
    await patch("owner", id, { systems: [dep(sysB, "PRIMARY", 8, 60), dep(sysA, "SUPPORTING", 4, 30)] });
  });

  it("replaces the dependencies and records Vendors by name and Systems only by count", async () => {
    const result = await patch("owner", id, { systems: [dep(sysB, "PRIMARY", 8, 60), dep(sysC, "STANDBY", 12, 0)], vendors: [vdep(otherVendorId, "UPSTREAM_FEED", 2, 0)] });
    expect(result.status).toBe(200);
    expect(result.json.service.systems.map((s: { systemId: string }) => s.systemId).sort()).toEqual([sysB, sysC].sort());
    const last = (await prisma.businessServiceHistory.findMany({ where: { serviceId: id }, orderBy: { createdAt: "desc" } }))[0];
    expect(last.detail).toContain("Systems: 1 added, 1 removed");
    expect(last.detail).toContain(`Vendors: added Qzxw650 Other ${suffix}; removed Qzxw650 Active ${suffix}`);
    expect(last.detail).not.toContain(`Test 650 C`);
  });

  it("keeps a retired Vendor already linked but refuses to link one", async () => {
    await prisma.businessServiceVendor.create({ data: { serviceId: id, vendorId: retiredVendorId, role: "SUPPORTING", recoveryTimeHours: 1, recoveryPointMinutes: 1 } });
    const keep = await patch("owner", id, { vendors: [vdep(otherVendorId, "UPSTREAM_FEED", 2, 0), { ...vdep(retiredVendorId, "SUPPORTING", 3, 3) }] });
    expect(keep.status).toBe(200);
    expect(keep.json.service.vendors.find((v: { vendorId: string }) => v.vendorId === retiredVendorId)).toMatchObject({ retired: true, recoveryTimeHours: 3 });
    await patch("owner", id, { vendors: [vdep(otherVendorId, "UPSTREAM_FEED", 2, 0)] });
    const before = await snapshot(id);
    const refused = await patch("owner", id, { vendors: [vdep(retiredVendorId)] });
    expect(refused.status).toBe(400);
    expect(refused.json.error).toMatch(/retired/);
    expect(await snapshot(id)).toBe(before);
  });

  it("hands the service over: the previous owner may no longer read it", async () => {
    const handed = (await create("owner", { name: `Test 650 Handover ${suffix}`, systems: [dep(sysC, "PRIMARY")] })).json.service.id;
    const result = await patch("owner", handed, { ownerId: users.stranger });
    expect(result.status).toBe(200);
    expect(result.json.canRead).toBe(false);
    expect((await read("owner", handed)).status).toBe(404);
    expect((await read("stranger", handed)).status).toBe(200);
  });
});

describe("a vendor-only change keeps the dependency set complete", () => {
  it("refuses Vendors on a service with no System and changes nothing", async () => {
    const id = (await create("owner", { name: `Test 650 Empty ${suffix}`, systems: [], vendors: [] })).json.service.id;
    const before = await snapshot(id);
    const result = await patch("owner", id, { vendors: [vdep(vendorId)] });
    expect(result.status).toBe(400);
    expect(await snapshot(id)).toBe(before);
  });

  it("still works on a valid service", async () => {
    const id = (await create("owner", { name: `Test 650 VendorOnly ${suffix}`, systems: [dep(sysB, "PRIMARY")] })).json.service.id;
    expect((await patch("owner", id, { vendors: [vdep(vendorId)] })).status).toBe(200);
    expect(await prisma.businessServiceVendor.count({ where: { serviceId: id } })).toBe(1);
  });

  it("after the primary was cascade-deleted, allows removing a Vendor and refuses adding one", async () => {
    const doomed = (await prisma.system.create({ data: { name: `Test 650 Doomed2 ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
    const id = (await create("owner", { name: `Test 650 NoPrimary ${suffix}`, systems: [dep(doomed, "PRIMARY"), dep(sysA, "STANDBY")], vendors: [vdep(vendorId), vdep(otherVendorId)] })).json.service.id;
    await prisma.system.delete({ where: { id: doomed } });
    const before = await snapshot(id);
    expect((await patch("owner", id, { vendors: [vdep(vendorId), vdep(otherVendorId), vdep(retiredVendorId)] })).status).toBe(400);
    expect(await snapshot(id)).toBe(before);
    expect((await patch("owner", id, { vendors: [vdep(vendorId, "SUPPORTING", 1, 1)] })).status).toBe(200);
    expect(await prisma.businessServiceVendor.count({ where: { serviceId: id } })).toBe(1);
  });
});

describe("the primary System in the database", () => {
  it("refuses a second primary System even when the code is bypassed, and a Vendor with the Primary role", async () => {
    const id = (await create("owner", { name: `Test 650 Index ${suffix}`, systems: [dep(sysB, "PRIMARY")] })).json.service.id;
    await expect(prisma.businessServiceSystem.create({ data: { serviceId: id, systemId: sysA, role: "PRIMARY", recoveryTimeHours: 1, recoveryPointMinutes: 1 } })).rejects.toThrow();
    await expect(prisma.businessServiceVendor.create({ data: { serviceId: id, vendorId, role: "PRIMARY", recoveryTimeHours: 1, recoveryPointMinutes: 1 } })).rejects.toThrow();
    await expect(prisma.businessServiceSystem.create({ data: { serviceId: id, systemId: sysA, role: "STANDBY", recoveryTimeHours: -1, recoveryPointMinutes: 1 } })).rejects.toThrow();
    expect(await prisma.businessServiceSystem.count({ where: { serviceId: id } })).toBe(1);
  });
});

describe("Systems the viewer can't see", () => {
  let id: string;
  beforeAll(async () => {
    // Created by an Admin, who sees every System; the owner is a System Owner, who doesn't see another owner's draft.
    id = (await create("admin", { name: `Test 650 Hidden ${suffix}`, ownerId: users.owner, systems: [dep(draftSys, "PRIMARY", 6, 10), dep(sysB, "SUPPORTING", 2, 2)] })).json.service.id;
  });

  it("counts them for the owner and never names them", async () => {
    const { json } = await read("owner", id);
    expect(JSON.stringify(json)).not.toContain("Secret Draft");
    expect(json.service).toMatchObject({ hiddenSystemCount: 1, hasPrimary: true, primarySystem: null });
    expect(json.service.systems.map((s: { systemId: string }) => s.systemId)).toEqual([sysB]);
    const admin = (await read("admin", id)).json.service;
    expect(admin.hiddenSystemCount).toBe(0);
    expect(admin.primarySystem.id).toBe(draftSys);
  });

  it("keeps them when the owner edits, keeps the primary they hold, and records counts only", async () => {
    expect((await patch("owner", id, { name: `Test 650 Hidden renamed ${suffix}` })).status).toBe(200);
    const result = await patch("owner", id, { systems: [dep(sysB, "SUPPORTING", 3, 3), dep(sysA, "STANDBY", 5, 5)] });
    expect(result.status).toBe(200);
    expect(await prisma.businessServiceSystem.findUnique({ where: { serviceId_systemId: { serviceId: id, systemId: draftSys } } })).toMatchObject({ role: "PRIMARY", recoveryTimeHours: 6 });
    const history = await prisma.businessServiceHistory.findMany({ where: { serviceId: id } });
    expect(history.map((h) => h.detail).join("|")).not.toContain("Secret Draft");
  });

  it("refuses a second primary beside the one the owner can't see, and refuses sending the hidden System", async () => {
    const before = await snapshot(id);
    expect((await patch("owner", id, { systems: [dep(sysB, "PRIMARY")] })).status).toBe(400);
    expect((await patch("owner", id, { systems: [dep(draftSys, "PRIMARY")] })).status).toBe(400);
    expect((await patch("owner", id, { systems: [dep(sysB, "SUPPORTING"), dep(draftSys, "STANDBY")] })).status).toBe(400);
    expect(await snapshot(id)).toBe(before);
  });

  it("lets an Admin or a Risk Owner, who see every System, move the primary", async () => {
    const result = await patch("riskOwner", id, { systems: [dep(draftSys, "STANDBY", 6, 10), dep(sysB, "PRIMARY", 3, 3), dep(sysA, "STANDBY", 5, 5)] });
    expect(result.status).toBe(200);
    expect(result.json.service.primarySystem.id).toBe(sysB);
  });

  it("refuses to newly link a System the editor can't see", async () => {
    const owned = (await create("owner", { name: `Test 650 NoDraft ${suffix}`, systems: [dep(sysB, "PRIMARY")] })).json.service.id;
    const before = await snapshot(owned);
    expect((await patch("owner", owned, { systems: [dep(sysB, "PRIMARY"), dep(draftSys, "SUPPORTING")] })).status).toBe(400);
    expect(await snapshot(owned)).toBe(before);
  });
});

describe("deleting a System", () => {
  it("is not blocked: the dependency goes with it and the service reads no primary System until an editor picks one", async () => {
    const doomed = (await prisma.system.create({ data: { name: `Test 650 Doomed ${suffix}`, ownerId: users.owner, status: "ONBOARDED" } })).id;
    const id = (await create("owner", { name: `Test 650 Orphan ${suffix}`, systems: [dep(doomed, "PRIMARY", 1, 1), dep(sysA, "STANDBY", 2, 2)] })).json.service.id;
    await prisma.system.delete({ where: { id: doomed } });
    const view = (await read("owner", id)).json.service;
    expect(view).toMatchObject({ hasPrimary: false, primarySystem: null });
    expect(view.systems.map((s: { systemId: string }) => s.systemId)).toEqual([sysA]);
    expect(await prisma.businessService.count({ where: { id } })).toBe(1);

    // Another edit is not blocked by it; picking a primary fixes it.
    expect((await patch("owner", id, { summary: "Still editable" })).status).toBe(200);
    const fixed = await patch("owner", id, { systems: [dep(sysA, "PRIMARY", 2, 2)] });
    expect(fixed.status).toBe(200);
    expect(fixed.json.service).toMatchObject({ hasPrimary: true });
  });
});

describe("recovery dependencies are not Control Inheritance (ADR 0008)", () => {
  const inheritanceState = async () => {
    const systemIds = [sysA, sysB, sysC];
    return JSON.stringify({
      systems: await prisma.system.findMany({ where: { id: { in: systemIds } }, orderBy: { id: "asc" } }),
      providerDependencies: await prisma.providerDependency.findMany({ where: { OR: [{ dependentId: { in: systemIds } }, { providerId: { in: systemIds } }] } }),
      offerings: await prisma.controlOffering.findMany({ where: { providerId: { in: systemIds } } }),
      assessments: await prisma.controlAssessment.findMany({ where: { systemId: { in: systemIds } } }),
      gates: await prisma.gateDecision.findMany({ where: { systemId: { in: systemIds } } }),
      changeReviews: await prisma.changeReview.findMany({ where: { systemId: { in: systemIds } } }),
      changeEvents: await prisma.changeEvent.findMany({ where: { systemId: { in: systemIds } } }),
      // Only what this file's users wrote: other test files create these rows at the same time.
      organizationImplementations: await prisma.organizationControlImplementation.count({ where: { updatedById: { in: Object.values(users) } } }),
    });
  };

  it("changes no Control Inheritance, Control Assessment, gate, ATO, Change Review or Change Event when a service with dependencies is created and edited", async () => {
    const before = await inheritanceState();
    const id = (await create("owner", { name: `Test 650 Inheritance ${suffix}`, systems: [dep(sysB, "PRIMARY"), dep(sysA, "STANDBY"), dep(sysC, "DATA_SOURCE")], vendors: [vdep(vendorId)] })).json.service.id;
    expect((await patch("owner", id, { systems: [dep(sysA, "PRIMARY"), dep(sysC, "SUPPORTING")], vendors: [] })).status).toBe(200);
    expect((await patch("admin", id, { recoveryTimeHours: 2, impact: { financial: "LOW", legal: "LOW", safety: "LOW", reputation: "LOW", note: "Lower" } })).status).toBe(200);
    expect(await inheritanceState()).toBe(before);
  });
});
