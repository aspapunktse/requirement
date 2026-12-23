import type { UserRole } from "@prisma/client";

/** Who may open the Business Risk Owner dashboard: a Business Risk Owner, and an Admin (unrestricted). */
export function canViewBusinessRiskOwnerDashboard(user: { role: UserRole }) {
  return user.role === "BUSINESS_RISK_OWNER" || user.role === "ADMIN";
}
