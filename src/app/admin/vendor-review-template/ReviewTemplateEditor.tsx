"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import { ANSWER_TYPES, ANSWER_TYPE_LABEL, type AnswerType } from "@/lib/vendor-review-rules";
import type { TemplateView } from "@/lib/vendor-review-submission";

type Row = { key: number; text: string; helpText: string; answerType: AnswerType };

let nextKey = 1;
const toRows = (questions: { text: string; helpText: string | null; answerType: AnswerType }[]): Row[] =>
  questions.map((question) => ({ key: nextKey++, text: question.text, helpText: question.helpText ?? "", answerType: question.answerType }));

/**
 * The Vendor review questionnaire (#569). The editor works on the draft, which starts as a copy of the latest published version:
 * add, reword, reorder and retire (remove) questions, save the draft, publish it as the next version. Reviews that are already open
 * keep the version they opened with. Read-only for an Admin.
 */
export function ReviewTemplateEditor({ view }: { view: TemplateView }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => toRows((view.draft ?? view.published)?.questions ?? []));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (next: Row[]) => {
    setRows(next);
    setDirty(true);
    setNotice(null);
  };
  const patch = (key: number, part: Partial<Row>) => change(rows.map((row) => (row.key === key ? { ...row, ...part } : row)));
  const move = (index: number, by: number) => {
    const next = [...rows];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    change(next);
  };

  async function call(url: string, method: string, body: unknown, fallback: string, done: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(typeof data.error === "string" ? data.error : fallback);
        return false;
      }
      setNotice(done);
      return true;
    } catch {
      setError(fallback);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    call(
      "/api/vendor-review-template/draft",
      "PUT",
      { questions: rows.map((row) => ({ text: row.text.trim(), helpText: row.helpText.trim() || null, answerType: row.answerType })), ...(view.draft ? { version: view.draft.version } : {}) },
      "Failed to save the draft",
      "Draft saved.",
    ).then((ok) => {
      if (ok) {
        setDirty(false);
        router.refresh();
      }
      return ok;
    });

  async function publish() {
    if (dirty && !(await save())) return;
    if (await call("/api/vendor-review-template/publish", "POST", undefined, "Failed to publish", "Published.")) {
      setDirty(false);
      router.refresh();
    }
  }

  async function discard() {
    if (await call("/api/vendor-review-template/draft", "DELETE", undefined, "Failed to discard the draft", "Draft discarded.")) router.refresh();
  }

  const empty = rows.some((row) => row.text.trim() === "");
  return (
    <>
      <section className="hc-hero" aria-labelledby="vrt-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Vendors</span>
          </div>
          <h1 id="vrt-title">Vendor review questions</h1>
          <p className="hc-lede">
            The questionnaire the relationship owner answers in each Vendor review. Publishing creates a new version. A review keeps the version it opened with, so a change here never alters an open review.
          </p>
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vrt-edit-h">
        <div className="hc-card-h">
          <h2 id="vrt-edit-h">{view.canEdit ? (view.draft ? `Draft, version ${view.draft.version}` : "Questions") : "Current questions"}</h2>
          {view.published && <span className="vd-tag">Published: version {view.published.version}</span>}
        </div>
        <div className="vd-body">
          {error && (
            <p role="alert" className="vd-err">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {!view.published && !view.canEdit && <p className="muted">No version is published yet, so reviews open with no questions.</p>}
          {!view.published && view.canEdit && <p className="muted">No version is published yet: reviews open with no questions until you publish one.</p>}
          {!view.canEdit && (
            <ol aria-label="Published questions">
              {(view.published?.questions ?? []).map((question, index) => (
                <li key={index}>
                  {question.text} <span className="vd-tag">{ANSWER_TYPE_LABEL[question.answerType]}</span>
                  {question.helpText && <p className="muted">{question.helpText}</p>}
                </li>
              ))}
            </ol>
          )}
          {view.canEdit && (
            <>
              {rows.map((row, index) => (
                <fieldset key={row.key} className="vd-form">
                  <legend>Question {index + 1}</legend>
                  <label htmlFor={`vrt-q-${row.key}`}>
                    Question
                    <textarea id={`vrt-q-${row.key}`} rows={2} value={row.text} onChange={(event) => patch(row.key, { text: event.target.value })} disabled={busy} />
                  </label>
                  <label htmlFor={`vrt-h-${row.key}`}>
                    Help text (optional)
                    <input id={`vrt-h-${row.key}`} value={row.helpText} onChange={(event) => patch(row.key, { helpText: event.target.value })} disabled={busy} />
                  </label>
                  <label htmlFor={`vrt-t-${row.key}`}>
                    Answer type
                    <select id={`vrt-t-${row.key}`} value={row.answerType} onChange={(event) => patch(row.key, { answerType: event.target.value as AnswerType })} disabled={busy}>
                      {ANSWER_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {ANSWER_TYPE_LABEL[type]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="vd-btns">
                    <button type="button" className="hc-btn" disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`Move question ${index + 1} up`}>
                      Move up
                    </button>
                    <button type="button" className="hc-btn" disabled={busy || index === rows.length - 1} onClick={() => move(index, 1)} aria-label={`Move question ${index + 1} down`}>
                      Move down
                    </button>
                    <button type="button" className="hc-btn" disabled={busy} onClick={() => change(rows.filter((item) => item.key !== row.key))} aria-label={`Retire question ${index + 1}`}>
                      Retire
                    </button>
                  </div>
                </fieldset>
              ))}
              <div className="vd-btns">
                <button type="button" className="hc-btn" disabled={busy} onClick={() => change([...rows, ...toRows([{ text: "", helpText: null, answerType: "FREE_TEXT" }])])}>
                  Add a question
                </button>
                <button type="button" className="hc-btn" disabled={busy || !dirty || empty} onClick={() => void save()}>
                  Save draft
                </button>
                <button type="button" className="hc-btn primary" disabled={busy || empty || rows.length === 0 || (!dirty && !view.draft)} onClick={() => void publish()}>
                  Publish as the next version
                </button>
                {view.draft && (
                  <button type="button" className="hc-btn" disabled={busy} onClick={() => void discard()}>
                    Discard the draft
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="vrt-v-h">
        <div className="hc-card-h">
          <h2 id="vrt-v-h">Published versions</h2>
        </div>
        <div className="vd-body">
          {view.versions.length === 0 && <p className="muted">None yet.</p>}
          <ul className="vd-list" aria-label="Published versions">
            {view.versions.map((version) => (
              <li key={version.version}>
                Version {version.version}: {version.questionCount} {version.questionCount === 1 ? "question" : "questions"}, published {formatDay(version.publishedAt)} by {version.publishedBy}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
