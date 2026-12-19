import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";
import { WAIVER_STATE_LABEL, WAIVER_STATE_TONE } from "@/lib/waiver-approval-rules";
import { WaiverDecisionForm } from "./WaiverDecisionForm";
import { WaiverEndForm } from "./WaiverEndForm";

const day = (iso: string) => formatDay(`${iso}T00:00:00.000Z`);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-rg-muted">{label}</dt>
      <dd className="whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

/**
 * The read-only record of one Waiver Approval: what was asked, by whom, the decision and its reason, and where it stands. It shows the
 * approval beside the System's Control and changes nothing about the Control's own Assessment status. The caller has already decided
 * that the reader may see it (`getWaiverApproval`); the decision form appears only when the server says the reader may decide.
 */
export function WaiverApprovalView({ approval }: { approval: WaiverApprovalDetail }) {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <p className="mb-2 text-sm">
        <Link className="underline" href={`/systems/${approval.system.id}#controls/${encodeURIComponent(approval.control.code)}`}>
          {approval.system.name}: {approval.control.code}
        </Link>
      </p>
      <h1 className="mb-2 text-2xl">
        Waiver Approval: {approval.control.code} {approval.control.title}
      </h1>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-rg-muted">
        <StatusChip tone={WAIVER_STATE_TONE[approval.state]}>{WAIVER_STATE_LABEL[approval.state]}</StatusChip>
        <span>
          Requested by {approval.requestedBy.name} on {formatDay(approval.requestedAt)}
        </span>
        <span>System owner now: {approval.system.ownerName}</span>
      </div>
      {approval.system.closed && <p className="mb-4 rounded-[var(--rg-radius-md)] border border-rg-line p-3 text-sm">This System is closed, so the request can&apos;t be decided.</p>}

      {approval.canDecide && <WaiverDecisionForm approvalId={approval.id} controlCode={approval.control.code} maxExpiry={approval.maxExpiry ?? approval.requestedExpiry} />}

      {approval.canWithdraw && <WaiverEndForm mode="withdraw" approvalId={approval.id} controlCode={approval.control.code} />}
      {approval.canRevoke && <WaiverEndForm mode="revoke" approvalId={approval.id} controlCode={approval.control.code} />}

      <dl className="flex flex-col gap-4 text-sm">
        <Field label="Rationale">{approval.rationale}</Field>
        <Field label="Residual exposure">{approval.residualExposure}</Field>
        <Field label="Requested expiry">{day(approval.requestedExpiry)} (valid through that UTC day)</Field>
        <Field label="Compensating Controls">
          {approval.compensatingControls.length > 0 ? approval.compensatingControls.map((control) => `${control.code} ${control.title}`).join("; ") : "None"}
          {approval.compensatingExplanation ? `\n${approval.compensatingExplanation}` : ""}
        </Field>
        {approval.risk && <Field label="Linked Risk">{approval.risk.title}</Field>}
        {approval.assessmentStatus && <Field label="Linked Assessment">The Control&apos;s Assessment, currently {approval.assessmentStatus.toLowerCase().replace(/_/g, " ")}</Field>}
        {approval.decidedBy && approval.decidedAt && (
          <>
            <Field label="Decision">
              {approval.status === "REJECTED" ? "Rejected" : "Approved"} by {approval.decidedBy.name} on {formatDay(approval.decidedAt)}
            </Field>
            <Field label="Reason">{approval.decisionReason}</Field>
          </>
        )}
        {approval.endedAt && (
          <>
            <Field label="How it ended">
              {approval.status === "WITHDRAWN" && `Withdrawn by ${approval.endedBy?.name ?? "the owner"} on ${formatDay(approval.endedAt)}`}
              {approval.status === "REVOKED" && `Revoked by ${approval.endedBy?.name ?? "an approver"} on ${formatDay(approval.endedAt)}: authorization ended at once`}
              {approval.status === "ENDED" && `Ended on ${formatDay(approval.endedAt)}: ${approval.endCauseLabel ?? "the System no longer needed it"}. A fresh request is needed to bring it back.`}
            </Field>
            {approval.status !== "ENDED" && <Field label="Reason">{approval.endReason}</Field>}
          </>
        )}
        {approval.expiresOn && approval.endedAt && <Field label="Approved term">Was valid through {day(approval.expiresOn)} (UTC); ended {formatDay(approval.endedAt)}</Field>}
        {approval.expiresOn && !approval.endedAt && <Field label="Expires">Valid through {day(approval.expiresOn)} (UTC)</Field>}
        {approval.termReason && <Field label="Term shortened because">{approval.termReason}</Field>}
        {approval.renewsId && (
          <Field label="Renews">
            <Link className="underline" href={`/waiver-approvals/${approval.renewsId}`}>
              The earlier approval
            </Link>
            {approval.status === "PENDING" && ": it stays in force until this renewal is approved."}
            {approval.status === "APPROVED" && `: replaced by this renewal on ${approval.decidedAt ? formatDay(approval.decidedAt) : "the decision date"}.`}
            {approval.status === "REJECTED" && ": this renewal was rejected, the earlier approval keeps its term."}
            {approval.status === "SUPERSEDED" && ": replaced by this renewal when it was approved, and since superseded in turn."}
          </Field>
        )}
        {approval.supersededById && (
          <Field label="Superseded by">
            <Link className="underline" href={`/waiver-approvals/${approval.supersededById}`}>
              The renewal or approval that took over
            </Link>
          </Field>
        )}
      </dl>
      <p className="mt-6 text-sm text-rg-muted">A Waiver Approval is a separate record: it doesn&apos;t change the Control&apos;s Assessment status or any Framework scoring.</p>
    </div>
  );
}
