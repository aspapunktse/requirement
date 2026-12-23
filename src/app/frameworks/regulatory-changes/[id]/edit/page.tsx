import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadRegulatoryChangeChoices, readRegulatoryChangeFor } from "@/lib/regulatory-changes";
import { RegulatoryChangeForm } from "../../RegulatoryChangeForm";

/** Edits a Regulatory Change (#630). Only who may change it, while it is open, gets the form; anyone else sees "not found". */
export default async function EditRegulatoryChangePage({ params }: PageProps<"/frameworks/regulatory-changes/[id]/edit">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const change = await readRegulatoryChangeFor(user, (await params).id);
  if (!change || !change.canEdit) notFound();

  const { frameworks } = await loadRegulatoryChangeChoices(user);
  const framework = frameworks.find((entry) => entry.id === change.framework.id);
  if (!framework) notFound();
  // An owner who no longer qualifies stays selectable, so saving other details doesn't hand the change over.
  const owners = framework.owners.some((choice) => choice.id === change.owner.id)
    ? framework.owners
    : [...framework.owners, { id: change.owner.id, name: `${change.owner.name} (${change.owner.deactivated ? "deactivated" : "no longer eligible"})` }];

  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">Edit {change.title}</h1>
      <RegulatoryChangeForm
        key={change.updatedAt}
        frameworks={[{ ...framework, owners }]}
        currentUserId={user.id}
        change={{
          id: change.id,
          frameworkId: change.framework.id,
          sourceUrl: change.sourceUrl,
          title: change.title,
          summary: change.summary,
          publicationDate: change.publicationDate,
          effectiveDate: change.effectiveDate,
          ownerId: change.owner.id,
          actionDeadline: change.actionDeadline,
        }}
      />
    </div>
  );
}
