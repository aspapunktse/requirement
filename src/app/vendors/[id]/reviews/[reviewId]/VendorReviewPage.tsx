"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { CHOICES, CHOICE_LABEL, DECISIONS, DECISION_LABEL, type Choice, type Decision } from "@/lib/vendor-review-rules";
import type { ReviewPageView } from "@/lib/vendor-review-submission";

type Draft = { text: string; choice: Choice | ""; comment: string };

type ScopeChange = { action: "add" | "remove"; systemId: string };

type FollowUpDraft = { title: string; ownerId: string; dueDate: string; riskId: string };
const BLANK_FOLLOW_UP: FollowUpDraft = { title: "", ownerId: "", dueDate: "", riskId: "" };

const STATE_LABEL = { OPEN: "Open", OVERDUE: "Overdue", COMPLETED: "Completed", ENDED: "Ended" } as const;

async function errorOf(response: Response, fallback: string) {
  const body = await response.json().catch(() => ({}));
  return typeof body.error === "string" ? body.error : fallback;
}

function initialDrafts(view: ReviewPageView): Record<string, Draft> {
  const byQuestion = new Map(view.answers.map((answer) => [answer.questionId, answer]));
  return Object.fromEntries(
    view.questions.map((question) => {
      const answer = byQuestion.get(question.id);
      return [question.id, { text: answer?.text ?? "", choice: answer?.choice ?? "", comment: answer?.comment ?? "" } satisfies Draft];
    }),
  );
}

const hiddenGapText = (count: number, more: boolean) =>
  `${count} ${more ? "more " : ""}${count === 1 ? "gap" : "gaps"} on ${count === 1 ? "a System" : "Systems"} you can't see. The reviewer can see ${count === 1 ? "it" : "them"}.`;

const EvidenceLine = ({ item }: { item: { title: string; url: string | null; reference: string | null; systems: { id: string; name: string }[] } }) => (
  <>
    <strong>{item.title}</strong>
    {item.url && (
      <>
        {" "}
        <a href={item.url} target="_blank" rel="noopener noreferrer">
          {item.url}
        </a>
      </>
    )}
    {item.reference ? ` ${item.reference}` : ""}
    {" · "}
    {item.systems.length === 0 ? "Whole relationship" : item.systems.map((system) => system.name).join(", ")}
  </>
);

/**
 * A Vendor review (#569). The owner answers the questions (a draft until submitted), adds evidence references and submits; the
 * reviewer changes the scope, each change with a reason, and returns a submitted review with a comment. Everyone who can see the
 * review reads the answers, the gaps, the revisions and the history. The server decides who may do what; the buttons only follow.
 */
