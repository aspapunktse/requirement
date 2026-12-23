import { getActingUser } from "@/lib/acting-user";
import { loadRiskOwnerMatrix } from "./risk-owner-data";
import { RiskOwnerMatrix } from "./RiskOwnerMatrix";

export default async function BusinessRiskOwnersPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (user.role !== "ADMIN") {
    return (
      <p className="p-6 text-rg-muted">
        Only Admins can manage Business Risk Owner assignments.
      </p>
    );
  }

  return <RiskOwnerMatrix key={user.id} data={await loadRiskOwnerMatrix()} />;
}
