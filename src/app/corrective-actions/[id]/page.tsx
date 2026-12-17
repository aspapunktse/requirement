import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { canAssignCorrectiveActions, canReadCorrectiveActionAs, CORRECTIVE_ACTION_STATUS_LABEL } from "@/lib/corrective-action-rules";
import { getCorrectiveActionDetail, listEligibleAssignees } from "@/lib/corrective-actions";
import { AssignmentForm } from "./AssignmentForm";
import { StatusChip } from "@/components/ui/StatusChip";

/**
 * One Corrective Action (#586, slice 1 of #547), read-only, for Internal Auditors and the action's eligible assignee (#587): its status, assignee and due
 * date, and links to the Check-up, the audit and the Risk it belongs to. Anyone else, an assignee who is no longer eligible included, sees nothing, and not
 * whether the action exists. An Internal Auditor assigns it and sets its due date here (#587, minimal controls: the
 * queue page comes with the design the product owner picked, proposal A); an assignee who is no longer eligible is
 * flagged as needing reassignment. Submitting and verifying come in the next slices.
 */
export default async function CorrectiveActionPage({ params }: PageProps<"/corrective-actions/[id]">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;

  const found = await getCorrectiveActionDetail(id);
  const action = found && canReadCorrectiveActionAs(user, found) ? found : null;
  if (!action) return <p className="p-6 text-rg-muted">This Corrective Action is not available to you.</p>;

  const { checkUp, risk } = action;
  const isAuditor = canAssignCorrectiveActions(user);
  const assignees = isAuditor ? await listEligibleAssignees(checkUp.target.kind === "system" ? checkUp.target.id : null) : [];
  const target = checkUp.target.kind === "system" ? checkUp.target.name : "Organization";
  return (
    <div className="mx-auto max-w-4xl p-6">
      <p className="mb-2 flex gap-4 text-sm">
        <Link className="underline" href={`/check-ups/${checkUp.id}`}>
          Check-up
        </Link>
        <Link className="underline" href={`/internal-audits/${checkUp.audit.id}`}>
          {checkUp.audit.title}
        </Link>
      </p>
      <h1 className="mb-2 text-2xl">
        Corrective Action: {checkUp.control.code} {checkUp.control.title}
      </h1>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-rg-muted">
        <StatusChip tone="accent">{CORRECTIVE_ACTION_STATUS_LABEL[action.status]}</StatusChip>
        <span>Target: {target}</span>
        <span>Assignee: {action.assignee ? action.assignee.name : "Unassigned"}</span>
        {action.needsReassignment && <StatusChip tone="danger">Needs reassignment</StatusChip>}
        <span>Due: {action.dueDate ?? "No due date"}</span>
        <span>
          Created {action.createdAt.slice(0, 10)}
          {action.createdBy ? ` by ${action.createdBy.name}` : ""}
        </span>
      </div>
      {isAuditor && (
        <AssignmentForm
        // Remount on a saved change so the fields show what the server has.
        key={`${action.assignee?.id ?? ""}:${action.dueDate ?? ""}`}
        actionId={action.id}
        assignees={assignees}
        current={action.assignee && { ...action.assignee, eligible: !action.needsReassignment }}
        dueDate={action.dueDate}
        />
      )}
      {checkUp.evaluationComment && (
        <section aria-label="Finding" className="mb-6">
          <h2 className="mb-1 text-lg">Finding</h2>
          <p className="whitespace-pre-wrap text-sm">{checkUp.evaluationComment}</p>
        </section>
      )}
      {risk && (
        <section aria-label="Risk" className="mb-6">
          <h2 className="mb-1 text-lg">Risk</h2>
          <p className="text-sm">
            {risk.title}{" "}
            <Link className="underline" href={risk.systemId ? `/systems/${risk.systemId}` : "/risks/organization"}>
              Open the Risk
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
