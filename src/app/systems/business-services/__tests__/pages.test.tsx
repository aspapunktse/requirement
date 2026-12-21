import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); }, useRouter: () => ({ push: () => {}, refresh: () => {} }) }));

import BusinessServicesPage from "../page";
import BusinessServicePage from "../[id]/page";
import EditBusinessServicePage from "../[id]/edit/page";
import NewBusinessServicePage from "../new/page";

// The pages (#650, #652).
const suffix = `${process.pid}-${Date.now()}`;

describe("the Business Service pages", () => {
  const ids = { owner: "", stranger: "", other: "", service: "", system: "", draft: "" };

  beforeAll(async () => {
    ids.owner = (await prisma.user.create({ data: { email: `test-650p-owner-${suffix}@example.com`, name: "Test 650p Owner", role: "SYSTEM_OWNER" } })).id;
    ids.stranger = (await prisma.user.create({ data: { email: `test-650p-stranger-${suffix}@example.com`, name: "Test 650p Stranger", role: "VIEWER" } })).id;
    ids.other = (await prisma.user.create({ data: { email: `test-650p-other-${suffix}@example.com`, name: "Test 650p Other", role: "SYSTEM_OWNER" } })).id;
    ids.system = (await prisma.system.create({ data: { name: `Test 650p Visible ${suffix}`, ownerId: ids.owner, status: "ONBOARDED" } })).id;
    ids.draft = (await prisma.system.create({ data: { name: `Test 650p Secret ${suffix}`, ownerId: ids.other, status: "DRAFT" } })).id;
    ids.service = (
      await prisma.businessService.create({
        data: {
          name: `Test 650p Payroll ${suffix}`,
          summary: "Pays salaries",
          ownerId: ids.owner,
          recoveryTimeHours: 8,
          recoveryPointMinutes: 60,
          tier: "CRITICAL",
          maxOutageHours: 24,
          financialImpact: "HIGH",
          legalImpact: "CRITICAL",
          safetyImpact: "LOW",
          reputationImpact: "MODERATE",
          impactNote: "Breach after a day",
          impactAssessedById: ids.owner,
          createdById: ids.owner,
          systems: { create: [{ systemId: ids.system, role: "PRIMARY", recoveryTimeHours: 8, recoveryPointMinutes: 60 }, { systemId: ids.draft, role: "STANDBY", recoveryTimeHours: 2, recoveryPointMinutes: 2 }] },
        },
      })
    ).id;
    await prisma.businessServiceHistory.create({ data: { serviceId: ids.service, kind: "CREATED", detail: "Created it", actorId: ids.owner } });
  });

  afterAll(async () => {
    await prisma.businessService.deleteMany({ where: { id: ids.service } });
    await prisma.system.deleteMany({ where: { id: { in: [ids.system, ids.draft] } } });
    await prisma.user.deleteMany({ where: { id: { in: [ids.owner, ids.stranger, ids.other] } } });
  });

  it("lists the service for its owner and not for a stranger", async () => {
    acting.userId = ids.owner;
    expect(renderToStaticMarkup(await BusinessServicesPage({ searchParams: Promise.resolve({}) } as never))).toContain(`Test 650p Payroll ${suffix}`);
    acting.userId = ids.stranger;
    expect(renderToStaticMarkup(await BusinessServicesPage({ searchParams: Promise.resolve({}) } as never))).not.toContain(`Test 650p Payroll ${suffix}`);
  });

  it("opens the selected service beside the register, on the section asked for, and ignores one the User may not read", async () => {
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await BusinessServicesPage({ searchParams: Promise.resolve({ selected: ids.service, section: "exercises" }) } as never));
    expect(html).toContain("Never exercised");
    expect(html).not.toContain("Secret");
    acting.userId = ids.stranger;
    const none = renderToStaticMarkup(await BusinessServicesPage({ searchParams: Promise.resolve({ selected: ids.service }) } as never));
    expect(none).not.toContain("Pays salaries");
    expect(none).toContain("Pick a service in the table");
  });

  it("shows the detail, the Edit link and the history to the owner, and never names a System the owner can't see", async () => {
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await BusinessServicePage({ params: Promise.resolve({ id: ids.service }) } as never));
    expect(html).toContain("Pays salaries");
    expect(html).toContain("Edit");
    expect(html).toContain("History");
    expect(html).toContain("Created it");
    expect(html).toContain("Primary");
    expect(html).toContain("1 more System you can&#x27;t see");
    expect(html).not.toContain("Secret");
  });

  it("shows 'not found' to a stranger, and the edit form only to who may edit", async () => {
    acting.userId = ids.stranger;
    await expect(BusinessServicePage({ params: Promise.resolve({ id: ids.service }) } as never)).rejects.toThrow("NOT_FOUND");
    await expect(EditBusinessServicePage({ params: Promise.resolve({ id: ids.service }) } as never)).rejects.toThrow("NOT_FOUND");
    acting.userId = ids.owner;
    const html = renderToStaticMarkup(await EditBusinessServicePage({ params: Promise.resolve({ id: ids.service }) } as never));
    expect(html).toContain("Edit Business Service");
    expect(html).not.toContain("Secret");
  });

  it("opens the new form for a signed-in User", async () => {
    acting.userId = ids.owner;
    expect(renderToStaticMarkup(await NewBusinessServicePage())).toContain("New Business Service");
  });
});
