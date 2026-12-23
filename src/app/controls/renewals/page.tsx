import { getActingUser } from "@/lib/acting-user";
import { loadRenewalQueue } from "@/lib/evidence-renewal-queue";
import { RenewalQueue } from "./RenewalQueue";
import { accessState } from "@/components/access/access-state";

/**
 * The Evidence renewal queue (#578), design proposal A "Reviewer's queue" (#575): the open renewal requests the acting user works
 * on, in lanes (Due soon, Awaiting review, Returned, Overdue), with the selected renewal's submission and review panel beside it.
 * A Compliance Manager sees every target's; anyone else only the targets they own (`loadRenewalQueue` filters on the server).
 * Every write goes through the target's renewal API, which checks the user again.
 */
export default async function RenewalQueuePage() {
  const user = await getActingUser();
  if (!user) return accessState({ page: "evidence-renewals", state: "no-user" });
  const rows = await loadRenewalQueue(user);
  // Keyed on the acting user, so switching user starts from a clean state: no filter or open renewal carried over.
  return <RenewalQueue key={user.id} rows={rows} role={user.role} />;
}
