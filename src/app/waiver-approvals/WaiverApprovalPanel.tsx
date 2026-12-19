"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import { latestPerControl, renewalLine, waiverDaysLeft, waiverTimeline, type WaiverLaneItem } from "@/lib/waiver-approval-lanes";
import { WAIVER_STATE_LABEL, WAIVER_STATE_TONE } from "@/lib/waiver-approval-rules";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";
import { WaiverDecisionForm } from "./WaiverDecisionForm";
import { WaiverEndForm } from "./WaiverEndForm";
import { WaiverRequestAction } from "./WaiverRequestForm";

const day = (iso: string) => formatDay(`${iso.slice(0, 10)}T00:00:00.000Z`);

const toLaneItem = (approval: WaiverApprovalDetail): WaiverLaneItem => ({
  id: approval.id,
  systemId: approval.system.id,
  controlId: approval.control.id,
  state: approval.state,
  expiresOn: approval.expiresOn,
  requestedAt: approval.requestedAt,
  decidedAt: approval.decidedAt,
  renewsId: approval.renewsId,
});

/** What a waiting renewal means for the approval it renews, from that approval's own state. */
function earlierApprovalNote(earlier: WaiverApprovalDetail | undefined): string {
  if (!earlier) return "Nothing is in force until the renewal is approved.";
  const through = earlier.expiresOn ? day(earlier.expiresOn) : "";
  switch (earlier.state) {
    case "APPROVED":
      return `The earlier approval stays in force through ${through} unless revoked.`;
    case "EXPIRED":
      return `The earlier approval expired on ${through}; nothing is in force until this renewal is approved.`;
    case "REVOKED":
      return `The earlier approval was revoked${earlier.endedAt ? ` on ${formatDay(earlier.endedAt)}` : ""}; nothing is in force until this renewal is approved.`;
    case "ENDED":
      return `The earlier approval ended${earlier.endedAt ? ` on ${formatDay(earlier.endedAt)}` : ""}; nothing is in force until this renewal is approved.`;
    default:
      return "Nothing is in force until this renewal is approved.";
  }
}

/** One sentence on where the record stands, and what that does and doesn't change. */
export function waiverStateNote(approval: WaiverApprovalDetail, today: string, records: WaiverApprovalDetail[] = []): { tone: "" | "warn" | "bad" | "ok"; text: string } {
  const through = approval.expiresOn ? day(approval.expiresOn) : "";
  switch (approval.state) {
    case "PENDING":
      return { tone: "", text: approval.renewsId ? `Waiting for a decision. ${earlierApprovalNote(records.find((record) => record.id === approval.renewsId))}` : "Waiting for a decision. Nothing is in force until it is approved." };
    case "APPROVED": {
      const left = approval.expiresOn ? waiverDaysLeft(approval.expiresOn, today) : null;
      return {
        tone: left !== null && left <= 30 ? "warn" : "ok",
        text: `In force through ${through} (UTC)${left === null ? "" : left === 0 ? ", the last valid day" : `, ${left} days left`}. The Control stays Waived; this approval is only the time limit on that.`,
      };
    }
    case "EXPIRED":
      return { tone: "bad", text: `Expired after ${through}. The Control may still show Waived, because the Assessment status is unchanged; the Waiver Approval is what ran out. A fresh request is needed.` };
    case "REJECTED":
      return { tone: "", text: "Rejected. The Control keeps its Assessment status; nothing was approved." };
    case "WITHDRAWN":
      return { tone: "", text: "Withdrawn by the owner. Nobody decided it; a new request can be filed." };
    case "REVOKED":
      return { tone: "bad", text: "Revoked: authorization ended at once. The Assessment status is unchanged, but there is no longer a time-limited approval behind it." };
    case "ENDED":
      return { tone: "", text: `Ended on its own: ${approval.endCauseLabel ?? "the System no longer needed it"}. A fresh request is needed to bring it back.` };
    case "SUPERSEDED":
      return { tone: "", text: "Replaced by its renewal when that was approved." };
  }
}

