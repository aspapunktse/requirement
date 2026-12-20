import { getActingUser } from "@/lib/acting-user";
import { BusinessAreaManager } from "@/components/BusinessAreaManager";

export default async function BusinessAreasPage() {
  const user = await getActingUser();

  if (!user) {
    return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  }

  if (user.role !== "ADMIN") {
    return <p className="p-6 text-rg-muted">Only Admins can manage Business Areas.</p>;
  }

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="mb-1 text-2xl">Business Areas</h1>
      <p className="mb-4 text-sm text-rg-muted">
        A Business Area groups Business Units for reporting. A Business Unit is in at most one; putting it in another area moves it.
        A Business Area never changes which Controls apply.
      </p>
      <BusinessAreaManager />
    </div>
  );
}
