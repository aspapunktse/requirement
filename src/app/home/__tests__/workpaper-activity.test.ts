import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { loadRecentActivity } from "../home-activity";

/** Workpapers are private to Internal Auditors (#639): their Change Events show in Recent activity to Internal Auditors only, not to Admin or Compliance Manager. */
const suffix = `${process.pid}-${Date.now()}`;
const users: Record<string, string> = {};
let eventId = "";
const now = new Date(Date.now() + 3_000_000);

beforeAll(async () => {
  for (const [key, role] of [["ia", "INTERNAL_AUDITOR"], ["admin", "ADMIN"], ["manager", "COMPLIANCE_MANAGER"]] as [string, UserRole][]) {
    users[key] = (await prisma.user.create({ data: { email: `test-639a-${key}-${suffix}@example.com`, name: `Test 639a ${key}`, role } })).id;
  }
  eventId = (await prisma.changeEvent.create({ data: { systemId: null, action: "WORKPAPER_CHANGED", detail: `Test 639a ${suffix}`, actorId: users.ia, createdAt: new Date(now.getTime() - 1000) } })).id;
});

afterAll(async () => {
  await prisma.changeEvent.deleteMany({ where: { id: eventId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("Recent activity and Workpapers (#639)", () => {
  it("shows a Workpaper event to an Internal Auditor and to nobody else", async () => {
    const seen = async (key: string, role: UserRole) => (await loadRecentActivity({ id: users[key], role }, now)).some((a) => a.id === eventId);
    expect(await seen("ia", "INTERNAL_AUDITOR")).toBe(true);
    expect(await seen("admin", "ADMIN")).toBe(false);
    expect(await seen("manager", "COMPLIANCE_MANAGER")).toBe(false);
  });
});
