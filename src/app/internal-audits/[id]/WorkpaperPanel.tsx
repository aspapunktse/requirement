"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { InternalAuditStatus } from "@prisma/client";
import { WORKPAPER_STATUS_LABEL, type EvidenceReference, type WorkpaperView } from "@/lib/workpaper-rules";
import "@/app/audit-plans/audit-planning.css";

/**
 * The Workpaper of an Internal Audit (#639): a minimal section on the audit page, shown to Internal Auditors only (the page doesn't
 * render it for anyone else, and the routes refuse them again). The preparer fills in the working copy and sends it for sign-off; another
 * Internal Auditor signs it off or returns it with a reason; the revisions and decisions are listed below. The full design follows in #640.
 */

type Draft = { scope: string; population: string; sampleSize: string; sampleRationale: string; conclusion: string; notes: string; references: { url: string; note: string }[] };

const emptyDraft = (): Draft => ({ scope: "", population: "", sampleSize: "", sampleRationale: "", conclusion: "", notes: "", references: [{ url: "", note: "" }] });

const toDraft = (workpaper: WorkpaperView | null): Draft =>
  workpaper === null
    ? emptyDraft()
    : {
        scope: workpaper.scope,
        population: workpaper.population,
        sampleSize: workpaper.sampleSize === null ? "" : String(workpaper.sampleSize),
        sampleRationale: workpaper.sampleRationale,
        conclusion: workpaper.conclusion,
        notes: workpaper.notes,
        references: [...workpaper.evidenceReferences.map((reference) => ({ url: reference.url, note: reference.note ?? "" })), { url: "", note: "" }],
      };

const when = (iso: string) => iso.slice(0, 10);

function References({ list }: { list: EvidenceReference[] }) {
  if (list.length === 0) return <p className="hc-empty">No evidence references.</p>;
  return (
    <ul>
      {list.map((reference) => (
        <li key={reference.url + (reference.note ?? "")}>
          <a href={reference.url} target="_blank" rel="noopener noreferrer">
            {reference.url}
          </a>
          {reference.note && <small> · {reference.note}</small>}
        </li>
      ))}
    </ul>
  );
}

