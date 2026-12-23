import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAssignedScope, scopedSystemsWhere } from "@/lib/business-risk-owner";
import { portfolioVia } from "@/lib/business-risk-owner-portfolio";
import { prisma } from "@/lib/prisma";
import { createFixtureFramework } from "@/test/framework-fixtures";
import { loadRiskOwnerMatrix } from "../risk-owner-data";

const SUFFIX = `${process.pid}-${Date.now()}`;

describe("loadRiskOwnerMatrix", () => {
  let ownerId = "";
  let areaId = "";
  let unitId = "";
  let frameworkId = "";
  const systems: Record<string, string> = {};

  beforeAll(async () => {
    ownerId = (await prisma.user.create({ data: { email: `test-bro-${SUFFIX}@example.com`, name: "Test BRO", role: "BUSINESS_RISK_OWNER" } })).id;
    areaId = (await prisma.businessArea.create({ data: { name: `Test BRO area ${SUFFIX}`, riskOwners: { connect: { id: ownerId } } } })).id;
    unitId = (await prisma.businessUnit.create({ data: { name: `Test BRO unit ${SUFFIX}`, businessAreaId: areaId } })).id;
    frameworkId = (await createFixtureFramework(`Test BRO ${SUFFIX}`)).id;
    await prisma.user.update({ where: { id: ownerId }, data: { frameworkScopes: { connect: { id: frameworkId } } } });
    const system = async (tag: string, data: object) => {
      systems[tag] = (await prisma.system.create({ data: { name: `Test BRO ${tag} ${SUFFIX}`, ownerId, ...data } })).id;
    };
    await system("unit", { businessUnits: { connect: { id: unitId } } });
    await system("framework", { frameworkScopes: { connect: { id: frameworkId } } });
    await system("neither", {});
  });

  afterAll(async () => {
    await prisma.system.deleteMany({ where: { id: { in: Object.values(systems) } } });
    await prisma.businessUnit.deleteMany({ where: { id: unitId } });
    await prisma.businessArea.deleteMany({ where: { id: areaId } });
    await prisma.user.deleteMany({ where: { id: ownerId } });
  });

  it("reads the assignments, and its Systems give the same portfolio as scopedSystemsWhere", async () => {
    const data = await loadRiskOwnerMatrix();
    const owner = data.owners.find((candidate) => candidate.id === ownerId)!;
    expect(owner).toMatchObject({ unitIds: [], areaIds: [areaId], frameworkIds: [frameworkId], deactivatedAt: null });

    const portfolio = {
      unitIds: new Set(data.units.filter((unit) => unit.businessAreaId && owner.areaIds.includes(unit.businessAreaId)).map((unit) => unit.id)),
      frameworkIds: new Set(owner.frameworkIds),
      baseFrameworkId: null,
    };
    const mine = Object.values(systems);
    const here = data.systems.filter((system) => mine.includes(system.id) && portfolioVia(system, portfolio)).map((system) => system.id);
    const there = await prisma.system.findMany({ where: { AND: [{ id: { in: mine } }, scopedSystemsWhere(await getAssignedScope(ownerId))] }, select: { id: true } });
    expect(here.sort()).toEqual(there.map((system) => system.id).sort());
    expect(here.sort()).toEqual([systems.unit, systems.framework].sort());

    // Holding the base covers every System, here as there.
    const base = data.frameworks.find((framework) => framework.isBase)!;
    expect(data.systems.every((system) => portfolioVia(system, { ...portfolio, baseFrameworkId: base.id }))).toBe(true);
  });
});
