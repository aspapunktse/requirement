import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});

import BusinessRiskOwnerPage from "../page";

/** What the Business Risk Owner dashboard page loads (#506): who gets it and which scope it offers. Fixtures only. */
describe("Business Risk Owner page", () => {
  const SUFFIX = `${process.pid}-${Date.now()}`;
  const users = {} as Record<UserRole, string>;
  const roles: UserRole[] = ["BUSINESS_RISK_OWNER", "ADMIN", "RISK_OWNER", "VIEWER", "INTERNAL_AUDITOR"];
  let unitId: string;

  const page = async (userId: string | null) => {
    acting.userId = userId;
    return BusinessRiskOwnerPage();
  };
  type Props = { businessUnits: { id: string }[]; frameworks: unknown[]; unrestricted: boolean };

  beforeAll(async () => {
    for (const role of roles) {
      users[role] = (await prisma.user.create({ data: { email: `test-506-bro-${role.toLowerCase()}-${SUFFIX}@example.com`, name: `Test 506 bro ${role}`, role } })).id;
    }
    unitId = (await prisma.businessUnit.create({ data: { name: `Test 506 unit ${SUFFIX}` } })).id;
    await prisma.businessUnit.create({ data: { name: `Test 506 other unit ${SUFFIX}` } });
    await prisma.user.update({ where: { id: users.BUSINESS_RISK_OWNER }, data: { businessUnitScopes: { connect: { id: unitId } } } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: "test-506-bro-", endsWith: `${SUFFIX}@example.com` } } });
    await prisma.businessUnit.deleteMany({ where: { name: { endsWith: SUFFIX } } });
  });

  it("offers a Business Risk Owner only their assigned Business Units", async () => {
    const props = (await page(users.BUSINESS_RISK_OWNER)).props as Props;
    expect(props.businessUnits.map((b) => b.id)).toEqual([unitId]);
    expect(props.frameworks).toEqual([]);
    expect(props.unrestricted).toBe(false);
  });

  it("marks an Admin as unrestricted", async () => {
    expect(((await page(users.ADMIN)).props as Props).unrestricted).toBe(true);
  });

  it("refuses every other role and nobody", async () => {
    for (const role of ["RISK_OWNER", "VIEWER", "INTERNAL_AUDITOR"] as const) {
      expect(renderToStaticMarkup(await page(users[role])), role).toContain("Only Admins and Business Risk Owners can view this dashboard.");
    }
    expect(renderToStaticMarkup(await page(null))).toContain("Pick a user to act as first.");
  });
});
