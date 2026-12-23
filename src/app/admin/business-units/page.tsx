import { getActingUser } from "@/lib/acting-user";
import { loadBusinessUnitRegister } from "./business-unit-data";
import { BusinessUnitRegister } from "./BusinessUnitRegister";

export default async function BusinessUnitsPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (user.role !== "ADMIN") {
    return (
      <p className="p-6 text-rg-muted">
        Only Admins can manage the Business Unit catalog.
      </p>
    );
  }

  return <BusinessUnitRegister key={user.id} units={await loadBusinessUnitRegister()} />;
}