export function WorkpaperPanel({
  internalAuditId,
  auditStatus,
  workpaper,
  userId,
  embedded = false,
}: {
  internalAuditId: string;
  auditStatus: InternalAuditStatus;
  workpaper: WorkpaperView | null;
  userId: string;
  /** Inside the Audit Plan page's own card: no card and heading of its own. */
  embedded?: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(workpaper));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const launched = auditStatus === "LAUNCHED";
  const mine = workpaper === null || workpaper.preparedById === userId;
  const editable = launched && mine && (workpaper === null || workpaper.status === "DRAFT" || workpaper.status === "RETURNED");
  const canDecide = workpaper !== null && workpaper.status === "SUBMITTED" && workpaper.preparedById !== userId;
  const latestReturn = workpaper?.status === "RETURNED" ? [...workpaper.revisions].reverse().find((revision) => revision.decision === "RETURNED") : undefined;

  /** One request; sets the error and answers false when it fails. Never refreshes: the caller does, once its whole sequence has succeeded. */
  async function request(url: string, method: string, body?: unknown): Promise<boolean> {
    try {
      const response = await fetch(url, { method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? "That did not work.");
        return false;
      }
      return true;
    } catch {
      setError("That did not work.");
      return false;
    }
  }

  /** Runs `steps` in order inside one busy/error lifecycle and refreshes the page only if every step succeeded. */
  async function sequence(...steps: (() => Promise<boolean>)[]) {
    setBusy(true);
    setError(null);
    try {
      for (const step of steps) if (!(await step())) return;
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const content = () => ({
    scope: draft.scope,
    population: draft.population,
    sampleSize: draft.sampleSize.trim() === "" ? null : Number(draft.sampleSize),
    sampleRationale: draft.sampleRationale,
    conclusion: draft.conclusion,
    notes: draft.notes,
    evidenceReferences: draft.references.filter((reference) => reference.url.trim() !== "").map((reference) => ({ url: reference.url, note: reference.note })),
  });
  const saveStep = () => request(`/api/internal-audits/${internalAuditId}/workpaper`, "PUT", content());
  const save = () => sequence(saveStep);
  const submit = () => (workpaper === null ? Promise.resolve() : sequence(saveStep, () => request(`/api/workpapers/${workpaper.id}/submit`, "POST")));
  const latestRevision = workpaper?.revisions[workpaper.revisions.length - 1]?.number ?? 0;

  const set = (field: keyof Omit<Draft, "references">) => (event: { target: { value: string } }) => setDraft({ ...draft, [field]: event.target.value });
  const setReference = (index: number, patch: Partial<{ url: string; note: string }>) =>
    setDraft({ ...draft, references: draft.references.map((reference, i) => (i === index ? { ...reference, ...patch } : reference)) });

  return (
    <section id="workpaper" className={embedded ? "wp-panel" : "hc-card wp-panel"} aria-label="Workpaper">
      {!embedded && (
        <div className="hc-card-h">
          <h2>Workpaper</h2>
          <small>Private to Internal Auditors</small>
        </div>
      )}
      <div className={embedded ? undefined : "hc-card-b"}>
        {workpaper === null && !launched && <p className="hc-empty">A Workpaper can be prepared while the Internal Audit is launched.</p>}
        {workpaper !== null && (
          <p>
            <b>{WORKPAPER_STATUS_LABEL[workpaper.status]}</b> · prepared by {workpaper.preparedByName}, {when(workpaper.createdAt)}
            {!launched && workpaper.status !== "SIGNED_OFF" && " · the Internal Audit is not launched, so it can't be changed"}
          </p>
        )}
        {latestReturn && (
          <p role="note">
            Returned by {latestReturn.decidedByName}: {latestReturn.decisionReason}
          </p>
        )}

        {editable ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <label>
              Scope
              <textarea value={draft.scope} onChange={set("scope")} rows={2} />
            </label>
            <label>
              Population
              <input type="text" value={draft.population} onChange={set("population")} />
            </label>
            <label>
              Sample size
              <input type="number" min={0} value={draft.sampleSize} onChange={set("sampleSize")} />
            </label>
            <label>
              Sample rationale (how the sample was chosen and why it is enough)
              <textarea value={draft.sampleRationale} onChange={set("sampleRationale")} rows={3} />
            </label>
            <label>
              Conclusion
              <textarea value={draft.conclusion} onChange={set("conclusion")} rows={2} />
            </label>
            <label>
              Notes
              <textarea value={draft.notes} onChange={set("notes")} rows={2} />
            </label>
            <fieldset>
              <legend>Evidence references</legend>
              {draft.references.map((reference, index) => (
                <div key={index}>
                  <input type="url" aria-label={`Evidence link ${index + 1}`} placeholder="https://…" value={reference.url} onChange={(event) => setReference(index, { url: event.target.value })} />
                  <input type="text" aria-label={`Version or note ${index + 1}`} placeholder="Version or note" value={reference.note} onChange={(event) => setReference(index, { note: event.target.value })} />
                </div>
              ))}
              <button type="button" className="hc-btn" onClick={() => setDraft({ ...draft, references: [...draft.references, { url: "", note: "" }] })}>
                Add a reference
              </button>
            </fieldset>
            <div className="wp-actions">
              <button type="submit" className="hc-btn" disabled={busy}>
                {workpaper === null ? "Create the Workpaper" : "Save"}
              </button>
              {workpaper !== null && (
                <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void submit()}>
                  Send for sign-off
                </button>
              )}
            </div>
          </form>
        ) : (
          workpaper !== null && (
            <dl>
              <dt>Scope</dt>
              <dd>{workpaper.scope || "none"}</dd>
              <dt>Population</dt>
              <dd>{workpaper.population || "none"}</dd>
              <dt>Sample size</dt>
              <dd>{workpaper.sampleSize ?? "none"}</dd>
              <dt>Sample rationale</dt>
              <dd>{workpaper.sampleRationale || "none"}</dd>
              <dt>Conclusion</dt>
              <dd>{workpaper.conclusion || "none"}</dd>
              <dt>Notes</dt>
              <dd>{workpaper.notes || "none"}</dd>
              <dt>Evidence references</dt>
              <dd>
                <References list={workpaper.evidenceReferences} />
              </dd>
            </dl>
          )
        )}

        {workpaper !== null && workpaper.status === "SUBMITTED" && !canDecide && <p role="note">Waiting for a second Internal Auditor: you prepared this Workpaper, so you can&apos;t sign it off.</p>}
        {canDecide && workpaper && (
          <div>
            <label>
              Reason, if you return it
              <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} />
            </label>
            <div className="wp-actions">
            <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void sequence(() => request(`/api/workpapers/${workpaper.id}/sign-off`, "POST", { revision: latestRevision }))}>
              Sign off
            </button>
            <button type="button" className="hc-btn" disabled={busy || reason.trim() === ""} onClick={() => void sequence(() => request(`/api/workpapers/${workpaper.id}/return`, "POST", { revision: latestRevision, reason }))}>
              Return with a reason
            </button>
            </div>
          </div>
        )}
        {error && <p role="alert">{error}</p>}

        {workpaper !== null && workpaper.revisions.length > 0 && (
          <div>
            <h3>History</h3>
            <ol>
              {workpaper.revisions.map((revision) => (
                <li key={revision.number}>
                  Revision {revision.number} sent by {revision.submittedByName}, {when(revision.submittedAt)}
                  {revision.decision === null
                    ? ": waiting for sign-off"
                    : revision.decision === "SIGNED_OFF"
                      ? `: signed off by ${revision.decidedByName}, ${when(revision.decidedAt!)}`
                      : `: returned by ${revision.decidedByName}, ${when(revision.decidedAt!)}. ${revision.decisionReason}`}
                  <details>
                    <summary>What was submitted</summary>
                    <p>Scope: {revision.scope}</p>
                    <p>
                      Population: {revision.population || "none"} · sample size: {revision.sampleSize ?? "none"}
                    </p>
                    <p>Sample rationale: {revision.sampleRationale}</p>
                    <p>Conclusion: {revision.conclusion || "none"}</p>
                    <p>Notes: {revision.notes || "none"}</p>
                    <References list={revision.evidenceReferences} />
                  </details>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
