import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readPolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { loadPolicyFormChoices, readPolicyView } from "@/lib/organization-policies";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import "@/app/home/home.css";
import "../policies.css";
import { PolicyDetail } from "../PolicyDetail";

/** One Organization Policy (#610). A policy the acting User may not read is a 404, as if it did not exist. */
export default async function PolicyPage({ params }: PageProps<"/organization/policies/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  // The policy and the acknowledgements come from one snapshot at one time, so the Acknowledge button always targets the version
  // whose link and copy the page shows, even if an Admin approves a newer one meanwhile. The owner's list of who acknowledged is
  // built only for the owner, Compliance Managers and Admins (#612): nobody else gets it in the page.
  const now = new Date();
  const [policy, acknowledgements] = await prisma.$transaction(async (tx) => {
    const view = await readPolicyView(tx, user, id, now);
    return [view, view ? await readPolicyAcknowledgements(tx, user, view.id, now) : null] as const;
  }, READ_SNAPSHOT);
  if (!policy) notFound();
  const choices = policy.canEdit ? await loadPolicyFormChoices() : null;
  return <PolicyDetail key={`${user.id}:${policy.id}:${policy.updatedAt}:${policy.current?.id ?? ""}`} policy={policy} choices={choices} acknowledgements={acknowledgements} />;
}
