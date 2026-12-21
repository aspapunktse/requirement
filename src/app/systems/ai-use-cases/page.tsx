import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadUseCaseRegister } from "@/lib/ai-use-cases";
import { NO_AI_GROUP_TEXT } from "@/lib/ai-use-case-rules";
import { buttonClassName } from "@/components/ui/Button";
import { UseCaseList } from "./UseCaseList";

/**
 * The AI Use Case register (#654, slice 1 of #559): the use cases on the Systems the acting User can see, and whether an AI Review Group
 * is chosen. Minimal: the full UI follows the picked design (#656). It sits under Systems and has no main-navigation item of its own.
 */
export default async function AiUseCasesPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const register = await loadUseCaseRegister(user);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl">AI use cases</h1>
        <Link className={buttonClassName("primary")} href="/systems/ai-use-cases/new">
          Add an AI use case
        </Link>
      </div>
      <p className="mb-4 text-sm text-rg-muted" role="status">
        {register.groupSet ? `The AI Review Group is ${register.groupName}.${register.isGroupMember ? " You are a member." : ""}` : NO_AI_GROUP_TEXT}
      </p>
      <UseCaseList items={register.items} />
    </div>
  );
}
