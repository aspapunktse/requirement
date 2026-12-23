import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { listLeadershipReports } from "@/lib/leadership-reports";
import { listAreasFor } from "@/lib/leadership-report-area";
import { LeadershipReportsHome } from "@/components/LeadershipReportsHome";
import { accessState } from "@/components/access/access-state";

/**
 * The Leadership Reports the acting user may open, the form that starts one, the reports shared with them and, for an Admin and a
 * Business Risk Owner with a Business Area, the Business Area view (#642, #644). It sits under Boundaries in the navigation.
 */
export default async function LeadershipReportsPage() {
  const user = await getActingUser();
  if (!user) return accessState({ page: "leadership-reports", state: "no-user" });

  const reports = await listLeadershipReports(user);
  const unitIds = user.role === "ADMIN" ? undefined : user.role === "BUSINESS_RISK_OWNER" ? (await getAssignedScope(user.id)).businessUnitIds : [];
  const [units, boundaries, areas] = await Promise.all([
    unitIds !== undefined && unitIds.length === 0 ? [] : prisma.businessUnit.findMany({ where: unitIds ? { id: { in: unitIds } } : {}, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.complianceBoundary.findMany({ where: { retiredAt: null, ...(user.role === "ADMIN" ? {} : { boundaryOwnerId: user.id }) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    listAreasFor(user),
  ]);
  const now = new Date();
  const defaultMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);

  return (
    <LeadershipReportsHome
      key={user.id}
      reports={reports}
      businessUnits={units.map((unit) => ({ value: unit.id, label: unit.name }))}
      boundaries={boundaries.map((boundary) => ({ value: boundary.id, label: boundary.name }))}
      areas={areas}
      defaultMonth={defaultMonth}
    />
  );
}
