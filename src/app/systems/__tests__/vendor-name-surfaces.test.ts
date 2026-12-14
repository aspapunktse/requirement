import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { loadSystemsView } from "../systems-data";
import { listAuditChoices } from "@/lib/internal-audits";

/** Read surfaces show a System's vendor under the linked Vendor's live name, and the legacy text for an unresolved row (#561). */

const suffix = `${process.pid}${Date.now()}`;
let adminId: string;
let vendorId: string;
const systemIds: string[] = [];

beforeAll(async () => {
  adminId = (await prisma.user.create({ data: { email: `test-561-surf-${suffix}@example.com`, name: "Test 561 surfaces admin", role: "ADMIN" } })).id;
  vendorId = (await prisma.vendor.create({ data: { name: `Test 561 Surface Vendor ${suffix}` } })).id;
  for (const [key, data] of [
    ["linked", { vendorId, vendor: "Stale legacy name" }],
    ["legacy", { vendor: "Legacy Only Corp" }],
    ["none", {}],
  ] as const) {
    systemIds.push((await prisma.system.create({ data: { name: `Test 561 Surface ${key} ${suffix}`, ownerId: adminId, status: "ONBOARDED", ...data } })).id);
  }
});

afterAll(async () => {
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendor.deleteMany({ where: { id: vendorId } });
  await prisma.user.deleteMany({ where: { id: adminId } });
});

describe("the vendor a System shows on read surfaces", { timeout: 30_000 }, () => {
  const names = async () => {
    const view = await loadSystemsView({ id: adminId, role: "ADMIN", name: "Test 561 surfaces admin" });
    return systemIds.map((id) => view.rows.find((row) => row.id === id)?.vendor);
  };

  it("uses the linked Vendor's name, the legacy text for an unlinked row, and null for none", async () => {
    expect(await names()).toEqual([`Test 561 Surface Vendor ${suffix}`, "Legacy Only Corp", null]);
  });

  it("follows a rename of the shared Vendor at once", async () => {
    await prisma.vendor.update({ where: { id: vendorId }, data: { name: `Test 561 Renamed Vendor ${suffix}` } });
    expect((await names())[0]).toBe(`Test 561 Renamed Vendor ${suffix}`);
  });

  it("does the same in the Internal Audit choices", async () => {
    const choices = await listAuditChoices();
    const byId = new Map(choices.systems.map((system) => [system.id, system.vendor]));
    expect(systemIds.map((id) => byId.get(id))).toEqual([`Test 561 Renamed Vendor ${suffix}`, "Legacy Only Corp", null]);
  });
});
