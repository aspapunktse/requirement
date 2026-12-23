import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { BusinessRiskOwnerDashboard } from "@/components/BusinessRiskOwnerDashboard";

export default async function BusinessRiskOwnerPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (user.role !== "BUSINESS_RISK_OWNER" && user.role !== "ADMIN") {
    return (
      <p className="p-6 text-rg-muted">
        Only Business Risk Owners and Admins can view this dashboard.
      </p>
    );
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
