import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadRegulatoryChangeChoices } from "@/lib/regulatory-changes";
import { RegulatoryChangeForm } from "../RegulatoryChangeForm";

/** A new Regulatory Change (#630). Only who may record one on some Framework gets the form. */
export default async function NewRegulatoryChangePage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const { frameworks } = await loadRegulatoryChangeChoices(user);
  if (frameworks.length === 0) notFound();
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl">Record a regulatory change</h1>
      <RegulatoryChangeForm key={user.id} frameworks={frameworks} currentUserId={user.id} />
    </div>
  );
}
