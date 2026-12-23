import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { loadBusinessUnitRegister } from "../business-unit-data";

const SUFFIX = `${process.pid}-${Date.now()}`;

describe("loadBusinessUnitRegister", () => {
  const users: Record<string, string> = {};
  let areaId = "";
  let unitId = "";
  let systemId = "";

  beforeAll(async () => {
    const user = async (tag: string, role: "BUSINESS_RISK_OWNER" | "VIEWER") => {
      users[tag] = (await prisma.user.create({ data: { email: `test-bur-${tag}-${SUFFIX}@example.com`, name: `Test BUR ${tag}`, role } })).id;
    };
    await user("direct", "BUSINESS_RISK_OWNER");
    await user("area", "BUSINESS_RISK_OWNER");
    await user("former", "VIEWER");
    areaId = (await prisma.businessArea.create({ data: { name: `Test BUR area ${SUFFIX}`, riskOwners: { connect: [{ id: users.area }, { id: users.direct }] } } })).id;
    unitId = (
      await prisma.businessUnit.create({
        data: { name: `Test BUR unit ${SUFFIX}`, businessAreaId: areaId, riskOwners: { connect: [{ id: users.direct }, { id: users.former }] } },
      })
    ).id;
    systemId = (await prisma.system.create({ data: { name: `Test BUR system ${SUFFIX}`, ownerId: users.former, businessUnits: { connect: { id: unitId } } } })).id;
  });

  afterAll(async () => {
    await prisma.system.deleteMany({ where: { id: systemId } });
    await prisma.businessUnit.deleteMany({ where: { id: unitId } });
    await prisma.businessArea.deleteMany({ where: { id: areaId } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
  });

  it("counts Systems and lists owners once, direct before through an area, Business Risk Owners only", async () => {
    const unit = (await loadBusinessUnitRegister()).find((row) => row.id === unitId)!;
    expect(unit.systems).toBe(1);
    expect(unit.leadershipReports).toBe(0);
    expect(unit.owners.map((owner) => [owner.id, owner.areaName])).toEqual([
      [users.area, `Test BUR area ${SUFFIX}`],
      [users.direct, null],
    ]);
  });
});
