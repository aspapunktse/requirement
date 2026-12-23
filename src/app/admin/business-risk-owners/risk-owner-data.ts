import { EFFECTIVE_SCOPE_SELECT, effectiveScopeIds } from "@/lib/effective-framework-scope";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";

/** The Business Risk Owners, what can be assigned to them, and every System, read in one RepeatableRead snapshot. */
export async function loadRiskOwnerMatrix() {
  return prisma.$transaction(async (tx) => {
    // A deactivated User is listed too: their scope stays visible and removable (#365).
    const users = await tx.user.findMany({
      where: { role: "BUSINESS_RISK_OWNER" },
      orderBy: [{ name: "asc" }, { email: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        deactivatedAt: true,
        businessUnitScopes: { select: { id: true } },
        businessAreaScopes: { select: { id: true } },
        frameworkScopes: { select: { id: true } },
      },
    });
    const units = await tx.businessUnit.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, businessAreaId: true } });
    const areas = await tx.businessArea.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
    const frameworks = await tx.framework.findMany({ orderBy: [{ name: "asc" }, { version: "asc" }], select: { id: true, name: true, version: true, isBase: true } });
    const systems = await tx.system.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, businessUnits: { select: { id: true } }, ...EFFECTIVE_SCOPE_SELECT },
    });
    return {
      owners: users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        deactivatedAt: user.deactivatedAt?.toISOString() ?? null,
        unitIds: user.businessUnitScopes.map((unit) => unit.id),
        areaIds: user.businessAreaScopes.map((area) => area.id),
        frameworkIds: user.frameworkScopes.map((framework) => framework.id),
      })),
      units,
      areas,
      frameworks,
      systems: systems.map((system) => ({
        id: system.id,
        name: system.name,
        unitIds: system.businessUnits.map((unit) => unit.id),
        frameworkIds: effectiveScopeIds(system),
      })),
    };
  }, READ_SNAPSHOT);
}

export type RiskOwnerMatrixData = Awaited<ReturnType<typeof loadRiskOwnerMatrix>>;
