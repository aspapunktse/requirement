import { getActingUser } from "@/lib/acting-user";
import { canAssignCorrectiveActions, canReadCorrectiveActionAs } from "@/lib/corrective-action-rules";
import { loadCorrectiveActionQueue } from "@/lib/corrective-action-queue";
import { getCorrectiveActionDetail, listEligibleAssignees } from "@/lib/corrective-actions";
import { CorrectiveActionView } from "./[id]/CorrectiveActionView";
import { CorrectiveActionQueue } from "./CorrectiveActionQueue";
import { accessState } from "@/components/access/access-state";

/**
 * The Corrective Action queue (#595, the follow-up of #547; the Queue tab of design proposal A). Open to anyone signed in, narrowed
 * by the one read rule (`canReadCorrectiveActionAs`, in `loadCorrectiveActionQueue`): an Internal Auditor sees every action, anyone
 * else only those they are the eligible assignee or the target owner of, and a user with none gets an empty state. The selected
 * action is the `?action=` search param, so a link reopens it; it only counts if it is in the user's own queue, so the page never
 * says whether another action exists. The detail panel is the action page's own parts (`CorrectiveActionView`), rendered here on
 * the server and handed to the client queue, which only filters and lays out. `/corrective-actions/[id]` stays as it was.
 */
export default async function CorrectiveActionQueuePage({ searchParams }: PageProps<"/corrective-actions">) {
  const user = await getActingUser();
  if (!user) return accessState({ page: "corrective-actions", state: "no-user" });

  const queue = await loadCorrectiveActionQueue(user);
  const requested = (await searchParams).action;
  let selectedId = typeof requested === "string" && queue.items.some((item) => item.id === requested) ? requested : null;
  let detail = null;
  if (selectedId) {
    const found = await getCorrectiveActionDetail(selectedId);
    // The rule again on the loaded detail: the queue and the detail are two reads.
    if (found && canReadCorrectiveActionAs(user, found)) {
      const assignees = canAssignCorrectiveActions(user) ? await listEligibleAssignees(found.checkUp.target.kind === "system" ? found.checkUp.target.id : null) : [];
      detail = <CorrectiveActionView key={found.id} user={user} action={found} assignees={assignees} variant="panel" />;
    } else selectedId = null;
  }

  // Keyed on the acting user, so switching user starts from a clean state: no filter carried over.
  return <CorrectiveActionQueue key={user.id} queue={queue} selectedId={selectedId} detail={detail} />;
}
