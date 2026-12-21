import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadUseCaseChoices, readAiUseCaseFor } from "@/lib/ai-use-cases";
import { AiUseCaseForm } from "../../AiUseCaseForm";

/** Edits an AI Use Case (#654). Only who may change it opens the form; a reader who may not edit sees "not found". */
export default async function EditAiUseCasePage({ params }: PageProps<"/systems/ai-use-cases/[id]/edit">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const useCase = await readAiUseCaseFor(user, (await params).id);
  if (!useCase || !useCase.canEdit) notFound();

  const choices = await loadUseCaseChoices(user);
  // A deactivated owner stays selectable, so saving other changes doesn't hand the use case over.
  const users = choices.users.some((choice) => choice.id === useCase.owner.id) ? choices.users : [...choices.users, { id: useCase.owner.id, name: `${useCase.owner.name} (deactivated)` }];
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">Edit {useCase.name}</h1>
      <AiUseCaseForm
        key={useCase.updatedAt}
        choices={{ systems: choices.systems.some((system) => system.id === useCase.system.id) ? choices.systems : [...choices.systems, { ...useCase.system, informationTypes: [] }], users }}
        currentUserId={user.id}
        useCase={{
          id: useCase.id,
          name: useCase.name,
          systemId: useCase.system.id,
          ownerId: useCase.owner.id,
          intendedUse: useCase.intendedUse,
          modelReference: useCase.modelReference,
          dataCategories: useCase.dataCategories,
          informationTypes: useCase.informationTypes,
          humanOversight: useCase.humanOversight,
          riskTier: useCase.riskTier,
        }}
      />
    </div>
  );
}
