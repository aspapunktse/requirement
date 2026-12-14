"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { DEACTIVATED_MARK } from "@/lib/active-user";
import type { VendorReviewView } from "@/lib/vendor-reviews";

const HISTORY_LABEL = {
  PROGRAMME_SET: "Programme",
  REASSIGNED: "Reassigned",
  SCHEDULE_STOPPED: "Schedule stopped",
  REVIEW_OPENED: "Review opened",
  REVIEW_ENDED: "Review ended",
  REVIEW_COMPLETED: "Review completed",
  SCOPE_ADDED: "Scope",
  SCOPE_REMOVED: "Scope",
  REVIEW_SUBMITTED: "Submitted",
  REVIEW_RETURNED: "Returned",
  REVIEW_DECIDED: "Decision",
  ESCALATION_ACKNOWLEDGED: "Escalation acknowledged",
  FOLLOW_UP_DONE: "Follow-up done",
} as const;

const STATE_LABEL = { OPEN: "Open", OVERDUE: "Overdue" } as const;

type Action = "set" | "reassign" | "stop" | "critical" | null;

async function errorOf(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({}));
  return typeof body.error === "string" ? body.error : fallback;
}

const personLabel = (person: { name: string; deactivated: boolean }) => (person.deactivated ? `${person.name} ${DEACTIVATED_MARK}` : person.name);

/**
 * The review programme of a Vendor (#568): whether it is Critical, who owns and reviews the relationship, the next due date and the
 * state of the current review. The page renders it only for Admins, Compliance Managers and the named owner and reviewer. A
 * Compliance Manager sets the programme, reassigns the owner or reviewer and stops the schedule, each with a reason; an Admin or
 * Compliance Manager marks the Vendor Critical or clears it.
 */
