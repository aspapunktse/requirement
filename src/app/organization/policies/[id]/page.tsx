import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { loadPolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { loadPolicyFormChoices, loadPolicyView } from "@/lib/organization-policies";
import "@/app/home/home.css";
import "../policies.css";
import { PolicyDetail } from "../PolicyDetail";

/** One Organization Policy (#610). A policy the acting User may not read is a 404, as if it did not exist. */
export default async function PolicyPage({ params }: PageProps<"/organization/policies/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const policy = await loadPolicyView(user, id);
  if (!policy) notFound();
  const choices = policy.canEdit ? await loadPolicyFormChoices() : null;
  // The owner's list of who acknowledged is built only for the owner, Compliance Managers and Admins (#612): nobody else gets it in the page.
  const acknowledgements = await loadPolicyAcknowledgements(user, policy.id);
  return <PolicyDetail key={`${user.id}:${policy.id}:${policy.updatedAt}:${policy.current?.id ?? ""}`} policy={policy} choices={choices} acknowledgements={acknowledgements} />;
}
