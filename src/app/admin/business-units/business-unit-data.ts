import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";

export type BusinessUnitOwner = {
  id: string;
  name: string;
  deactivatedAt: string | null;
  /** The Business Area the unit is held through; null when the unit is assigned to the owner directly. */
  areaName: string | null;
};

export type BusinessUnitRow = {
  id: string;
  name: string;
  description: string | null;
  /** Systems of any status that declare the unit. */
  systems: number;
  leadershipReports: number;
  owners: BusinessUnitOwner[];
};

/** The Business Unit catalog with what uses each unit, read in one RepeatableRead snapshot. */
export async function loadBusinessUnitRegister(): Promise<BusinessUnitRow[]> {
  return prisma.$transaction(async (tx) => {
    // Only a Business Risk Owner's scope counts: a User given another role keeps the rows but sees nothing through them.
    const owner = { where: { role: "BUSINESS_RISK_OWNER" as const }, select: { id: true, name: true, deactivatedAt: true } };
    const units = await tx.businessUnit.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        riskOwners: owner,
        businessArea: { select: { name: true, riskOwners: owner } },
        _count: { select: { systems: true, leadershipReports: true } },
      },
    });
    return units.map((unit) => {
      const owners = new Map<string, BusinessUnitOwner>();
      for (const [list, areaName] of [
        [unit.businessArea?.riskOwners ?? [], unit.businessArea?.name ?? null],
        // A direct assignment is listed as direct, even when the owner also holds the unit's area.
        [unit.riskOwners, null],
      ] as const) {
        for (const user of list) owners.set(user.id, { id: user.id, name: user.name, deactivatedAt: user.deactivatedAt?.toISOString() ?? null, areaName });
      }
      return {
        id: unit.id,
        name: unit.name,
        description: unit.description,
        systems: unit._count.systems,
        leadershipReports: unit._count.leadershipReports,
        owners: [...owners.values()].sort((a, b) => a.name.localeCompare(b.name)),
      };
    });
  }, READ_SNAPSHOT);
}
