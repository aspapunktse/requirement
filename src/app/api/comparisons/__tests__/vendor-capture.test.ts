import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { outcomeSnapshotSchema } from "@/lib/comparison-outcome";
import { requestAs } from "@/test/provider-fixtures";
import { GET as readOne } from "../[id]/route";
import { DELETE as reopen, POST as record } from "../[id]/outcome/route";
import { POST as POST_DUPLICATE } from "../../vendors/[id]/duplicate/route";

/** A closed Comparison keeps the Vendor each Candidate had when the outcome was recorded (#563, #358). */

const suffix = `${process.pid}-${Date.now()}`;
const TAG = `Qzcap${suffix.replace(/\D/g, "")}`;
let ownerId: string;
let adminId: string;
const vendorIds: string[] = [];
const systemIds: string[] = [];
const comparisonIds: string[] = [];
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeAll(async () => {
  ownerId = (await prisma.user.create({ data: { email: `test-563c-owner-${suffix}@example.com`, name: "Test 563c owner", role: "SYSTEM_OWNER" } })).id;
  adminId = (await prisma.user.create({ data: { email: `test-563c-admin-${suffix}@example.com`, name: "Test 563c admin", role: "ADMIN" } })).id;
});
afterAll(async () => {
  await prisma.comparison.deleteMany({ where: { id: { in: comparisonIds } } });
  await prisma.changeEvent.deleteMany({ where: { systemId: { in: systemIds } } });
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendorChange.deleteMany({ where: { vendorId: { in: vendorIds } } });
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } });
  await prisma.user.deleteMany({ where: { id: { in: [ownerId, adminId] } } });
});

async function setup(label: string) {
  const vendor = (await prisma.vendor.create({ data: { name: `${TAG} ${label} Old` } })).id;
  vendorIds.push(vendor);
  const make = async (n: string, over: Record<string, unknown>) => {
    const system = await prisma.system.create({
      data: { name: `Test 563c ${label} ${n} ${suffix}`, ownerId, status: "DRAFT", evaluationStage: "FIRST_ROUND", evaluationStageEnteredAt: new Date(), ...over },
    });
    systemIds.push(system.id);
    return system.id;
  };
  const linked = await make("linked", { vendorId: vendor });
  const legacy = await make("legacy", { vendor: `${TAG} legacy text` });
  const none = await make("none", {});
  const comparison = await prisma.comparison.create({
    data: { name: `Test 563c ${label} ${suffix}`, ownerId, candidates: { create: [linked, legacy, none].map((systemId) => ({ systemId, addedById: ownerId })) } },
  });
  comparisonIds.push(comparison.id);
  return { vendor, linked, legacy, none, id: comparison.id };
}
const view = async (id: string) => ((await (await readOne(requestAs(`/api/comparisons/${id}`, adminId, "GET"), ctx(id))).json()) as Json).comparison as Json;
const vendorShown = (comparison: Json, systemId: string) => (comparison.candidates as Json[]).find((c) => c.systemId === systemId)?.vendor;
const closeIt = (id: string) => record(requestAs(`/api/comparisons/${id}/outcome`, adminId, "POST", { chosenSystemId: null, comment: "None fits" }), ctx(id));

describe("Vendor captured at closure (#563)", { timeout: 60_000 }, () => {
  it("captures each Candidate's Vendor, and a rename, a relink and a retirement afterwards leave the closed Comparison unchanged", async () => {
    const s = await setup("A");
    expect((await closeIt(s.id)).status).toBe(200);
    const row = await prisma.comparison.findUniqueOrThrow({ where: { id: s.id } });
    const snapshot = outcomeSnapshotSchema.parse(row.outcomeSnapshot);
    expect(snapshot.vendors?.[s.linked]).toEqual({ id: s.vendor, name: `${TAG} A Old` });
    expect(snapshot.vendors?.[s.legacy]).toEqual({ id: null, name: `${TAG} legacy text` });
    expect(snapshot.vendors?.[s.none]).toEqual({ id: null, name: null });

    await prisma.vendor.update({ where: { id: s.vendor }, data: { name: `${TAG} A Renamed` } });
    const keep = (await prisma.vendor.create({ data: { name: `${TAG} A Keep` } })).id;
    vendorIds.push(keep);
    await prisma.system.update({ where: { id: s.none }, data: { vendorId: keep } });
    await prisma.system.update({ where: { id: s.linked }, data: { vendorId: keep } });
    const shown = await view(s.id);
    expect(vendorShown(shown, s.linked)).toBe(`${TAG} A Old`);
    expect(vendorShown(shown, s.legacy)).toBe(`${TAG} legacy text`);
    expect(vendorShown(shown, s.none)).toBeNull();
  });

  it("is unchanged by marking the Vendor as a duplicate", async () => {
    const s = await setup("B");
    await closeIt(s.id);
    const keep = (await prisma.vendor.create({ data: { name: `${TAG} B Keep` } })).id;
    vendorIds.push(keep);
    const response = await POST_DUPLICATE(requestAs(`/api/vendors/${s.vendor}/duplicate`, adminId, "POST", { targetVendorId: keep, reason: "Same supplier" }), ctx(s.vendor));
    expect(response.status).toBe(200);
    expect((await prisma.system.findUniqueOrThrow({ where: { id: s.linked } })).vendorId).toBe(keep);
    expect(vendorShown(await view(s.id), s.linked)).toBe(`${TAG} B Old`);
  });

  it("shows the live Vendor on a snapshot recorded before the capture, and invents nothing", async () => {
    const s = await setup("C");
    await closeIt(s.id);
    const row = await prisma.comparison.findUniqueOrThrow({ where: { id: s.id } });
    const { vendors: _vendors, ...earlier } = row.outcomeSnapshot as Json; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(outcomeSnapshotSchema.safeParse(earlier).success).toBe(true);
    await prisma.comparison.update({ where: { id: s.id }, data: { outcomeSnapshot: earlier } });
    await prisma.vendor.update({ where: { id: s.vendor }, data: { name: `${TAG} C Renamed` } });
    const shown = await view(s.id);
    expect(vendorShown(shown, s.linked)).toBe(`${TAG} C Renamed`);
    expect(vendorShown(shown, s.legacy)).toBe(`${TAG} legacy text`);
  });

  it("reopening clears the capture; closing again captures the Vendor as it is then", async () => {
    const s = await setup("D");
    await closeIt(s.id);
    await prisma.vendor.update({ where: { id: s.vendor }, data: { name: `${TAG} D Renamed` } });
    expect((await reopen(requestAs(`/api/comparisons/${s.id}/outcome`, adminId, "DELETE"), ctx(s.id))).status).toBe(200);
    expect((await prisma.comparison.findUniqueOrThrow({ where: { id: s.id } })).outcomeSnapshot).toBeNull();
    expect(vendorShown(await view(s.id), s.linked)).toBe(`${TAG} D Renamed`);
    await closeIt(s.id);
    const snapshot = outcomeSnapshotSchema.parse((await prisma.comparison.findUniqueOrThrow({ where: { id: s.id } })).outcomeSnapshot);
    expect(snapshot.vendors?.[s.linked]?.name).toBe(`${TAG} D Renamed`);
  });
});
