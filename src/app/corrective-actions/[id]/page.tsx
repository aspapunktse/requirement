import { getActingUser } from "@/lib/acting-user";
import { canAssignCorrectiveActions, canReadCorrectiveActionAs } from "@/lib/corrective-action-rules";
import { getCorrectiveActionDetail, listEligibleAssignees } from "@/lib/corrective-actions";
import { CorrectiveActionView } from "./CorrectiveActionView";
import { accessState } from "@/components/access/access-state";

/**
 * One Corrective Action (#586, slice 1 of #547), read-only, for Internal Auditors, the action's eligible assignee (#587) and its current target
 * owner (#589, who only follows): the one rule `canReadCorrectiveActionAs`, the same as My tasks and the routes. Reading it grants nothing
 * else: the Check-up, audit and Risk are linked and shown only to someone who can already open them (`canReadCheckUp`, `canReadInternalAudits`),
 * so a delegated assignee sees the finding summary, the action's own history and its evidence references and no more. While the System is
 * closed the action is paused (#589): the forms are hidden and a notice says so, the history stays. Its status, assignee and due
 * date, and links to the Check-up, the audit and the Risk it belongs to. Anyone else, an assignee who is no longer eligible included, sees nothing, and not
 * whether the action exists. An Internal Auditor assigns it and sets its due date here (#587, minimal controls: the
 * queue page, #595, shows it in a panel); an assignee who is no longer eligible is
 * flagged as needing reassignment. The assignee submits a revision here, an Internal Auditor verifies or returns it (#588, proposal A:
 * the audit team's queue), and every revision, its references, its decision, actor and time are listed below, newest first.
 */
export default async function CorrectiveActionPage({ params }: PageProps<"/corrective-actions/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "corrective-actions", state: "no-user" });

  const found = await getCorrectiveActionDetail(id);
  const action = found && canReadCorrectiveActionAs(user, found) ? found : null;
  if (!action) return accessState({ page: "corrective-actions", state: "unavailable", user, thing: "Corrective Action" });

  const assignees = canAssignCorrectiveActions(user) ? await listEligibleAssignees(action.checkUp.target.kind === "system" ? action.checkUp.target.id : null) : [];
  return <CorrectiveActionView user={user} action={action} assignees={assignees} variant="page" />;
}
