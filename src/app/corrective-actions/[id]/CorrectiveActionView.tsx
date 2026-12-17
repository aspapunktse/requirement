import Link from "next/link";
import {
  canAssignCorrectiveActions,
  canDecideCorrectiveActionRevisions,
  CORRECTIVE_ACTION_DECISION_LABEL,
  CORRECTIVE_ACTION_PAUSED_LABEL,
  CORRECTIVE_ACTION_STATUS_LABEL,
} from "@/lib/corrective-action-rules";
import { canReadCheckUp } from "@/lib/check-up-response-rules";
import { canReadInternalAudits } from "@/lib/internal-audit-rules";
import { safeHttpUrl } from "@/lib/check-up-response-rules";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import type { CorrectiveActionDetail } from "@/lib/corrective-actions";
import type { UserRole } from "@prisma/client";
import { AssignmentForm } from "./AssignmentForm";
import { DecisionForm } from "./DecisionForm";
import { SubmitRevisionForm } from "./SubmitRevisionForm";
import { StatusChip } from "@/components/ui/StatusChip";

/**
 * One Corrective Action as `/corrective-actions/[id]` (#586) and the queue page's detail panel (#595) show it: the same parts, so
 * the two can't drift. The caller has already decided that `user` may read `action` (`canReadCorrectiveActionAs`) and, for an
 * Internal Auditor, loaded the eligible `assignees`. `variant` only changes the framing: the full page has an h1 and a link to the
 * queue, the panel an h3 and a link to the full page.
 *
 * Read-only for Internal Auditors, the action's eligible assignee (#587) and its current target owner (#589, who only follows).
 * Reading it grants nothing else: the Check-up, audit and Risk are linked and shown only to someone who can already open them
 * (`canReadCheckUp`, `canReadInternalAudits`), so a delegated assignee sees the finding summary, the action's own history and its
 * evidence references and no more. While the System is closed the action is paused (#589): the forms are hidden and a notice says
 * so, the history stays. An Internal Auditor assigns it and sets its due date (#587), the assignee submits a revision and an
 * Internal Auditor verifies or returns it (#588), and every revision, its references, decision, actor and time are listed newest first.
 */