/**
 * One Waiver Approval as the queue shows it beside the list (#606, design proposal A): where it stands, what the reader may do with
 * it on top (decide, revoke, withdraw, renew), the record, the renewal line and the history of who did what and why. `records` are
 * every Waiver Approval of the same System and Control, newest first. The buttons appear only where the server said the reader may
 * (`canDecide` and the rest); the server decides again, and a refresh reloads the queue. It changes no Assessment status and no score.
 */
export function WaiverApprovalPanel({ approval, records, today, hrefFor }: { approval: WaiverApprovalDetail; records: WaiverApprovalDetail[]; today: string; hrefFor: (id: string) => string }) {
  const router = useRouter();
  const note = waiverStateNote(approval, today, records);
  const lane = records.map(toLaneItem);
  const standing = latestPerControl(lane).get(`${approval.system.id}:${approval.control.id}`);
  const isStanding = standing?.id === approval.id;
  const hasPending = records.some((record) => record.state === "PENDING");
  // A renewal while the approval is current; a fresh request once it ran out. Only on the record that stands for the Control.
  const canAsk = approval.canRequest && isStanding && !hasPending && (approval.state === "APPROVED" || approval.state === "EXPIRED" || approval.state === "REVOKED" || approval.state === "ENDED" || approval.state === "REJECTED" || approval.state === "WITHDRAWN");
  const { terms, attempts } = renewalLine(records, approval.id);
  const timeline = waiverTimeline(approval);

  return (
    <div className="wq-panel">
      <div className="wq-head">
        <p className="wq-sub">
          <Link href={`/systems/${approval.system.id}#controls/${encodeURIComponent(approval.control.code)}`}>
            {approval.system.name}: {approval.control.code}
          </Link>
        </p>
        <h3>
          {approval.control.code} {approval.control.title}
        </h3>
        <StatusChip tone={WAIVER_STATE_TONE[approval.state]}>{WAIVER_STATE_LABEL[approval.state]}</StatusChip>
      </div>
      <p className={`wq-note ${note.tone}`}>{note.text}</p>
      {approval.system.closed && <p className="wq-note">This System is closed, so nothing here can be decided or requested.</p>}

      {approval.canDecide && <WaiverDecisionForm approvalId={approval.id} controlCode={approval.control.code} maxExpiry={approval.maxExpiry ?? approval.requestedExpiry} />}
      {approval.canWithdraw && <WaiverEndForm mode="withdraw" approvalId={approval.id} controlCode={approval.control.code} />}
      {approval.canRevoke && <WaiverEndForm mode="revoke" approvalId={approval.id} controlCode={approval.control.code} />}
      {canAsk && (
        <WaiverRequestAction
          key={`${approval.id}:${approval.state}`}
          systemId={approval.system.id}
          controlId={approval.control.id}
          label={approval.state === "APPROVED" ? "Request a renewal" : "Request again"}
          onDone={() => router.refresh()}
        />
      )}

      <dl className="wq-kv">
        <dt>System owner now</dt>
        <dd>{approval.system.ownerName}</dd>
        <dt>Requested</dt>
        <dd>
          {approval.requestedBy.name} on {formatDay(approval.requestedAt)}
        </dd>
        <dt>Rationale</dt>
        <dd>{approval.rationale}</dd>
        <dt>Residual exposure</dt>
        <dd>{approval.residualExposure}</dd>
        <dt>Requested expiry</dt>
        <dd>{day(approval.requestedExpiry)} (valid through that UTC day)</dd>
        <dt>Compensating Controls</dt>
        <dd>
          {approval.compensatingControls.length > 0 ? approval.compensatingControls.map((control) => `${control.code} ${control.title}`).join("; ") : "None"}
          {approval.compensatingExplanation ? `\n${approval.compensatingExplanation}` : ""}
        </dd>
        {approval.risk && (
          <>
            <dt>Linked Risk</dt>
            <dd>{approval.risk.title}</dd>
          </>
        )}
        {approval.expiresOn && (
          <>
            <dt>{approval.endedAt ? "Approved term" : "Valid through"}</dt>
            <dd>{approval.endedAt ? `Was valid through ${day(approval.expiresOn)} (UTC); ended ${formatDay(approval.endedAt)}` : `${day(approval.expiresOn)} (UTC)`}</dd>
          </>
        )}
        {approval.assessmentStatus && (
          <>
            <dt>Control Assessment</dt>
            <dd>{approval.assessmentStatus.toLowerCase().replace(/_/g, " ")} (unchanged by this approval)</dd>
          </>
        )}
      </dl>

      {(terms.length > 1 || attempts.length > 0) && (
        <section aria-label="Renewal history" className="wq-sec">
          <h4>Renewal history</h4>
          <ol className="wq-chain">
            {terms.map((term, index) => (
              <li key={term.id} aria-current={term.id === approval.id ? "true" : undefined}>
                <span className="dot">{index + 1}</span>
                <span>
                  {term.id === approval.id ? (
                    <b>This record</b>
                  ) : (
                    <Link href={hrefFor(term.id)} scroll={false}>
                      {index === 0 ? "First approval" : `Renewal ${index}`}
                    </Link>
                  )}{" "}
                  <StatusChip tone={WAIVER_STATE_TONE[term.state]}>{WAIVER_STATE_LABEL[term.state]}</StatusChip>
                  <small>
                    {term.expiresOn ? `through ${day(term.expiresOn)}` : `asked for ${day(term.requestedExpiry)}`}, requested {formatDay(term.requestedAt)}
                  </small>
                </span>
              </li>
            ))}
            {attempts.map((attempt) => (
              <li key={attempt.id} aria-current={attempt.id === approval.id ? "true" : undefined}>
                <span className="dot">·</span>
                <span>
                  {attempt.id === approval.id ? (
                    <b>This record</b>
                  ) : (
                    <Link href={hrefFor(attempt.id)} scroll={false}>
                      {attempt.renewsId ? "A renewal request" : "A request"}
                    </Link>
                  )}{" "}
                  <StatusChip tone={WAIVER_STATE_TONE[attempt.state]}>{WAIVER_STATE_LABEL[attempt.state]}</StatusChip>
                  <small>requested {formatDay(attempt.requestedAt)}: not a term</small>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {approval.supersededById && (
        <p className="wq-sub">
          <Link href={hrefFor(approval.supersededById)} scroll={false}>
            The renewal that took over
          </Link>
        </p>
      )}

      <section aria-label="Record" className="wq-sec">
        <h4>Record</h4>
        <ol className="wq-tl">
          {timeline.map((event) => (
            <li key={event.key}>
              <span>
                <b>{event.title}</b>
                {event.who ? ` by ${event.who}` : ""}
                {event.at ? ` · ${formatDay(event.at)}` : ""}
              </span>
              {event.reason && <blockquote>{event.reason}</blockquote>}
            </li>
          ))}
        </ol>
      </section>
      <p className="wq-sub">A Waiver Approval is a separate record: it doesn&apos;t change the Control&apos;s Assessment status, the Requirement result or any Framework scoring.</p>
    </div>
  );
}

/** A Waived Assessment with no time-limited approval: the queue's own row, with a way to ask for one. */
export function WaiverNoApprovalPanel({ item }: { item: { assessmentId: string; system: { id: string; name: string; ownerName: string }; control: { id: string; code: string; title: string }; canRequest: boolean } }) {
  const router = useRouter();
  return (
    <div className="wq-panel">
      <div className="wq-head">
        <p className="wq-sub">
          <Link href={`/systems/${item.system.id}#controls/${encodeURIComponent(item.control.code)}`}>
            {item.system.name}: {item.control.code}
          </Link>
        </p>
        <h3>
          {item.control.code} {item.control.title}
        </h3>
        <StatusChip tone="warn">Waived, no time-limited approval</StatusChip>
      </div>
      <p className="wq-note warn">
        This Control was Waived without a Waiver Approval, so nothing limits it in time. Linking a new request adds no earlier approval and no expiry; the approval starts the day it is decided.
      </p>
      <p className="wq-sub">System owner: {item.system.ownerName}</p>
      {item.canRequest && <WaiverRequestAction systemId={item.system.id} controlId={item.control.id} label="Request a Waiver Approval" linkWaivedAssessment onDone={() => router.refresh()} />}
      <p className="wq-sub">A Waiver Approval is a separate record: it doesn&apos;t change the Control&apos;s Assessment status or any Framework scoring.</p>
    </div>
  );
}
