"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import { loadWaiverControlRecords, WaiverRequestForm, type WaiverRequestOptions } from "@/app/waiver-approvals/WaiverRequestForm";
import { formatDay } from "@/lib/format";
import { latestPerControl, renewalLine, waiverTimeline, type WaiverLaneItem } from "@/lib/waiver-approval-lanes";
import { WAIVER_STATE_LABEL, WAIVER_STATE_TONE } from "@/lib/waiver-approval-rules";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";
import { STATUS_TEXT } from "./system-page-types";
import type { ControlAssessmentStatus } from "@prisma/client";

/**
 * The Waiver Approval of one Control, in the Control drawer beside the Control Assessment status (#603, #606): the state of the record
 * that stands for the Control, every record's actor, time and reason, the renewal history, and, for the System's current owner, the
 * request form. A Waived Assessment with no time-limited approval is labelled so and links to a new request (linking assigns no earlier
 * approval and no expiry). The Control may show Waived while its approval is Expired: the approval is a separate record and changes
 * no status and no score. It loads its own records, and the server returns them only for a System the reader may open, so a reader
 * who can't read the System sees nothing here. The server decides who may request and what a request may link.
 */

type Loaded = { items: WaiverApprovalDetail[]; options: WaiverRequestOptions | null } | { error: string };

const toLaneItem = (approval: WaiverApprovalDetail, systemId: string, controlId: string): WaiverLaneItem => ({
  id: approval.id,
  systemId,
  controlId,
  state: approval.state,
  expiresOn: approval.expiresOn,
  requestedAt: approval.requestedAt,
  decidedAt: approval.decidedAt,
  renewsId: approval.renewsId,
});

const day = (iso: string) => formatDay(`${iso.slice(0, 10)}T00:00:00.000Z`);

export function WaiverApprovalSection({
  systemId,
  controlId,
  canRequest,
  assessmentStatus = null,
}: {
  systemId: string;
  controlId: string;
  canRequest: boolean;
  /** The System's own Control Assessment status; null when it has none. */
  assessmentStatus?: ControlAssessmentStatus | null;
}) {
  const [result, setResult] = useState<Loaded | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadWaiverControlRecords<WaiverApprovalDetail>(systemId, controlId).then((loaded) => {
      if (!cancelled) setResult(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [systemId, controlId]);

  const reload = useCallback(async () => {
    setOpen(false);
    setResult(await loadWaiverControlRecords<WaiverApprovalDetail>(systemId, controlId));
  }, [systemId, controlId]);

  if (!result) return null;
  if ("error" in result) {
    // A quiet note, not an alert: this is a secondary section of the drawer, and a failed load shouldn't read as the drawer's own failure.
    return <p className="sc-faint">{result.error}</p>;
  }
  const options = canRequest ? result.options : null;
  const waived = assessmentStatus === "WAIVED";
  if (result.items.length === 0 && !options && !waived) return null;

  const lane = result.items.map((item) => toLaneItem(item, systemId, controlId));
  const standing = [...latestPerControl(lane).values()][0] ?? null;
  const holding = result.items.some((item) => item.state === "PENDING" || item.state === "APPROVED" || item.state === "EXPIRED");
  const noApproval = waived && !holding;
  const expiredButWaived = waived && standing?.state === "EXPIRED";
  const items = result.items;

  return (
    <section aria-label="Waiver Approvals" className="sc-section">
      <h3>Waiver Approval</h3>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
        <span>
          <span className="sc-faint">Control Assessment </span>
          {assessmentStatus ? STATUS_TEXT[assessmentStatus] : "Not started"}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="sc-faint">Waiver Approval </span>
          {noApproval ? (
            <StatusChip tone="warn">Waived, no time-limited approval</StatusChip>
          ) : standing ? (
            <StatusChip tone={WAIVER_STATE_TONE[standing.state]}>{WAIVER_STATE_LABEL[standing.state]}</StatusChip>
          ) : (
            <span>None</span>
          )}
        </span>
      </div>
      {noApproval && <p className="sc-faint">This Control was Waived without a Waiver Approval, so nothing limits it in time. A new request adds no earlier approval and no expiry.</p>}
      {expiredButWaived && <p className="sc-faint">The Control still shows Waived: the approval ran out, but it doesn&apos;t change the Assessment status. A fresh request is needed.</p>}

      {items.length > 0 && (
        <ul className="flex flex-col gap-2 text-sm">
          {items.map((item) => {
            const { terms } = renewalLine(items, item.id);
            return (
              <li key={item.id} className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <StatusChip tone={WAIVER_STATE_TONE[item.state]}>{WAIVER_STATE_LABEL[item.state]}</StatusChip>
                  <span>
                    requested by {item.requestedBy.name}, {item.endReason ? "approved term" : "expiry"} {item.expiresOn ? day(item.expiresOn) : `asked for ${day(item.requestedExpiry)}`}
                  </span>
                  <Link className="underline" href={`/waiver-approvals/${item.id}`}>
                    Open
                  </Link>
                </span>
                <ol className="ml-3 flex flex-col gap-0.5 border-l border-rg-line pl-3">
                  {waiverTimeline(item).map((event) => (
                    <li key={event.key}>
                      <b>{event.title}</b>
                      {event.who ? ` by ${event.who}` : ""}
                      {event.at ? `, ${formatDay(event.at)}` : ""}
                      {event.reason ? <span className="sc-faint">: {event.reason}</span> : null}
                    </li>
                  ))}
                </ol>
                {terms.length > 1 && terms[terms.length - 1].id === item.id && (
                  <span className="sc-faint ml-3">
                    Renewal history: {terms.map((term, index) => `${index === 0 ? "first" : `renewal ${index}`} (${WAIVER_STATE_LABEL[term.state].toLowerCase()})`).join(" → ")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {options && !options.hasPending && (open ? <WaiverRequestForm systemId={systemId} controlId={controlId} options={options} onDone={() => void reload()} linkWaivedAssessment={noApproval} /> : (
        <button type="button" className="hc-btn" onClick={() => setOpen(true)}>
          {options.currentApprovalId ? "Request a renewal" : "Request a waiver approval"}
        </button>
      ))}
      {options?.hasPending && <p className="sc-faint">A request is waiting for a decision.{options.currentApprovalId ? " The current approval stands until it is approved." : ""}</p>}
      <p className="sc-faint">A Waiver Approval is a separate, time-limited decision. It doesn&apos;t change this Control&apos;s status, the Requirement result or any Framework scoring.</p>
    </section>
  );
}
