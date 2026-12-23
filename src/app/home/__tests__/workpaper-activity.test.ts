import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { loadRecentActivity } from "../home-activity";

/** Workpapers are private to Internal Auditors (#639), and so are export packs (#684): their Change Events show in Recent activity to Internal Auditors only, not to Admin or Compliance Manager. */
const suffix = `${process.pid}-${Date.now()}`;
const users: Record<string, string> = {};
const eventIds: Record<string, string> = {};
const now = new Date(Date.now() + 3_000_000);

beforeAll(async () => {
  for (const [key, role] of [["ia", "INTERNAL_AUDITOR"], ["admin", "ADMIN"], ["manager", "COMPLIANCE_MANAGER"]] as [string, UserRole][]) {
    users[key] = (await prisma.user.create({ data: { email: `test-639a-${key}-${suffix}@example.com`, name: `Test 639a ${key}`, role } })).id;
  }
  for (const action of ["WORKPAPER_CHANGED", "AUDIT_PACK_EXPORTED"] as const) {
    eventIds[action] = (await prisma.changeEvent.create({ data: { systemId: null, action, detail: `Test 639a ${suffix}`, actorId: users.ia, createdAt: new Date(now.getTime() - 1000) } })).id;
  }
});

afterAll(async () => {
  await prisma.changeEvent.deleteMany({ where: { id: { in: Object.values(eventIds) } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("Recent activity and the Internal Auditors' own events (#639, #684)", () => {
  it.each(["WORKPAPER_CHANGED", "AUDIT_PACK_EXPORTED"])("shows a %s event to an Internal Auditor and to nobody else", async (action) => {
    const seen = async (key: string, role: UserRole) => (await loadRecentActivity({ id: users[key], role }, now)).some((a) => a.id === eventIds[action]);
    expect(await seen("ia", "INTERNAL_AUDITOR")).toBe(true);
    expect(await seen("admin", "ADMIN")).toBe(false);
    expect(await seen("manager", "COMPLIANCE_MANAGER")).toBe(false);
  });
});
