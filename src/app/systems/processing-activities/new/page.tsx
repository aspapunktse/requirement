import { getActingUser } from "@/lib/acting-user";
import { loadActivityChoices } from "@/lib/processing-activities";
import { ProcessingActivityForm } from "../ProcessingActivityForm";

/** A new Processing Activity (#646). Any signed-in User may create one they own. */
export default async function NewProcessingActivityPage({ searchParams }: PageProps<"/systems/processing-activities/new">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const system = (await searchParams).system;
  const choices = await loadActivityChoices(user);
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">New Processing Activity</h1>
      <ProcessingActivityForm choices={choices} currentUserId={user.id} defaultSystemIds={typeof system === "string" ? [system] : []} />
    </div>
  );
}
