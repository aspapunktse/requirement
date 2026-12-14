import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { POST as POST_DUPLICATE } from "../[id]/duplicate/route";
import { GET as GET_ONE } from "../[id]/route";

/** Marking a Vendor as a duplicate (#563): relink the open Systems to an active Vendor and retire the duplicate, in one transaction. */

const suffix = `${process.pid}${Date.now()}`;
const TAG = `Qzdp${suffix}`;
const ROLES: Record<string, UserRole> = { owner: "SYSTEM_OWNER", viewer: "VIEWER", cm: "COMPLIANCE_MANAGER", admin: "ADMIN", riskOwner: "RISK_OWNER" };
const users: Record<string, string> = {};
const vendorIds: string[] = [];
const systemIds: string[] = [];

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function makeVendor(label: string, extra: Record<string, unknown> = {}) {
  const vendor = await prisma.vendor.create({ data: { name: `${TAG} ${label}`, ...extra } });
  vendorIds.push(vendor.id);
  return vendor.id;
}
async function makeSystem(label: string, vendorId: string | null, extra: Record<string, unknown> = {}) {
  const system = await prisma.system.create({ data: { name: `Test 563 ${label} ${suffix}`, ownerId: users.owner, status: "ONBOARDED", vendorId, ...extra } });
  systemIds.push(system.id);
  return system.id;
}
const post = (key: string | null, id: string, body: unknown) => POST_DUPLICATE(requestAs(`/api/vendors/${id}/duplicate`, key ? users[key] : null, "POST", body), ctx(id));
const vendorOf = async (systemId: string) => (await prisma.system.findUniqueOrThrow({ where: { id: systemId }, select: { vendorId: true } })).vendorId;
const events = (ids: string[], action: string) => prisma.changeEvent.findMany({ where: { systemId: { in: ids }, action: action as never }, orderBy: { createdAt: "asc" } });

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-563-${key}-${suffix}@example.com`, name: `Test 563 ${key}`, role } })).id;
  }
});

afterAll(async () => {
  await prisma.changeEvent.deleteMany({ where: { systemId: { in: systemIds } } });
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendorChange.deleteMany({ where: { vendorId: { in: vendorIds } } });
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("marking a Vendor as a duplicate (#563)", { timeout: 60_000 }, () => {
  it("relinks the open Systems, leaves the closed-evaluation System, retires the duplicate and records the history", async () => {
    const dup = await makeVendor("Dup A");
    const keep = await makeVendor("Keep A");
    const open = await makeSystem("open A", dup);
    const draft = await makeSystem("draft A", dup, { status: "DRAFT", evaluationStage: "FIRST_ROUND", evaluationStageEnteredAt: new Date() });
    const closed = await makeSystem("closed A", dup, { status: "REJECTED", evaluationClosedAt: new Date() });

    const response = await post("cm", dup, { targetVendorId: keep, reason: "Same supplier" });
    expect(response.status).toBe(200);
    const body = (await response.json()) as Json;
    expect(body.target).toEqual({ id: keep, name: `${TAG} Keep A` });
    expect(body.movedCount).toBe(2);
    expect(body.stayedCount).toBe(1);
    expect(body.moved.map((s: Json) => s.id).sort()).toEqual([open, draft].sort());
    expect(body.stayed.map((s: Json) => s.id)).toEqual([closed]);

    expect(await vendorOf(open)).toBe(keep);
    expect(await vendorOf(draft)).toBe(keep);
    expect(await vendorOf(closed)).toBe(dup);
    const retired = await prisma.vendor.findUniqueOrThrow({ where: { id: dup } });
    expect(retired.retiredAt).not.toBeNull();
    expect(retired.retiredReason).toBe("Same supplier");
    expect(retired.retiredById).toBe(users.cm);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id: keep } })).retiredAt).toBeNull();

    const links = await events([open, draft, closed], "VENDOR_LINK_CHANGED");
    expect(links.map((e) => e.systemId).sort()).toEqual([open, draft].sort());
    expect(links[0].detail).toBe(`Vendor changed from "${TAG} Dup A" to "${TAG} Keep A"`);
    // The System left on the retired duplicate hears of the retirement; the moved ones do not (they no longer have that Vendor).
    const changed = await events([open, draft, closed], "VENDOR_CHANGED");
    expect(changed.map((e) => e.systemId)).toEqual([closed]);
    const history = await prisma.vendorChange.findMany({ where: { vendorId: dup } });
    expect(history).toHaveLength(1);
    expect(history[0].kind).toBe("RETIRED");
    expect(history[0].detail).toContain(`duplicate of "${TAG} Keep A"`);
    expect(history[0].detail).toContain("Same supplier");
  });

  it("refuses a target that is retired, missing or the duplicate itself, and a bad body, without changing anything", async () => {
    const dup = await makeVendor("Dup B");
    const retiredTarget = await makeVendor("Retired B", { retiredAt: new Date(), retiredReason: "gone" });
    const s = await makeSystem("open B", dup);
    const unchanged = async () => {
      expect(await vendorOf(s)).toBe(dup);
      expect((await prisma.vendor.findUniqueOrThrow({ where: { id: dup } })).retiredAt).toBeNull();
      expect(await prisma.vendorChange.count({ where: { vendorId: dup } })).toBe(0);
      expect(await prisma.changeEvent.count({ where: { systemId: s } })).toBe(0);
    };
    expect((await post("admin", dup, { targetVendorId: retiredTarget, reason: "x" })).status).toBe(409);
    expect((await post("admin", dup, { targetVendorId: dup, reason: "x" })).status).toBe(409);
    expect((await post("admin", dup, { targetVendorId: "no-such-vendor", reason: "x" })).status).toBe(404);
    expect((await post("admin", "no-such-vendor", { targetVendorId: dup, reason: "x" })).status).toBe(404);
    const keep = await makeVendor("Keep B");
    expect((await post("admin", dup, { targetVendorId: keep, reason: "  " })).status).toBe(400);
    expect((await post("admin", dup, { reason: "x" })).status).toBe(400);
    expect((await post("admin", dup, { targetVendorId: keep })).status).toBe(400);
    await unchanged();
  });

  it("refuses an already retired duplicate", async () => {
    const dup = await makeVendor("Dup C", { retiredAt: new Date(), retiredReason: "old" });
    const keep = await makeVendor("Keep C");
    const s = await makeSystem("open C", dup);
    expect((await post("admin", dup, { targetVendorId: keep, reason: "x" })).status).toBe(409);
    expect(await vendorOf(s)).toBe(dup);
  });

  it("lets only an Admin or a Compliance Manager do it", async () => {
    const dup = await makeVendor("Dup D");
    const keep = await makeVendor("Keep D");
    const s = await makeSystem("open D", dup);
    expect((await post(null, dup, { targetVendorId: keep, reason: "x" })).status).toBe(401);
    for (const key of ["owner", "viewer", "riskOwner"]) expect((await post(key, dup, { targetVendorId: keep, reason: "x" })).status).toBe(403);
    expect(await vendorOf(s)).toBe(dup);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id: dup } })).retiredAt).toBeNull();
    expect(await prisma.vendorChange.count({ where: { vendorId: dup } })).toBe(0);
    expect(await prisma.changeEvent.count({ where: { systemId: s } })).toBe(0);
    expect((await post("admin", dup, { targetVendorId: keep, reason: "ok" })).status).toBe(200);
    expect(await vendorOf(s)).toBe(keep);
  });

  it("moves a Draft System another owner has too, and names it to a curator (who sees every System)", async () => {
    const dup = await makeVendor("Dup E");
    const keep = await makeVendor("Keep E");
    const draft = await makeSystem("draft E", dup, { status: "DRAFT" });
    const shown = await makeSystem("shown E", dup);
    const body = (await (await post("cm", dup, { targetVendorId: keep, reason: "Same supplier" })).json()) as Json;
    expect(body.movedCount).toBe(2);
    expect(body.moved.map((s: Json) => s.id).sort()).toEqual([draft, shown].sort());
    expect(await vendorOf(draft)).toBe(keep);
    const profile = (await (await GET_ONE(requestAs(`/api/vendors/${keep}`, users.cm, "GET"), ctx(keep))).json()) as Json;
    expect(profile.systems.map((s: Json) => s.id).sort()).toEqual([draft, shown].sort());
  });

  it("a Vendor rename after the merge changes the live name but never the relinked System's events", async () => {
    const dup = await makeVendor("Dup F");
    const keep = await makeVendor("Keep F");
    const s = await makeSystem("open F", dup);
    await post("admin", dup, { targetVendorId: keep, reason: "Same supplier" });
    await prisma.vendor.update({ where: { id: keep }, data: { name: `${TAG} Renamed F` } });
    const [link] = await events([s], "VENDOR_LINK_CHANGED");
    expect(link.detail).toBe(`Vendor changed from "${TAG} Dup F" to "${TAG} Keep F"`);
  });
});