export function VendorReviewProgramme({ vendorId, view }: { vendorId: string; view: VendorReviewView }) {
  const router = useRouter();
  const { programme, currentReview } = view;
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [firstDueDate, setFirstDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const running = programme !== null && programme.stoppedAt === null;
  const owners = view.people ?? [];
  const reviewers = owners.filter((person) => person.role === "COMPLIANCE_MANAGER");

  function open(next: Action) {
    setError(null);
    setReason("");
    setOwnerId(next === "set" && programme ? programme.owner.id : "");
    setReviewerId(next === "set" && programme ? programme.reviewer.id : "");
    setFirstDueDate(next === "set" && programme ? programme.firstDueDate : "");
    setAction(next);
  }

  async function send(url: string, method: string, body: unknown, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        setError(await errorOf(response, fallback));
        return;
      }
      setAction(null);
      setReason("");
      router.refresh();
    } catch {
      setError(fallback);
    } finally {
      setBusy(false);
    }
  }

  const base = `/api/vendors/${vendorId}`;
  const reasonField = (id: string, label: string) => (
    <label htmlFor={id}>
      {label}
      <textarea id={id} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
    </label>
  );
  const cancel = (
    <button type="button" className="hc-btn" disabled={busy} onClick={() => setAction(null)}>
      Cancel
    </button>
  );

  return (
    <section className="hc-card" aria-labelledby="vd-review-h">
      <div className="hc-card-h">
        <h2 id="vd-review-h">Review programme</h2>
        {view.critical && <span className="vd-tag">Critical</span>}
      </div>
      <div className="vd-body">
        {error && (
          <p role="alert" className="vd-err">
            {error}
          </p>
        )}

        {!view.critical && <p className="muted">This Vendor is not Critical, so it has no review schedule.</p>}
        {view.critical && !programme && <p className="muted">No review programme is set yet: a Compliance Manager names the owner and reviewer and the first due date.</p>}

        {programme && (
          <dl className="sc-about">
            <div>
              <dt>Relationship owner</dt>
              <dd>{personLabel(programme.owner)}</dd>
            </div>
            <div>
              <dt>Reviewer</dt>
              <dd>{personLabel(programme.reviewer)}</dd>
            </div>
            <div>
              <dt>First due date</dt>
              <dd>{formatDay(programme.firstDueDate)}, then every 12 months</dd>
            </div>
            <div>
              <dt>{running ? "Next due date" : "Schedule"}</dt>
              <dd>{running ? formatDay(programme.nextDueDate) : `Stopped: ${programme.stoppedReason ?? ""}`}</dd>
            </div>
            <div>
              <dt>Last decision</dt>
              <dd>
                {view.summary.lastDecision ? (
                  <>
                    {view.summary.lastDecision.label}, {formatDay(view.summary.lastDecision.date)}{" "}
                    <Link href={`/vendors/${vendorId}/reviews/${view.summary.lastDecision.reviewId}`}>Open the review</Link>
                  </>
                ) : (
                  "None yet"
                )}
              </dd>
            </div>
            <div>
              <dt>Current review</dt>
              <dd>
                {currentReview ? (
                  <>
                    {STATE_LABEL[currentReview.state]}, due {formatDay(currentReview.dueDate)}
                    {currentReview.returned ? ", returned for updates" : currentReview.submitted ? ", submitted" : ""}{" "}
                    <Link href={`/vendors/${vendorId}/reviews/${currentReview.id}`}>Open the review</Link>
                  </>
                ) : (
                  "None open"
                )}
              </dd>
            </div>
          </dl>
        )}

        {view.summary.openFollowUps.length > 0 && (
          <>
            <h3>Open follow-ups</h3>
            <ul className="vd-list" aria-label="Open follow-ups">
              {view.summary.openFollowUps.map((item) => (
                <li key={item.id}>
                  <Link href={`/vendors/${vendorId}/follow-ups/${item.id}`}>{item.title}</Link>: {item.owner.name}, due {formatDay(item.dueDate)}
                  {item.overdue ? " (overdue)" : ""}
                  {item.risk && (
                    <>
                      {", Risk "}
                      <Link href={item.risk.href}>{item.risk.title}</Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        {running && (programme.unavailable.owner || programme.unavailable.reviewer) && (
          <p role="status" className="vd-err">
            {programme.unavailable.owner && "The relationship owner is deactivated. "}
            {programme.unavailable.reviewer && "The reviewer is deactivated or is no longer a Compliance Manager. "}
            {view.canManage ? "Reassign them below." : "A Compliance Manager has to reassign them."}
          </p>
        )}

        {action === null && (
          <div className="vd-btns">
            {view.canSetCritical && (
              <button type="button" className="hc-btn" onClick={() => open("critical")}>
                {view.critical ? "Clear Critical" : "Mark as Critical"}
              </button>
            )}
            {view.canManage && view.critical && !view.retired && (!running || !currentReview) && (
              <button type="button" className="hc-btn" onClick={() => open("set")}>
                {programme ? (running ? "Change the programme" : "Restart the schedule") : "Set the programme"}
              </button>
            )}
            {view.canManage && running && (
              <button type="button" className="hc-btn" onClick={() => open("reassign")}>
                Reassign
              </button>
            )}
            {view.canManage && running && (
              <button type="button" className="hc-btn" onClick={() => open("stop")}>
                Stop the schedule
              </button>
            )}
          </div>
        )}

        {action === "critical" && (
          <form
            className="vd-form"
            onSubmit={(event) => {
              event.preventDefault();
              send(`${base}/critical`, "POST", { critical: !view.critical, reason: reason.trim() }, "Failed to change the Critical mark");
            }}
          >
            {reasonField("vd-critical-reason", view.critical ? "Reason for clearing Critical" : "Reason for marking Critical")}
            <div className="vd-btns">
              <button type="submit" className="hc-btn primary" disabled={busy || reason.trim() === ""}>
                {view.critical ? "Clear Critical" : "Mark as Critical"}
              </button>
              {cancel}
            </div>
          </form>
        )}

        {action === "set" && (
          <form
            className="vd-form"
            onSubmit={(event) => {
              event.preventDefault();
              send(`${base}/review-programme`, "PUT", { ownerId, reviewerId, firstDueDate, reason: reason.trim() }, "Failed to save the review programme");
            }}
          >
            <label>
              Relationship owner
              <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} disabled={busy}>
                <option value="">Pick an active User</option>
                {owners.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reviewer (a Compliance Manager other than the owner)
              <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)} disabled={busy}>
                <option value="">Pick a Compliance Manager</option>
                {reviewers.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              First due date
              <input type="date" value={firstDueDate} onChange={(event) => setFirstDueDate(event.target.value)} disabled={busy} />
            </label>
            {reasonField("vd-set-reason", "Reason")}
            <div className="vd-btns">
              <button type="submit" className="hc-btn primary" disabled={busy || !ownerId || !reviewerId || !firstDueDate || reason.trim() === ""}>
                Save
              </button>
              {cancel}
            </div>
          </form>
        )}

        {action === "reassign" && programme && (
          <form
            className="vd-form"
            onSubmit={(event) => {
              event.preventDefault();
              send(
                `${base}/review-programme/reassign`,
                "POST",
                { ...(ownerId && { ownerId }), ...(reviewerId && { reviewerId }), reason: reason.trim() },
                "Failed to reassign the review",
              );
            }}
          >
            <p className="muted">The due date stays the same.</p>
            <label>
              Relationship owner
              <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} disabled={busy}>
                <option value="">Keep {personLabel(programme.owner)}</option>
                {owners.filter((person) => person.id !== programme.owner.id).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reviewer
              <select value={reviewerId} onChange={(event) => setReviewerId(event.target.value)} disabled={busy}>
                <option value="">Keep {personLabel(programme.reviewer)}</option>
                {reviewers.filter((person) => person.id !== programme.reviewer.id).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            {reasonField("vd-reassign-reason", "Reason")}
            <div className="vd-btns">
              <button type="submit" className="hc-btn primary" disabled={busy || (!ownerId && !reviewerId) || reason.trim() === ""}>
                Reassign
              </button>
              {cancel}
            </div>
          </form>
        )}

        {action === "stop" && (
          <form
            className="vd-form"
            onSubmit={(event) => {
              event.preventDefault();
              send(`${base}/review-programme/stop`, "POST", { reason: reason.trim() }, "Failed to stop the schedule");
            }}
          >
            <p className="muted">No further review opens{currentReview ? ", and the open review ends" : ""}. The history is kept.</p>
            {reasonField("vd-stop-reason", "Reason (for example, the relationship has ended)")}
            <div className="vd-btns">
              <button type="submit" className="hc-btn primary" disabled={busy || reason.trim() === ""}>
                Stop the schedule
              </button>
              {cancel}
            </div>
          </form>
        )}

        {view.history.length > 0 && (
          <ul className="vd-list" aria-label="Review history">
            {view.history.map((item) => (
              <li key={item.id}>
                <strong>{HISTORY_LABEL[item.kind]}</strong> by {item.who}, {formatDay(item.at)}: {item.detail}
                {item.reason ? `. Reason: ${item.reason}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
