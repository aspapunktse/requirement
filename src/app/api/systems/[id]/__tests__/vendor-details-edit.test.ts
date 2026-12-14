import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { PATCH } from "../details/route";

/** Editing the Vendor link, service, data location and contract details in System details (#357, #561). */

const suffix = `${process.pid}-${Date.now()}`;
const EMAIL = (key: string) => `test-357-${key}-${suffix}@example.com`;
let ownerId: string;
let otherId: string;
let adminId: string;
let flaggedFacetId: string;
let plainFacetId: string;
let systemId: string;
let vendorA: string;
let vendorB: string;
let retiredVendor: string;

function patch(userId: string | null, body: unknown) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return PATCH(
    new NextRequest(`http://localhost/api/systems/${systemId}/details`, { method: "PATCH", headers, body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: systemId }) },
  );
}

beforeAll(async () => {
  ownerId = (await prisma.user.create({ data: { email: EMAIL("owner"), name: "Test 357 owner", role: "SYSTEM_OWNER" } })).id;
  otherId = (await prisma.user.create({ data: { email: EMAIL("other"), name: "Test 357 other", role: "SYSTEM_OWNER" } })).id;
  adminId = (await prisma.user.create({ data: { email: EMAIL("admin"), name: "Test 357 admin", role: "ADMIN" } })).id;
  flaggedFacetId = (await prisma.deploymentFacet.create({ data: { name: `Test 357 Flagged ${suffix}`, requiresVendorDetails: true } })).id;
  plainFacetId = (await prisma.deploymentFacet.create({ data: { name: `Test 357 Plain ${suffix}` } })).id;
  vendorA = (await prisma.vendor.create({ data: { name: `Test 357 Vendor A ${suffix}` } })).id;
  vendorB = (await prisma.vendor.create({ data: { name: `Test 357 Vendor B ${suffix}` } })).id;
  retiredVendor = (await prisma.vendor.create({ data: { name: `Test 357 Retired ${suffix}`, retiredAt: new Date(), retiredReason: "Test" } })).id;
});

afterAll(async () => {
  await prisma.deploymentFacet.deleteMany({ where: { id: { in: [flaggedFacetId, plainFacetId] } } });
  await prisma.vendor.deleteMany({ where: { id: { in: [vendorA, vendorB, retiredVendor] } } });
  await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId, adminId] } } });
});

async function makeSystem(facetId: string, data: Record<string, unknown> = {}) {
  const system = await prisma.system.create({
    data: {
      name: "Test 357 System",
      ownerId,
      status: "ONBOARDED",
      vendorId: vendorA,
      serviceUrl: "https://app.example.com",
      deploymentFacets: { connect: [{ id: facetId }] },
      ...data,
    },
  });
  systemId = system.id;
}

afterEach(async () => {
  await prisma.changeEvent.deleteMany({ where: { systemId } });
  await prisma.system.deleteMany({ where: { id: systemId } });
});

const events = () => prisma.changeEvent.findMany({ where: { systemId, action: "SYSTEM_DETAILS_CHANGED" } });
const row = () => prisma.system.findUniqueOrThrow({ where: { id: systemId } });