export function VendorReviewPage({ view }: { view: ReviewPageView }) {
  const router = useRouter();
  const { review, can } = view;
  const [drafts, setDrafts] = useState(() => initialDrafts(view));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [reference, setReference] = useState("");
  const [specific, setSpecific] = useState(false);
  const [coverIds, setCoverIds] = useState<string[]>([]);

  const [scopeChange, setScopeChange] = useState<ScopeChange | null>(null);
  const [reason, setReason] = useState("");
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState("");

  const [decision, setDecision] = useState<Decision | "">("");
  const [rationale, setRationale] = useState("");
  const [followUps, setFollowUps] = useState<FollowUpDraft[]>([{ ...BLANK_FOLLOW_UP }]);
  const [escalateToId, setEscalateToId] = useState("");

  const base = `/api/vendors/${review.vendorId}/reviews/${review.id}`;
  const hasGap = view.gaps.length > 0 || view.hiddenGapCount > 0;
  const followUpsComplete = followUps.length > 0 && followUps.every((item) => item.title.trim() !== "" && item.ownerId !== "" && item.dueDate !== "");
  const decisionReady =
    decision !== "" && rationale.trim() !== "" && (decision === "APPROVED" ? !hasGap : decision === "APPROVED_WITH_FOLLOW_UP" ? followUpsComplete : escalateToId !== "");

  async function decide(event: React.FormEvent) {
    event.preventDefault();
    if (decision === "") return;
    const body = {
      decision,
      rationale: rationale.trim(),
      ...(decision === "APPROVED_WITH_FOLLOW_UP" && {
        followUps: followUps.map((item) => ({ title: item.title.trim(), ownerId: item.ownerId, dueDate: item.dueDate, riskId: item.riskId || null })),
      }),
      ...(decision === "ESCALATED" && { escalateToId }),
    };
    if (await send(`${base}/decision`, "POST", body, "Failed to record the decision")) router.refresh();
  }

  async function acknowledge() {
    if (await send(`${base}/acknowledge`, "POST", undefined, "Failed to acknowledge the escalation")) router.refresh();
  }

  async function markDone(followUpId: string) {
    if (await send(`/api/vendors/${review.vendorId}/follow-ups/${followUpId}/done`, "POST", undefined, "Failed to mark the follow-up done")) router.refresh();
  }

  const setFollowUp = (index: number, patch: Partial<FollowUpDraft>) => setFollowUps((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const followUpLine = (item: ReviewPageView["followUps"][number]) => (
    <li key={item.id}>
      <strong>{item.title}</strong>: {item.owner.name}, due {formatDay(item.dueDate)}
      {item.done ? `, done ${formatDay(item.done.at)} by ${item.done.by}` : item.overdue ? " (overdue)" : ""}
      {item.risk && (
        <>
          {", Risk "}
          <Link href={item.risk.href}>{item.risk.title}</Link>
        </>
      )}
      {item.canMarkDone && (
        <>
          {" "}
          <button type="button" className="hc-btn" disabled={busy} onClick={() => void markDone(item.id)} aria-label={`Mark ${item.title} done`}>
            Mark done
          </button>
        </>
      )}
    </li>
  );

  async function send(url: string, method: string, body: unknown, fallback: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      if (!response.ok) {
        setError(await errorOf(response, fallback));
        return false;
      }
      return true;
    } catch {
      setError(fallback);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const answerBody = () => ({
    answers: view.questions.map((question) => {
      const draft = drafts[question.id];
      return question.answerType === "FREE_TEXT"
        ? { questionId: question.id, text: draft.text.trim() || null }
        : { questionId: question.id, choice: draft.choice || null, comment: draft.comment.trim() || null };
    }),
  });

  async function saveAnswers(): Promise<boolean> {
    const ok = await send(`${base}/answers`, "PUT", answerBody(), "Failed to save the answers");
    if (ok) {
      setDirty(false);
      setNotice("Answers saved.");
      router.refresh();
    }
    return ok;
  }

  async function submit() {
    if (dirty && !(await saveAnswers())) return;
    if (await send(`${base}/submit`, "POST", undefined, "Failed to submit the review")) {
      setNotice(null);
      router.refresh();
    }
  }

  async function addEvidence(event: React.FormEvent) {
    event.preventDefault();
    const ok = await send(
      `${base}/evidence`,
      "POST",
      { title: title.trim(), url: url.trim() || null, reference: reference.trim() || null, systemIds: specific ? coverIds : [] },
      "Failed to add the reference",
    );
    if (ok) {
      setTitle("");
      setUrl("");
      setReference("");
      setSpecific(false);
      setCoverIds([]);
      router.refresh();
    }
  }

  async function removeEvidence(id: string) {
    if (await send(`${base}/evidence/${id}`, "DELETE", undefined, "Failed to remove the reference")) router.refresh();
  }

  async function changeScope(event: React.FormEvent) {
    event.preventDefault();
    if (!scopeChange) return;
    if (await send(`${base}/scope`, "POST", { ...scopeChange, reason: reason.trim() }, "Failed to change the scope")) {
      setScopeChange(null);
      setReason("");
      router.refresh();
    }
  }

  async function returnReview(event: React.FormEvent) {
    event.preventDefault();
    if (await send(`${base}/return`, "POST", { comment: comment.trim() }, "Failed to return the review")) {
      setReturning(false);
      setComment("");
      router.refresh();
    }
  }

  const setDraft = (id: string, patch: Partial<Draft>) => {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
    setDirty(true);
  };

  return (
    <>
      <section className="hc-card" aria-labelledby="vr-h">
        <div className="hc-card-h">
          <h1 id="vr-h">{review.vendorName}: review due {formatDay(review.dueDate)}</h1>
          <span className="vd-tag">{STATE_LABEL[review.state]}</span>
        </div>
        <div className="vd-body">
          {error && (
            <p role="alert" className="vd-err">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          <dl className="sc-about">
            <div>
              <dt>Relationship owner</dt>
              <dd>{review.owner.name}</dd>
            </div>
            <div>
              <dt>Reviewer</dt>
              <dd>{review.reviewer.name}</dd>
            </div>
            <div>
              <dt>Questionnaire</dt>
              <dd>{review.templateVersion === null ? "No questions: none was published when the review opened" : `Version ${review.templateVersion}`}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{review.state === "COMPLETED" ? "Decided" : review.submittedAt ? `Submitted ${formatDay(review.submittedAt)}, waiting for the reviewer` : review.returnedAt ? "Returned for updates" : view.revisions.length > 0 ? "Open for edits" : "Draft"}</dd>
            </div>
          </dl>
          {review.returnedAt && review.returnComment && (
            <p role="status">
              <strong>Returned for updates {formatDay(review.returnedAt)}:</strong> {review.returnComment}
            </p>
          )}
          {can.return && !returning && (
            <div className="vd-btns">
              <button type="button" className="hc-btn" onClick={() => setReturning(true)}>
                Return for updates
              </button>
            </div>
          )}
          {returning && (
            <form className="vd-form" onSubmit={returnReview}>
              <label htmlFor="vr-return">
                Comment for the owner
                <textarea id="vr-return" rows={3} value={comment} onChange={(event) => setComment(event.target.value)} disabled={busy} />
              </label>
              <div className="vd-btns">
                <button type="submit" className="hc-btn primary" disabled={busy || comment.trim() === ""}>
                  Return for updates
                </button>
                <button type="button" className="hc-btn" disabled={busy} onClick={() => setReturning(false)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      <ReviewDecisions
        view={view}
        busy={busy}
        decision={decision}
        rationale={rationale}
        followUps={followUps}
        escalateToId={escalateToId}
        hasGap={hasGap}
        decisionReady={decisionReady}
        setDecision={setDecision}
        setRationale={setRationale}
        setFollowUp={setFollowUp}
        removeFollowUp={(index) => setFollowUps((current) => current.filter((_, i) => i !== index))}
        addFollowUp={() => setFollowUps((current) => [...current, { ...BLANK_FOLLOW_UP }])}
        setEscalateToId={setEscalateToId}
        decide={decide}
        acknowledge={acknowledge}
        followUpLine={followUpLine}
      />

      <ReviewQuestionnaireAndEvidence
        view={view}
        busy={busy}
        drafts={drafts}
        dirty={dirty}
        evidenceDraft={{ title, url, reference, specific, coverIds }}
        setDraft={setDraft}
        saveAnswers={saveAnswers}
        submit={submit}
        addEvidence={addEvidence}
        removeEvidence={removeEvidence}
        setTitle={setTitle}
        setUrl={setUrl}
        setReference={setReference}
        setSpecific={setSpecific}
        setCoverIds={setCoverIds}
      />

      <ReviewScopeAndCoverage
        view={view}
        busy={busy}
        scopeChange={scopeChange}
        reason={reason}
        setScopeChange={setScopeChange}
        setReason={setReason}
        changeScope={changeScope}
      />

      <ReviewRevisionsAndHistory view={view} />
    </>
  );
}

function ReviewDecisions({
  view,
  busy,
  decision,
  rationale,
  followUps,
  escalateToId,
  hasGap,
  decisionReady,
  setDecision,
  setRationale,
  setFollowUp,
  removeFollowUp,
  addFollowUp,
  setEscalateToId,
  decide,
  acknowledge,
  followUpLine,
}: {
  view: ReviewPageView;
  busy: boolean;
  decision: Decision | "";
  rationale: string;
  followUps: FollowUpDraft[];
  escalateToId: string;
  hasGap: boolean;
  decisionReady: boolean;
  setDecision: (value: Decision) => void;
  setRationale: (value: string) => void;
  setFollowUp: (index: number, patch: Partial<FollowUpDraft>) => void;
  removeFollowUp: (index: number) => void;
  addFollowUp: () => void;
  setEscalateToId: (value: string) => void;
  decide: (event: React.FormEvent) => Promise<void>;
  acknowledge: () => Promise<void>;
  followUpLine: (item: ReviewPageView["followUps"][number]) => React.ReactNode;
}) {
  const { can, decideOptions: options } = view;
  return (
    <>
      {view.decision && (
        <section className="hc-card" aria-labelledby="vr-d-h">
          <div className="hc-card-h">
            <h2 id="vr-d-h">Decision</h2>
            <span className="vd-tag">{DECISION_LABEL[view.decision.kind]}</span>
          </div>
          <div className="vd-body">
            <p>
              <strong>{DECISION_LABEL[view.decision.kind]}</strong> by {view.decision.decidedBy}, {formatDay(view.decision.decidedAt)}.
            </p>
            <p>{view.decision.rationale}</p>
            {view.decision.escalatedTo && (
              <p>
                Escalated to {view.decision.escalatedTo.name}.{" "}
                {view.decision.acknowledged ? `Acknowledged by ${view.decision.acknowledged.by}, ${formatDay(view.decision.acknowledged.at)}.` : "Not acknowledged yet."}
              </p>
            )}
            {can.acknowledge && (
              <div className="vd-btns">
                <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void acknowledge()}>
                  Acknowledge the escalation
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {can.scopeChangedSinceSubmission && (
        <section className="hc-card" aria-labelledby="vr-dec-h">
          <div className="hc-card-h">
            <h2 id="vr-dec-h">Decide</h2>
          </div>
          <p className="muted" role="status">The scope changed after submission: return the review so the owner can resubmit.</p>
        </section>
      )}

      {can.decide && options && (
        <section className="hc-card" aria-labelledby="vr-dec-h">
          <div className="hc-card-h">
            <h2 id="vr-dec-h">Decide</h2>
          </div>
          <div className="vd-body">
            <form className="vd-form" onSubmit={decide} aria-label="Decide the review">
              <div className="vd-btns" role="radiogroup" aria-label="Decision">
                {DECISIONS.map((kind) => (
                  <span key={kind}>
                    <input id={`vr-dec-${kind}`} type="radio" name="vr-decision" checked={decision === kind} onChange={() => setDecision(kind)} disabled={busy || (kind === "APPROVED" && hasGap)} />{" "}
                    <label htmlFor={`vr-dec-${kind}`}>{DECISION_LABEL[kind]}</label>
                  </span>
                ))}
              </div>
              {hasGap && <p className="muted">The review has a coverage gap, so it can&apos;t be approved as it is: choose Approved with follow-up or Escalate.</p>}
              <label htmlFor="vr-dec-rationale">
                Rationale
                <textarea id="vr-dec-rationale" rows={3} value={rationale} onChange={(event) => setRationale(event.target.value)} disabled={busy} />
              </label>
              {decision === "APPROVED_WITH_FOLLOW_UP" && (
                <>
                  {followUps.map((item, index) => (
                    <fieldset key={index} className="vd-form">
                      <legend>Follow-up {index + 1}</legend>
                      <label htmlFor={`vr-fu-title-${index}`}>
                        Action
                        <input id={`vr-fu-title-${index}`} value={item.title} onChange={(event) => setFollowUp(index, { title: event.target.value })} disabled={busy} />
                      </label>
                      <label htmlFor={`vr-fu-owner-${index}`}>
                        Owner
                        <select id={`vr-fu-owner-${index}`} value={item.ownerId} onChange={(event) => setFollowUp(index, { ownerId: event.target.value })} disabled={busy}>
                          <option value="">Pick an active User</option>
                          {options.people.map((person) => (
                            <option key={person.id} value={person.id}>
                              {person.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label htmlFor={`vr-fu-due-${index}`}>
                        Due date
                        <input id={`vr-fu-due-${index}`} type="date" value={item.dueDate} onChange={(event) => setFollowUp(index, { dueDate: event.target.value })} disabled={busy} />
                      </label>
                      <label htmlFor={`vr-fu-risk-${index}`}>
                        Linked Risk (optional)
                        <select id={`vr-fu-risk-${index}`} value={item.riskId} onChange={(event) => setFollowUp(index, { riskId: event.target.value })} disabled={busy}>
                          <option value="">No Risk</option>
                          {options.risks.map((risk) => (
                            <option key={risk.id} value={risk.id}>
                              {risk.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      {followUps.length > 1 && (
                        <div className="vd-btns">
                          <button type="button" className="hc-btn" disabled={busy} onClick={() => removeFollowUp(index)}>
                            Remove follow-up {index + 1}
                          </button>
                        </div>
                      )}
                    </fieldset>
                  ))}
                  <div className="vd-btns">
                    <button type="button" className="hc-btn" disabled={busy} onClick={addFollowUp}>
                      Add another follow-up
                    </button>
                  </div>
                </>
              )}
              {decision === "ESCALATED" && (
                <label htmlFor="vr-dec-to">
                  Escalate to
                  <select id="vr-dec-to" value={escalateToId} onChange={(event) => setEscalateToId(event.target.value)} disabled={busy}>
                    <option value="">Pick an Admin or Compliance Manager</option>
                    {options.recipients.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="vd-btns">
                <button type="submit" className="hc-btn primary" disabled={busy || !decisionReady}>
                  Record the decision
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {(view.followUps.length > 0 || view.carriedFollowUps.length > 0) && (
        <section className="hc-card" aria-labelledby="vr-fu-h">
          <div className="hc-card-h">
            <h2 id="vr-fu-h">Follow-ups</h2>
          </div>
          <div className="vd-body">
            {view.followUps.length > 0 && (
              <ul className="vd-list" aria-label="Follow-ups from this review">
                {view.followUps.map(followUpLine)}
              </ul>
            )}
            {view.carriedFollowUps.length > 0 && (
              <>
                <h3>Still open from earlier reviews</h3>
                <ul className="vd-list" aria-label="Open follow-ups from earlier reviews">
                  {view.carriedFollowUps.map(followUpLine)}
                </ul>
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function ReviewQuestionnaireAndEvidence({
  view,
  busy,
  drafts,
  dirty,
  evidenceDraft,
  setDraft,
  saveAnswers,
  submit,
  addEvidence,
  removeEvidence,
  setTitle,
  setUrl,
  setReference,
  setSpecific,
  setCoverIds,
}: {
  view: ReviewPageView;
  busy: boolean;
  drafts: Record<string, Draft>;
  dirty: boolean;
  evidenceDraft: { title: string; url: string; reference: string; specific: boolean; coverIds: string[] };
  setDraft: (id: string, patch: Partial<Draft>) => void;
  saveAnswers: () => Promise<boolean>;
  submit: () => Promise<void>;
  addEvidence: (event: React.FormEvent) => Promise<void>;
  removeEvidence: (id: string) => Promise<void>;
  setTitle: (value: string) => void;
  setUrl: (value: string) => void;
  setReference: (value: string) => void;
  setSpecific: (value: boolean) => void;
  setCoverIds: React.Dispatch<React.SetStateAction<string[]>>;
}) {
  const { can } = view;
  const { title, url, reference, specific, coverIds } = evidenceDraft;
  const answerOf = (questionId: string) => view.answers.find((answer) => answer.questionId === questionId);
  return (
    <>
      <section className="hc-card" aria-labelledby="vr-q-h">
        <div className="hc-card-h">
          <h2 id="vr-q-h">Questions</h2>
        </div>
        <div className="vd-body">
          {view.questions.length === 0 && <p className="muted">This review has no questions.</p>}
          {view.questions.map((question, index) => {
            const draft = drafts[question.id];
            const saved = answerOf(question.id);
            return (
              <fieldset key={question.id} className="vd-form">
                <legend>
                  {index + 1}. {question.text}
                </legend>
                {question.helpText && <p className="muted">{question.helpText}</p>}
                {can.answer ? (
                  question.answerType === "FREE_TEXT" ? (
                    <textarea aria-label={`Answer to question ${index + 1}`} rows={3} value={draft.text} onChange={(event) => setDraft(question.id, { text: event.target.value })} disabled={busy} />
                  ) : (
                    <>
                      <div className="vd-btns" role="radiogroup" aria-label={`Answer to question ${index + 1}`}>
                        {CHOICES.map((choice) => (
                          <span key={choice}>
                            <input id={`q-${question.id}-${choice}`} type="radio" name={`q-${question.id}`} checked={draft.choice === choice} onChange={() => setDraft(question.id, { choice })} disabled={busy} />{" "}
                            <label htmlFor={`q-${question.id}-${choice}`}>{CHOICE_LABEL[choice]}</label>
                          </span>
                        ))}
                      </div>
                      <textarea aria-label={`Comment on question ${index + 1}`} rows={2} value={draft.comment} onChange={(event) => setDraft(question.id, { comment: event.target.value })} disabled={busy} />
                    </>
                  )
                ) : (
                  <p>
                    {question.answerType === "FREE_TEXT"
                      ? (saved?.text ?? <span className="muted">No answer</span>)
                      : saved?.choice
                        ? `${CHOICE_LABEL[saved.choice]}${saved.comment ? `: ${saved.comment}` : ""}`
                        : <span className="muted">No answer</span>}
                  </p>
                )}
              </fieldset>
            );
          })}
          {can.answer && (
            <div className="vd-btns">
              <button type="button" className="hc-btn" disabled={busy || !dirty} onClick={() => void saveAnswers()}>
                Save answers
              </button>
              {can.submit && (
                <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void submit()}>
                  Submit for review
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vr-e-h">
        <div className="hc-card-h">
          <h2 id="vr-e-h">Evidence references</h2>
        </div>
        <div className="vd-body">
          {view.evidence.length === 0 && <p className="muted">No evidence references yet.</p>}
          <ul className="vd-list" aria-label="Evidence references">
            {view.evidence.map((item) => (
              <li key={item.id}>
                <EvidenceLine item={item} />
                {can.answer && (
                  <>
                    {" "}
                    <button type="button" className="hc-btn" disabled={busy} onClick={() => void removeEvidence(item.id)} aria-label={`Remove ${item.title}`}>
                      Remove
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {can.answer && (
            <form className="vd-form" onSubmit={addEvidence} aria-label="Add an evidence reference">
              <label htmlFor="vr-ev-title">
                Title
                <input id="vr-ev-title" value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy} />
              </label>
              <label htmlFor="vr-ev-url">
                URL
                <input id="vr-ev-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} disabled={busy} />
              </label>
              <label htmlFor="vr-ev-ref">
                Reference (for example a document name and where it is kept)
                <input id="vr-ev-ref" value={reference} onChange={(event) => setReference(event.target.value)} disabled={busy} />
              </label>
              <span>
                <input id="vr-ev-specific" type="checkbox" checked={specific} onChange={(event) => setSpecific(event.target.checked)} disabled={busy} /> <label htmlFor="vr-ev-specific">Covers particular Systems only</label>
              </span>
              {specific && (
                <div role="group" aria-label="Systems covered">
                  {view.scope.map((system) => (
                    <div key={system.id}>
                      <span>
                        <input
                          id={`vr-ev-sys-${system.id}`}
                          type="checkbox"
                          checked={coverIds.includes(system.id)}
                          onChange={(event) => setCoverIds((current) => (event.target.checked ? [...current, system.id] : current.filter((id) => id !== system.id)))}
                          disabled={busy}
                        />{" "}
                        <label htmlFor={`vr-ev-sys-${system.id}`}>{system.name}</label>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="vd-btns">
                <button type="submit" className="hc-btn primary" disabled={busy || title.trim() === "" || (url.trim() === "" && reference.trim() === "") || (specific && coverIds.length === 0)}>
                  Add reference
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </>
  );
}

function ReviewScopeAndCoverage({
  view,
  busy,
  scopeChange,
  reason,
  setScopeChange,
  setReason,
  changeScope,
}: {
  view: ReviewPageView;
  busy: boolean;
  scopeChange: ScopeChange | null;
  reason: string;
  setScopeChange: (value: ScopeChange | null) => void;
  setReason: (value: string) => void;
  changeScope: (event: React.FormEvent) => Promise<void>;
}) {
  const { can } = view;
  const scopeName = (id: string) => view.scope.find((system) => system.id === id)?.name ?? view.addable.find((system) => system.id === id)?.name ?? "this System";
  return (
    <>
      <section className="hc-card" aria-labelledby="vr-s-h">
        <div className="hc-card-h">
          <h2 id="vr-s-h">Scope</h2>
        </div>
        <div className="vd-body">
          {view.scope.length === 0 && <p className="muted">No System is in the scope.</p>}
          <ul className="vd-list" aria-label="Systems in scope">
            {view.scope.map((system) => (
              <li key={system.id}>
                {system.name}
                {system.closed && <span className="vd-tag"> Closed</span>}
                {can.changeScope && (
                  <>
                    {" "}
                    <button type="button" className="hc-btn" disabled={busy} onClick={() => setScopeChange({ action: "remove", systemId: system.id })} aria-label={`Remove ${system.name} from the scope`}>
                      Remove
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          {can.changeScope && !scopeChange && view.addable.length > 0 && (
            <label htmlFor="vr-scope-add">
              Add a linked System
              <select id="vr-scope-add" value="" onChange={(event) => event.target.value && setScopeChange({ action: "add", systemId: event.target.value })} disabled={busy}>
                <option value="">Pick a System</option>
                {view.addable.map((system) => (
                  <option key={system.id} value={system.id}>
                    {system.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {scopeChange && (
            <form className="vd-form" onSubmit={changeScope}>
              <p>
                {scopeChange.action === "add" ? "Add" : "Remove"} {scopeName(scopeChange.systemId)} {scopeChange.action === "add" ? "to" : "from"} the scope
              </p>
              <label htmlFor="vr-scope-reason">
                Reason
                <textarea id="vr-scope-reason" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} />
              </label>
              <div className="vd-btns">
                <button type="submit" className="hc-btn primary" disabled={busy || reason.trim() === ""}>
                  {scopeChange.action === "add" ? "Add to scope" : "Remove from scope"}
                </button>
                <button type="button" className="hc-btn" disabled={busy} onClick={() => setScopeChange(null)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vr-g-h">
        <div className="hc-card-h">
          <h2 id="vr-g-h">Coverage gaps</h2>
          <span className="vd-tag">{view.gaps.length}</span>
        </div>
        <div className="vd-body">
          {view.gaps.length === 0 && view.hiddenGapCount === 0 && <p className="muted">Every System in scope is covered by evidence.</p>}
          {view.hiddenGapCount > 0 && <p className="muted">{hiddenGapText(view.hiddenGapCount, view.gaps.length > 0)}</p>}
          {view.gaps.length > 0 && (
            <ul className="vd-list" aria-label="Coverage gaps">
              {view.gaps.map((system) => (
                <li key={system.id}>{system.name}: no evidence covers this System</li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}

function ReviewRevisionsAndHistory({ view }: { view: ReviewPageView }) {
  return (
    <>
      <section className="hc-card" aria-labelledby="vr-r-h">
        <div className="hc-card-h">
          <h2 id="vr-r-h">Revisions</h2>
        </div>
        <div className="vd-body">
          {view.revisions.length === 0 && <p className="muted">Not submitted yet.</p>}
          {view.revisions.map((revision) => (
            <details key={revision.id}>
              <summary>
                Revision {revision.number}, submitted {formatDay(revision.submittedAt)} by {revision.submittedBy}
              </summary>
              <ul className="vd-list" aria-label={`Revision ${revision.number}`}>
                {revision.snapshot.questions.map((question) => {
                  const answer = revision.snapshot.answers.find((item) => item.questionId === question.id);
                  return (
                    <li key={question.id}>
                      <strong>{question.text}</strong> {answer?.choice ? CHOICE_LABEL[answer.choice] : ""} {answer?.text ?? ""} {answer?.comment ? `(${answer.comment})` : ""}
                    </li>
                  );
                })}
                {revision.snapshot.evidence.map((item) => (
                  <li key={item.id}>
                    Evidence: <EvidenceLine item={item} />
                  </li>
                ))}
                <li>Scope: {revision.snapshot.scope.map((system) => system.name).join(", ") || "none visible to you"}</li>
                <li>
                  Gaps: {revision.snapshot.gaps.map((system) => system.name).join(", ") || (revision.hiddenGapCount > 0 ? "none you can see" : "none")}
                  {revision.hiddenGapCount > 0 && `. ${hiddenGapText(revision.hiddenGapCount, revision.snapshot.gaps.length > 0)}`}
                </li>
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vr-hist-h">
        <div className="hc-card-h">
          <h2 id="vr-hist-h">History</h2>
        </div>
        <div className="vd-body">
          <ul className="vd-list" aria-label="Review history">
            {view.history.map((item) => (
              <li key={item.id}>
                {item.who}, {formatDay(item.at)}: {item.detail}
                {item.reason ? `. ${item.reason}` : ""}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
