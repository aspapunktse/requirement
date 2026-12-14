import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getVendorProfile } from "@/lib/vendors";
import { noticeDeadline, sortContractRows, type VendorContractRow } from "@/lib/vendor-contracts";

describe("noticeDeadline", () => {
  it.each([
    ["2027-05-31", 3, "2027-02-28"],
    ["2028-05-31", 3, "2028-02-29"],
    ["2027-03-31", 1, "2027-02-28"],
    ["2027-03-30", 1, "2027-02-28"],
    ["2027-07-31", 1, "2027-06-30"],
    ["2027-03-15", 0, "2027-03-15"],
    ["2027-02-28", 0, "2027-02-28"],
    ["2027-01-31", 2, "2026-11-30"],
    ["2027-03-15", 12, "2026-03-15"],
    ["2027-03-15", 120, "2017-03-15"],
    ["2028-02-29", 12, "2027-02-28"],
  ])("%s minus %i months is %s", (renewal, months, expected) => {
    expect(noticeDeadline(renewal, months)).toBe(expected);
  });

  it("is null when the renewal date or the notice period is missing", () => {
    expect(noticeDeadline(null, 3)).toBeNull();
    expect(noticeDeadline("2027-05-31", null)).toBeNull();
    expect(noticeDeadline(null, null)).toBeNull();
  });
});

const row = (systemName: string, deadline: string | null, systemId = systemName): VendorContractRow => ({ systemId, systemName, renewalDate: null, noticePeriodMonths: null, noticeDeadline: deadline });

describe("sortContractRows", () => {
  it("puts the earliest deadline first and Unknown last, ties by name", () => {
    const sorted = sortContractRows([row("B", null), row("D", "2027-06-01"), row("C", "2027-01-01"), row("A", "2027-06-01"), row("A0", null)]);
    expect(sorted.map((r) => r.systemName)).toEqual(["C", "A", "D", "A0", "B"]);
  });
});

describe("getVendorProfile contracts", { timeout: 30_000 }, () => {
  const suffix = `${process.pid}${Date.now()}`;
  const userIds: string[] = [];
  const systemIds: string[] = [];
  let vendorId: string;
  let owner: { id: string; role: "SYSTEM_OWNER" };
  let other: { id: string; role: "SYSTEM_OWNER" };
  let admin: { id: string; role: "ADMIN" };

  beforeAll(async () => {
    const mk = async (key: string, role: "SYSTEM_OWNER" | "ADMIN") => {
      const user = await prisma.user.create({ data: { email: `test-567-${key}-${suffix}@example.com`, name: `Test 567 ${key}`, role } });
      userIds.push(user.id);
      return user.id;
    };
    owner = { id: await mk("owner", "SYSTEM_OWNER"), role: "SYSTEM_OWNER" };
    other = { id: await mk("other", "SYSTEM_OWNER"), role: "SYSTEM_OWNER" };
    admin = { id: await mk("admin", "ADMIN"), role: "ADMIN" };
    vendorId = (await prisma.vendor.create({ data: { name: `Qzxw${suffix} Contracts` } })).id;
    const make = async (name: string, ownerId: string, status: "DRAFT" | "ONBOARDED", renewal: string | null, months: number | null) => {
      const system = await prisma.system.create({
        data: { name, ownerId, status, vendorId, contractRenewalDate: renewal ? new Date(`${renewal}T00:00:00Z`) : null, noticePeriodMonths: months },
      });
      systemIds.push(system.id);
    };
    await make(`Test 567 Visible ${suffix}`, owner.id, "ONBOARDED", "2027-05-31", 3);
    await make(`Test 567 Hidden ${suffix}`, other.id, "DRAFT", "2027-01-31", 1);
    await make(`Test 567 Missing ${suffix}`, other.id, "ONBOARDED", "2027-09-30", null);
  });

  afterAll(async () => {
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.vendor.deleteMany({ where: { id: vendorId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("lists only visible Systems, with the deadline computed, Unknown last", async () => {
    const profile = await getVendorProfile(owner, vendorId);
    expect(profile?.contracts.map((c) => [c.systemName, c.renewalDate, c.noticePeriodMonths, c.noticeDeadline])).toEqual([
      [`Test 567 Visible ${suffix}`, "2027-05-31", 3, "2027-02-28"],
      [`Test 567 Missing ${suffix}`, "2027-09-30", null, null],
    ]);
    expect(JSON.stringify(profile)).not.toContain("Hidden");
  });

  it("shows an Admin every linked System, earliest deadline first", async () => {
    const profile = await getVendorProfile(admin, vendorId);
    expect(profile?.contracts.map((c) => c.noticeDeadline)).toEqual(["2026-12-31", "2027-02-28", null]);
  });
});