describe("PATCH /api/systems/[id]/details with About the system details (#357)", { timeout: 30_000 }, () => {
  describe("on a System with a Deployment Facet that needs vendor details", () => {
    beforeEach(() => makeSystem(flaggedFacetId));

    it.each([["owner"], ["admin"]])("lets the %s set every detail and logs one Change Event with old and new values", async (who) => {
      const response = await patch(who === "owner" ? ownerId : adminId, {
        serviceUrl: "https://app.acme.example",
        productPlan: "Premium",
        dataLocation: "SWEDEN",
        dataProcessingAgreement: "SIGNED",
        contractReference: "C-1",
        contractRenewalDate: "2027-06-30",
        noticePeriodMonths: 6,
      });
      expect(response.status).toBe(200);
      const system = await row();
      expect(system).toMatchObject({
        serviceUrl: "https://app.acme.example",
        productPlan: "Premium",
        dataLocation: "SWEDEN",
        dataProcessingAgreement: "SIGNED",
        contractReference: "C-1",
        noticePeriodMonths: 6,
        status: "ONBOARDED",
      });
      expect(system.contractRenewalDate?.toISOString().slice(0, 10)).toBe("2027-06-30");
      const logged = await events();
      expect(logged).toHaveLength(1);
      const detail = logged[0].detail!;
      expect(detail).toContain("https://app.example.com");
      expect(detail).toContain("https://app.acme.example");
      expect(detail).toContain("C-1");
      expect(detail).toContain("6 months");
    });

    it.each([
      ["a javascript: URL", { serviceUrl: "javascript:alert(1)" }],
      ["a Vendor that does not exist", { vendorId: "no-such-vendor" }],
      ["a retired Vendor", { vendorId: "RETIRED" }],
      ["a blank Vendor id", { vendorId: "  " }],
      ["an unknown data location", { dataLocation: "MARS" }],
      ["an unknown agreement status", { dataProcessingAgreement: "MAYBE" }],
      ["a notice period of 121", { noticePeriodMonths: 121 }],
      ["a notice period of -1", { noticePeriodMonths: -1 }],
      ["a fractional notice period", { noticePeriodMonths: 2.5 }],
      ["an impossible date", { contractRenewalDate: "2027-13-01" }],
    ])("refuses %s with 400 and changes nothing", async (_label, body) => {
      const before = await row();
      expect((await patch(ownerId, { ...body, ...("vendorId" in body && body.vendorId === "RETIRED" ? { vendorId: retiredVendor } : {}), productPlan: "Changed" })).status).toBe(400);
      expect(await row()).toEqual(before);
      expect(await events()).toHaveLength(0);
    });

    it.each([
      ["Vendor link", { vendorId: null }],
      ["service URL", { serviceUrl: "  " }],
      ["service URL as null", { serviceUrl: null }],
    ])("refuses clearing the %s with 400 and changes nothing", async (_label, body) => {
      const before = await row();
      const response = await patch(ownerId, { ...body, contractReference: "Changed" });
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatch(/active Vendor and a service URL/);
      expect(await row()).toEqual(before);
      expect(await events()).toHaveLength(0);
    });

    it("refuses a non-owner with 403 and an unauthenticated request with 401, changing nothing", async () => {
      const before = await row();
      expect((await patch(otherId, { productPlan: "Nope" })).status).toBe(403);
      expect((await patch(null, { productPlan: "Nope" })).status).toBe(401);
      expect(await row()).toEqual(before);
      expect(await events()).toHaveLength(0);
    });

    it("refuses with 409 once the evaluation is closed, and changes nothing", async () => {
      await prisma.system.update({ where: { id: systemId }, data: { evaluationClosedAt: new Date() } });
      const before = await row();
      expect((await patch(ownerId, { productPlan: "Late" })).status).toBe(409);
      expect(await row()).toEqual(before);
      expect(await events()).toHaveLength(0);
    });
  });

  it("does not block a legacy flagged System that lacks a Vendor and service URL from editing other fields", async () => {
    await makeSystem(flaggedFacetId, { vendorId: null, serviceUrl: null });
    expect((await patch(ownerId, { productPlan: "Plan", description: "Text" })).status).toBe(200);
    expect(await row()).toMatchObject({ productPlan: "Plan", description: "Text", vendorId: null, serviceUrl: null });
    expect(await events()).toHaveLength(1);
  });

  it("keeps an unresolved legacy row (legacy strings, no link) as it is and accepts unrelated edits", async () => {
    await makeSystem(flaggedFacetId, { vendorId: null, vendor: "Legacy Corp", vendorWebsiteUrl: "https://legacy.example", vendorTrustUrl: "https://trust.legacy.example" });
    expect((await patch(ownerId, { productPlan: "Plan" })).status).toBe(200);
    expect(await row()).toMatchObject({ productPlan: "Plan", vendorId: null, vendor: "Legacy Corp", vendorWebsiteUrl: "https://legacy.example", vendorTrustUrl: "https://trust.legacy.example" });
  });

  it("ignores the old free-text vendor fields in a request", async () => {
    await makeSystem(plainFacetId, { vendorId: null });
    expect((await patch(ownerId, { vendor: "Typed", vendorWebsiteUrl: "https://x.example", vendorTrustUrl: "https://y.example", productPlan: "P" })).status).toBe(200);
    expect(await row()).toMatchObject({ vendor: null, vendorWebsiteUrl: null, vendorTrustUrl: null, productPlan: "P" });
  });

  it("allows clearing the Vendor link and service URL when no declared Facet needs them, and logs the link change", async () => {
    await makeSystem(plainFacetId);
    expect((await patch(ownerId, { vendorId: null, serviceUrl: null })).status).toBe(200);
    expect(await row()).toMatchObject({ vendorId: null, serviceUrl: null });
    expect(await events()).toHaveLength(1);
    const links = await prisma.changeEvent.findMany({ where: { systemId, action: "VENDOR_LINK_CHANGED" } });
    expect(links.map((e) => e.detail)).toEqual([`Vendor changed from "Test 357 Vendor A ${suffix}" to none`]);
  });

  describe("linking a Vendor (#561)", () => {
    const linkEvents = () => prisma.changeEvent.findMany({ where: { systemId, action: "VENDOR_LINK_CHANGED" }, orderBy: { createdAt: "asc" } });

    it("links a System that had none, and records who and from what to what", async () => {
      await makeSystem(plainFacetId, { vendorId: null });
      expect((await patch(ownerId, { vendorId: vendorA })).status).toBe(200);
      expect((await row()).vendorId).toBe(vendorA);
      const [link] = await linkEvents();
      expect(link.detail).toBe(`Vendor changed from none to "Test 357 Vendor A ${suffix}"`);
      expect(link.actorId).toBe(ownerId);
      expect(await events()).toHaveLength(0);
    });

    it("moves a System from one active Vendor to another, for the owner and for an Admin", async () => {
      await makeSystem(flaggedFacetId);
      expect((await patch(adminId, { vendorId: vendorB })).status).toBe(200);
      expect((await row()).vendorId).toBe(vendorB);
      expect((await linkEvents()).map((e) => e.detail)).toEqual([`Vendor changed from "Test 357 Vendor A ${suffix}" to "Test 357 Vendor B ${suffix}"`]);
    });

    it("writes nothing when the same Vendor is sent again", async () => {
      await makeSystem(flaggedFacetId);
      expect((await patch(ownerId, { vendorId: vendorA })).status).toBe(200);
      expect(await linkEvents()).toHaveLength(0);
    });

    it("refuses a retired Vendor for a new link with 400 and changes nothing", async () => {
      await makeSystem(plainFacetId);
      const before = await row();
      const response = await patch(ownerId, { vendorId: retiredVendor });
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatch(/retired/);
      expect(await row()).toEqual(before);
      expect(await linkEvents()).toHaveLength(0);
    });

    it("keeps a link valid after its Vendor was retired: unrelated edits still save, even on a flagged System", async () => {
      await makeSystem(flaggedFacetId, { vendorId: retiredVendor });
      expect((await patch(ownerId, { productPlan: "Still fine" })).status).toBe(200);
      expect(await row()).toMatchObject({ vendorId: retiredVendor, productPlan: "Still fine" });
      // Re-sending the retired Vendor it already links to is no change, so it is accepted too.
      expect((await patch(ownerId, { vendorId: retiredVendor, contractReference: "C-9" })).status).toBe(200);
      expect(await linkEvents()).toHaveLength(0);
    });

    it("refuses a non-owner and an unauthenticated link, changing nothing", async () => {
      await makeSystem(plainFacetId, { vendorId: null });
      expect((await patch(otherId, { vendorId: vendorA })).status).toBe(403);
      expect((await patch(null, { vendorId: vendorA })).status).toBe(401);
      expect((await row()).vendorId).toBeNull();
      expect(await linkEvents()).toHaveLength(0);
    });
  });

  it("writes nothing when the details sent equal what is stored", async () => {
    await makeSystem(plainFacetId, { dataLocation: "EU_EEA", noticePeriodMonths: 3 });
    expect((await patch(ownerId, { dataLocation: "EU_EEA", noticePeriodMonths: 3 })).status).toBe(200);
    expect(await events()).toHaveLength(0);
  });
});
