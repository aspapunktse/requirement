import { getActingUser } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { getAssignedScope } from "@/lib/business-risk-owner";
import Link from "next/link";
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
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-1 text-2xl">Business Risk Owner Dashboard</h1>
      <p className="mb-4 text-sm text-rg-muted">
        Compliance percentage (Requirements met, per Framework), System portfolio, and Risks for Systems within your assigned Business Unit(s) and
        Framework(s).
      </p>
      <p className="mb-4 text-sm">
        <Link href="/leadership-reports" className="underline">
          Leadership Reports
        </Link>{" "}
        for your Business Units: the monthly report to leadership.
      </p>
      <BusinessRiskOwnerDashboard
        businessUnits={businessUnits}
        frameworks={scoped?.frameworkScopes ?? []}
      />
    </div>
  );
}
