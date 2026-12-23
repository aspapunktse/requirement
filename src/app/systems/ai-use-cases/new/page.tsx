import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadAiRegister } from "@/lib/ai-use-case-register";
import { loadUseCaseChoices } from "@/lib/ai-use-cases";
import { AiUseCaseForm } from "../AiUseCaseForm";
import "@/app/home/home.css";
import "../ai-use-cases.css";

/** A new AI Use Case. `?system=` picks the System; only Systems the acting User may register on are offered. */
export default async function NewAiUseCasePage({ searchParams }: PageProps<"/systems/ai-use-cases/new">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const requested = (await searchParams).system;
  const [choices, register] = await Promise.all([loadUseCaseChoices(user), loadAiRegister(user)]);
  const allowed = new Set(register.systems.filter((system) => system.canRegister).map((system) => system.id));
  const systems = choices.systems.filter((system) => allowed.has(system.id));
  const defaultSystemId = typeof requested === "string" && allowed.has(requested) ? requested : undefined;
  return (
    <div className="hc ai ai-single" data-page-id="AI_USE_CASE_NEW">
      <p>
        <Link href="/systems/ai-use-cases">AI use cases</Link>
      </p>
      <h1>Register an AI use case</h1>
      <section className="hc-card">
        <div className="hc-card-b">
          {systems.length === 0 ? (
            <p className="hc-empty">Only a System&apos;s owner, an AI Review Group member or an Admin can register an AI use case.</p>
          ) : (
            <AiUseCaseForm choices={{ systems, users: choices.users }} currentUserId={user.id} defaultSystemId={defaultSystemId} />
          )}
        </div>
      </section>
    </div>
  );
}
