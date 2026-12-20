import { getActingUser } from "@/lib/acting-user";
import { loadServiceChoices } from "@/lib/business-services";
import { BusinessServiceForm } from "../BusinessServiceForm";

/** A new Business Service (#650). Any signed-in User may create one they own. */
export default async function NewBusinessServicePage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const choices = await loadServiceChoices(user);
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">New Business Service</h1>
      <BusinessServiceForm choices={choices} currentUserId={user.id} />
    </div>
  );
}
