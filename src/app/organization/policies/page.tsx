import { getActingUser } from "@/lib/acting-user";
import { listPolicies, loadPolicyFormChoices } from "@/lib/organization-policies";
import { canManagePolicies } from "@/lib/organization-policy-rules";
import "@/app/home/home.css";
import "./policies.css";
import { PolicyList } from "./PolicyList";

/** The Organization Policies (#610) the acting User may read; an Admin or a Compliance Manager can add one. */
export default async function PoliciesPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const policies = await listPolicies(user);
  const choices = canManagePolicies(user) ? await loadPolicyFormChoices() : null;
  return <PolicyList key={user.id} policies={policies} choices={choices} />;
}
