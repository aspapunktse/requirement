import { getActingUser } from "@/lib/acting-user";
import { loadUseCaseChoices } from "@/lib/ai-use-cases";
import { AiUseCaseForm } from "../AiUseCaseForm";

/** A new AI Use Case (#654). `?system=` picks the System. The System's owner, AI Review Group members and Admins may add one. */
export default async function NewAiUseCasePage({ searchParams }: PageProps<"/systems/ai-use-cases/new">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const requested = (await searchParams).system;
  const choices = await loadUseCaseChoices(user);
  const defaultSystemId = typeof requested === "string" && choices.systems.some((system) => system.id === requested) ? requested : undefined;
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">New AI use case</h1>
      <AiUseCaseForm choices={choices} currentUserId={user.id} defaultSystemId={defaultSystemId} />
    </div>
  );
}
