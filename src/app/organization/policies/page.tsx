import { getActingUser } from "@/lib/acting-user";
import { loadPolicyFormChoices, readPolicyList, readPolicyView } from "@/lib/organization-policies";
import { readPolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { canManagePolicies } from "@/lib/organization-policy-rules";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import "@/app/home/home.css";
import "./policies.css";
import { PolicyRegister } from "./PolicyRegister";
import { accessState } from "@/components/access/access-state";

/**
 * The Organization Policies register (#610, #613; design proposal A). The list, the selected policy (`?selected=`) and its
 * acknowledgements come from one snapshot, so the Acknowledge button always targets the version whose link and copy the panel shows.
 * A policy the acting User may not read is simply not selected, as if it did not exist. Who has acknowledged is built only for the
 * owner, Compliance Managers and Admins.
 */
export default async function PoliciesPage({ searchParams }: PageProps<"/organization/policies">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "policies", state: "no-user" });

  const requested = (await searchParams).selected;
  const now = new Date();
  const { policies, selected, acknowledgements } = await prisma.$transaction(async (tx) => {
    const list = await readPolicyList(tx, user, now);
    const known = typeof requested === "string" && list.some((row) => row.id === requested);
    const view = known ? await readPolicyView(tx, user, requested, now) : null;
    return { policies: list, selected: view, acknowledgements: view ? await readPolicyAcknowledgements(tx, user, view.id, now) : null };
  }, READ_SNAPSHOT);
  const choices = canManagePolicies(user) ? await loadPolicyFormChoices() : null;
  const isStaff = policies.some((policy) => policy.review !== null) || canManagePolicies(user);
  return <PolicyRegister key={user.id} policies={policies} choices={choices} selected={selected} acknowledgements={acknowledgements} selectedId={selected?.id ?? null} isStaff={isStaff} />;
}
