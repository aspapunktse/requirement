"use client";

import { useState } from "react";
import { MAX_RENEWAL_ITEMS, RENEWAL_OUTCOME_LABEL, RENEWAL_STATE_LABEL, type RenewalRevisionView, type RenewalView } from "@/lib/evidence-renewal-rules";

const todayText = () => new Date().toISOString().slice(0, 10);
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

async function errorOf(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body?.error === "string" ? body.error : fallback;
}

/** One revision as submitted, with the reviewer's marks and decision once there are any. Read-only. */
function Revision({ revision, controlCode }: { revision: RenewalRevisionView; controlCode: string }) {
  return (
    <li className="sc-evitem" aria-label={`Revision ${revision.number} of ${controlCode}`}>
      <div>
        <strong>Revision {revision.number}</strong>{" "}
        <span className="sc-faint">
          submitted by {revision.submittedBy}, {day(revision.submittedAt)}
        </span>
        {revision.decision === "ACCEPTED" && revision.outcome && (
          <p>
            <strong>{RENEWAL_OUTCOME_LABEL[revision.outcome]}</strong>{" "}
            <span className="sc-faint">
              by {revision.decidedBy}, {revision.decidedAt ? day(revision.decidedAt) : ""}
            </span>
          </p>
        )}
        {revision.decision === "RETURNED" && (
          <p>
            <strong>Returned</strong>{" "}
            <span className="sc-faint">
              by {revision.decidedBy}, {revision.decidedAt ? day(revision.decidedAt) : ""}: {revision.returnReason}
            </span>
          </p>
        )}
        {revision.items.length > 0 && (
          <ul>
            {revision.items.map((item) => (
              <li key={item.id}>
                <a href={item.url} target="_blank" rel="noreferrer noopener">
                  {item.title || item.url}
                </a>{" "}
                <span className="sc-faint">
                  collected {day(item.collectedAt)}
                  {item.expiresAt ? `, expires ${day(item.expiresAt)}` : ""}
                  {item.required === true ? " · Required" : item.required === false ? " · Optional" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
        {revision.attestation && (
          <p>
            <span className="sc-faint">Owner attestation, checked {day(revision.attestation.checkedOn)}:</span> {revision.attestation.checked}
          </p>
        )}
      </div>
    </li>
  );
}

type Draft = { url: string; title: string; collectedAt: string; expiresAt: string };
const blank = (): Draft => ({ url: "", title: "", collectedAt: todayText(), expiresAt: "" });

/** The owner's form: Evidence references, and an attestation (alone only where the setup allows it). */
function SubmitForm({ view, endpoint, controlCode, done }: { view: RenewalView; endpoint: string; controlCode: string; done: () => Promise<void> }) {
  const [items, setItems] = useState<Draft[]>([blank()]);
  const [checked, setChecked] = useState("");
  const [checkedOn, setCheckedOn] = useState(todayText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attestationAlone = view.setup?.allowAttestationOnly === true;
  const filled = items.filter((item) => item.url.trim() !== "");

  const change = (index: number, patch: Partial<Draft>) => setItems((current) => current.map((item, at) => (at === index ? { ...item, ...patch } : item)));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const body = {
        items: filled.map((item) => ({ url: item.url.trim(), title: item.title.trim() || null, collectedAt: item.collectedAt, expiresAt: item.expiresAt || null })),
        attestation: checked.trim() ? { checked: checked.trim(), checkedOn } : null,
      };
      const response = await fetch(`${endpoint}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        setError(await errorOf(response, "Couldn't submit the renewal"));
        return;
      }
      await done();
    } catch {
      setError("Couldn't submit the renewal");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="sc-dform"
      aria-label={`Submit renewed Evidence for ${controlCode}`}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="sc-faint">
        {attestationAlone ? "Add Evidence references, or an attestation alone." : "Add at least one Evidence reference. An attestation may go with it."} The reviewer sees exactly what you submit.
      </p>
      {error && (
        <p role="alert" className="sc-err">
          {error}
        </p>
      )}
      {items.map((item, index) => (
        <fieldset key={index} className="sc-field">
          <legend>Evidence reference {index + 1}</legend>
          <label className="sc-field">
            <span>Link</span>
            <input type="url" aria-label={`Evidence link ${index + 1}`} value={item.url} onChange={(event) => change(index, { url: event.target.value })} placeholder="https://" />
          </label>
          <label className="sc-field">
            <span>Title (optional)</span>
            <input aria-label={`Evidence title ${index + 1}`} value={item.title} onChange={(event) => change(index, { title: event.target.value })} />
          </label>
          <label className="sc-field">
            <span>Collected</span>
            <input type="date" aria-label={`Evidence collected date ${index + 1}`} value={item.collectedAt} onChange={(event) => change(index, { collectedAt: event.target.value })} />
          </label>
          <label className="sc-field">
            <span>Expires (optional)</span>
            <input type="date" aria-label={`Evidence expiry date ${index + 1}`} value={item.expiresAt} onChange={(event) => change(index, { expiresAt: event.target.value })} />
          </label>
          {items.length > 1 && (
            <button type="button" className="hc-btn" onClick={() => setItems((current) => current.filter((_, at) => at !== index))}>
              Remove reference {index + 1}
            </button>
          )}
        </fieldset>
      ))}
      {items.length < MAX_RENEWAL_ITEMS && (
        <div className="sc-btnrow">
          <button type="button" className="hc-btn" onClick={() => setItems((current) => [...current, blank()])}>
            Add another reference
          </button>
        </div>
      )}
      <label className="sc-field">
        <span>{attestationAlone ? "Owner attestation: what you checked (required without Evidence)" : "Owner attestation: what you checked (optional)"}</span>
        <textarea aria-label={`Attestation for ${controlCode}`} value={checked} onChange={(event) => setChecked(event.target.value)} rows={3} />
      </label>
      {checked.trim() !== "" && (
        <label className="sc-field">
          <span>Checked on</span>
          <input type="date" aria-label={`Attestation date for ${controlCode}`} value={checkedOn} onChange={(event) => setCheckedOn(event.target.value)} />
        </label>
      )}
      <div className="sc-btnrow">
        <button type="submit" className="hc-btn primary" disabled={busy || (filled.length === 0 && (!attestationAlone || checked.trim() === ""))}>
          Submit for review
        </button>
      </div>
    </form>
  );
}

/** The reviewer's form for the revision awaiting review: mark each item required or optional, then accept, or return with a reason. */
function ReviewForm({ revision, endpoint, controlCode, done }: { revision: RenewalRevisionView; endpoint: string; controlCode: string; done: () => Promise<void> }) {
  const [required, setRequired] = useState<Record<string, boolean>>(() => Object.fromEntries(revision.items.map((item) => [item.id, true])));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noneRequired = revision.items.length > 0 && !revision.items.some((item) => required[item.id]);

  async function decide(body: unknown, failure: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${endpoint}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        setError(await errorOf(response, failure));
        return;
      }
      await done();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="sc-dform"
      aria-label={`Review revision ${revision.number} of ${controlCode}`}
      onSubmit={(event) => {
        event.preventDefault();
        void decide({ decision: "ACCEPT", revisionId: revision.id, marks: revision.items.map((item) => ({ itemId: item.id, required: required[item.id] === true })) }, "Couldn't accept the renewal");
      }}
    >
      {error && (
        <p role="alert" className="sc-err">
          {error}
        </p>
      )}
      {revision.items.length > 0 ? (
        <fieldset className="sc-field">
          <legend>Mark each item. Required items set when the Evidence is next due; optional ones are kept but don&apos;t.</legend>
          {revision.items.map((item) => (
            <div key={item.id}>
              <span>{item.title || item.url}</span>
              <label>
                <input type="radio" name={`mark-${item.id}`} checked={required[item.id] === true} onChange={() => setRequired((current) => ({ ...current, [item.id]: true }))} /> Required
              </label>{" "}
              <label>
                <input type="radio" name={`mark-${item.id}`} checked={required[item.id] === false} onChange={() => setRequired((current) => ({ ...current, [item.id]: false }))} /> Optional
              </label>
            </div>
          ))}
        </fieldset>
      ) : (
        <p className="sc-faint">This is an owner attestation alone. Accepting it adds no Evidence record.</p>
      )}
      <div className="sc-btnrow">
        <button type="submit" className="hc-btn primary" disabled={busy || noneRequired}>
          Accept
        </button>
      </div>
      <label className="sc-field">
        <span>Reason for returning</span>
        <input aria-label={`Return reason for ${controlCode}`} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <div className="sc-btnrow">
        <button type="button" className="hc-btn" disabled={busy || reason.trim() === ""} onClick={() => void decide({ decision: "RETURN", revisionId: revision.id, reason: reason.trim() }, "Couldn't return the renewal")}>
          Return to the owner
        </button>
      </div>
    </form>
  );
}

/**
 * The submission and review part of the Renewal card (#578): the open request's state with its original due date, the revisions
 * as submitted (with the reviewer's marks and decision), the owner's form to submit or resubmit, and the reviewer's form to accept
 * or return. Which form shows is the server's call (`canSubmit`, `canReview`); the routes check again. `done` reloads the card.
 */
export function EvidenceRenewalWork({ view, endpoint, controlCode, done }: { view: RenewalView; endpoint: string; controlCode: string; done: () => Promise<void> }) {
  const request = view.request;
  const awaiting = request?.revisions.find((revision) => revision.decision === null);
  return (
    <div aria-label={`Submission and review of ${controlCode}`}>
      {request && (
        <p>
          <strong>{RENEWAL_STATE_LABEL[request.state]}</strong>
          <span className="sc-faint">
            {" "}
            · due {day(request.dueDate)}
            {request.overdue ? " (overdue)" : ""}
            {request.state === "AWAITING_REVIEW" && view.setup ? ` · waiting for ${view.setup.reviewer.name}` : ""}
          </span>
        </p>
      )}
      {view.lastAccepted && (
        <p className="sc-faint">
          Last renewal: {RENEWAL_OUTCOME_LABEL[view.lastAccepted.outcome]}, {day(view.lastAccepted.at)}
        </p>
      )}
      {request && request.revisions.length > 0 && (
        <ul className="sc-evlist" aria-label="Revisions">
          {request.revisions.map((revision) => (
            <Revision key={revision.id} revision={revision} controlCode={controlCode} />
          ))}
        </ul>
      )}
      {view.canSubmit && <SubmitForm key={`${request?.id}:${request?.revisions.length}`} view={view} endpoint={endpoint} controlCode={controlCode} done={done} />}
      {view.canReview && awaiting && <ReviewForm key={awaiting.id} revision={awaiting} endpoint={endpoint} controlCode={controlCode} done={done} />}
    </div>
  );
}
