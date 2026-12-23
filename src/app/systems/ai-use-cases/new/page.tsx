import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadAiRegister } from "@/lib/ai-use-case-register";
import { loadUseCaseChoices } from "@/lib/ai-use-cases";
import { AiUseCaseForm } from "../AiUseCaseForm";
import "@/app/home/home.css";
import "../ai-use-cases.css";
import { accessState } from "@/components/access/access-state";

/** A new AI Use Case. `?system=` picks the System; only Systems the acting User may register on are offered. */
export default async function NewAiUseCasePage({ searchParams }: PageProps<"/systems/ai-use-cases/new">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "ai-use-case-new", state: "no-user" });
  const requested = (await searchParams).system;
  const [choices, register] = await Promise.all([loadUseCaseChoices(user), loadAiRegister(user)]);
  const allowed = new Set(register.systems.filter((system) => system.canRegister).map((system) => system.id));
  const systems = choices.systems.filter((system) => allowed.has(system.id));
  const defaultSystemId = typeof requested === "string" && allowed.has(requested) ? requested : undefined;
  if (systems.length === 0) {
    return accessState({
      page: "ai-use-case-new",
      state: "role",
      user,
      path: "/systems/ai-use-cases/new",
      text: "Only a System's owner, an AI Review Group member or an Admin can register an AI use case.",
      back: { href: "/systems/ai-use-cases", label: "AI use cases" },
    });
  }
  return (
    <div className="hc ai ai-single" data-page-id="AI_USE_CASE_NEW">
      <p>
        <Link href="/systems/ai-use-cases">AI use cases</Link>
      </p>
      <h1>Register an AI use case</h1>
      <section className="hc-card">
        <div className="hc-card-b">
          <AiUseCaseForm choices={{ systems, users: choices.users }} currentUserId={user.id} defaultSystemId={defaultSystemId} />
        </div>
      </section>
    </div>
  );
}