export function CorrectiveActionView({
  user,
  action,
  assignees,
  variant,
}: {
  user: { id: string; role: UserRole };
  action: CorrectiveActionDetail;
  assignees: { id: string; name: string }[];
  variant: "page" | "panel";
}) {
  const { checkUp, risk } = action;
  const isAuditor = canAssignCorrectiveActions(user);
  const target = checkUp.target.kind === "system" ? checkUp.target.name : "Organization";
  const latest = action.revisions.at(-1) ?? null;
  const isAssignee = action.assignee?.id === user.id && !action.needsReassignment && !isAuditor;
  const paused = action.pausedReason !== null;
  const followsOnly = !isAuditor && !isAssignee && action.targetOwnerId === user.id;
  const mayOpenCheckUp = canReadCheckUp(user, action.targetOwnerId);
  const mayOpenAudit = canReadInternalAudits(user);
  const canSubmit = !paused && isAssignee && (action.status === "OPEN" || action.status === "RETURNED");
  const pending = action.status === "SUBMITTED" && latest && latest.decision === null ? latest : null;
  // Only an Internal Auditor who submitted it (as an assignee, before being made one) gets the self-verification note; the assignee gets the neutral one.
  const ownPending = pending !== null && isAuditor && pending.submittedBy?.id === user.id;
  const canDecide = !paused && pending !== null && canDecideCorrectiveActionRevisions(user) && !ownPending;
  return (
    <div className={variant === "page" ? "mx-auto max-w-4xl p-6" : ""}>
      <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {variant === "page" ? (
          <Link className="underline" href="/corrective-actions">
            Corrective action queue
          </Link>
        ) : (
          <Link className="underline" href={`/corrective-actions/${action.id}`}>
            Open the full page
          </Link>
        )}
        {mayOpenCheckUp && (
          <Link className="underline" href={`/check-ups/${checkUp.id}`}>
            Check-up
          </Link>
        )}
        {mayOpenAudit && (
          <Link className="underline" href={`/internal-audits/${checkUp.audit.id}`}>
            {checkUp.audit.title}
          </Link>
        )}
      </p>
      {variant === "page" ? (
        <h1 className="mb-2 text-2xl">
          Corrective Action: {checkUp.control.code} {checkUp.control.title}
        </h1>
      ) : (
        <h3 className="mb-2 text-lg font-semibold">
          {checkUp.control.code} {checkUp.control.title}
        </h3>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-rg-muted">
        <StatusChip tone={action.status === "VERIFIED" ? "success" : action.status === "RETURNED" ? "warn" : "accent"}>{CORRECTIVE_ACTION_STATUS_LABEL[action.status]}</StatusChip>
        <span>Target: {target}</span>
        <span>Assignee: {action.assignee ? action.assignee.name : "Unassigned"}</span>
        {action.needsReassignment && <StatusChip tone="danger">Needs reassignment</StatusChip>}
        <span>Due: {action.dueDate ?? "No due date"}</span>
        <span>
          Created {action.createdAt.slice(0, 10)}
          {action.createdBy ? ` by ${action.createdBy.name}` : ""}
        </span>
      </div>
      {paused && (
        <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-gold bg-rg-gold-soft px-3 py-2 text-sm">
          <b>{CORRECTIVE_ACTION_PAUSED_LABEL}.</b> {action.pausedReason}. The action is read-only and out of the queues until the System is reopened (a Rejected System stays closed); its
          due date and history are kept.
        </p>
      )}
      {followsOnly && (
        <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-paper px-3 py-2 text-sm">
          <b>You follow this action</b> as the owner of the target. You can read its progress; the assignee and the audit team carry it out.
        </p>
      )}
      {action.status === "VERIFIED" && (
        <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-paper px-3 py-2 text-sm">
          <b>Verified.</b> An Internal Auditor closed this action. It is final: it can&apos;t be reopened, resubmitted or reassigned, and verifying it changed nothing else.
        </p>
      )}
      {pending && isAssignee && (
        <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-paper px-3 py-2 text-sm">
          <b>With the audit team.</b> Your revision {pending.number} waits for an Internal Auditor to verify it.
        </p>
      )}
      {ownPending && (
        <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-danger bg-rg-danger-soft px-3 py-2 text-sm">
          <b>You submitted this revision.</b> Another Internal Auditor verifies it, never its submitter. It stays in the queue for the rest of the audit team.
        </p>
      )}
      {action.status === "RETURNED" && latest?.decision === "RETURNED" && isAssignee && (
        <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-gold bg-rg-gold-soft px-3 py-2 text-sm">
          <b>
            Returned by {latest.decidedBy?.name ?? "an Internal Auditor"} on {latest.decidedAt ? formatDay(latest.decidedAt) : ""}.
          </b>{" "}
          {latest.decisionReason}
        </p>
      )}
      {isAuditor && !paused && action.status !== "VERIFIED" && (
        <AssignmentForm
        // Remount on a saved change so the fields show what the server has.
        key={`${action.assignee?.id ?? ""}:${action.dueDate ?? ""}`}
        actionId={action.id}
        assignees={assignees}
        current={action.assignee && { ...action.assignee, eligible: !action.needsReassignment }}
        dueDate={action.dueDate}
        />
      )}
      {canDecide && pending && (
        <section aria-label="Verification" className="mb-6">
          <h2 className="mb-1 text-lg">Verification</h2>
          <DecisionForm actionId={action.id} revisionId={pending.id} revisionNumber={pending.number} assigneeName={action.assignee?.name ?? null} />
        </section>
      )}
      {canSubmit && (
        <section aria-label="Submission" className="mb-6">
          <h2 className="mb-1 text-lg">{action.status === "RETURNED" ? "Resubmit" : "Submit your fix"}</h2>
          <SubmitRevisionForm actionId={action.id} resubmitting={action.status === "RETURNED"} evidenceOf={checkUp.target.kind === "system" ? "the System's" : "the Control's"} />
        </section>
      )}
      {checkUp.evaluationComment && (
        <section aria-label="Finding" className="mb-6">
          <h2 className="mb-1 text-lg">Finding</h2>
          <p className="whitespace-pre-wrap text-sm">{checkUp.evaluationComment}</p>
        </section>
      )}
      {risk && mayOpenAudit && (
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
      <section aria-label="Revision history" className="mb-6">
        <h2 className="mb-2 text-lg">Revision history</h2>
        {action.revisions.length === 0 ? (
          <p className="text-sm text-rg-muted">No revision has been submitted yet.</p>
        ) : (
          <ol className="flex flex-col gap-4">
            {[...action.revisions].reverse().map((revision) => (
              <li key={revision.id} className="rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-3 text-sm">
                <p>
                  <b>Revision {revision.number}</b> submitted by {revision.submittedBy?.name ?? "a former User"} on {formatDay(revision.submittedAt)}
                </p>
                <p className="my-2 whitespace-pre-wrap">{revision.description}</p>
                <ul className="mb-2 flex flex-col gap-1">
                  {revision.references.map((reference, index) => {
                    const href = safeHttpUrl(reference.url);
                    return (
                      <li key={index}>
                        {href ? (
                          <a className="underline" href={href} target="_blank" rel="noopener noreferrer">
                            {reference.url}
                          </a>
                        ) : (
                          reference.url
                        )}
                        {reference.note && <span className="ml-2 text-rg-muted">{reference.note}</span>}
                      </li>
                    );
                  })}
                </ul>
                {revision.decision ? (
                  <p>
                    <b>{CORRECTIVE_ACTION_DECISION_LABEL[revision.decision]}</b> by {revision.decidedBy?.name ?? "a former User"}
                    {revision.decidedAt ? ` on ${formatDay(revision.decidedAt)}` : ""}
                    {revision.decisionReason && <span className="block whitespace-pre-wrap text-rg-muted">{revision.decisionReason}</span>}
                  </p>
                ) : (
                  <p className="text-rg-muted">Waiting for an Internal Auditor.</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
