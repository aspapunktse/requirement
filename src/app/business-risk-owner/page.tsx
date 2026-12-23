import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { BusinessRiskOwnerDashboard } from "@/components/BusinessRiskOwnerDashboard";
import { canViewBusinessRiskOwnerDashboard } from "@/lib/business-risk-owner-rules";
import { accessState } from "@/components/access/access-state";

export default async function BusinessRiskOwnerPage() {
  const user = await getActingUser();

  if (!user) {
    return accessState({ page: "business-risk-owner", state: "no-user" });
  }

  if (!canViewBusinessRiskOwnerDashboard(user)) {
    return accessState({ page: "business-risk-owner", state: "role", user, path: "/business-risk-owner" });
  }

  const scoped = await prisma.user.findUnique({
    where: { id: user.id },
    include: { frameworkScopes: true },
  });
  // The Business Units of the portfolio: assigned directly or through an assigned Business Area (#665).
  const assigned = await getAssignedScope(user.id);
  const businessUnits = await prisma.businessUnit.findMany({ where: { id: { in: assigned.businessUnitIds } }, orderBy: { name: "asc" } });

  return (
    <BusinessRiskOwnerDashboard
      // Keyed on the acting user, so switching user starts from a clean state.
      key={user.id}
      businessUnits={businessUnits}
      frameworks={scoped?.frameworkScopes ?? []}
      unrestricted={user.role === "ADMIN"}
    />
  );
}
