"use client";

import { useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { RecoveryView } from "@/lib/business-service-recovery";
import { NO_PLAN_TEXT } from "@/lib/business-service-recovery-rules";
import { useSend } from "./use-send";

/**
 * The recovery plan of a Business Service (#651, laid out to design proposal A in #652): every version newest first (the current one
 * marked, a draft waiting for an approver, older approved ones superseded) with the exercises that tested it, a note when the current
 * version has never been exercised, an Approve button for who may approve, and a form for an editor to add the next draft.
 */
export function PlanSection({ recovery }: { recovery: RecoveryView }) {
  const { send, error, busy } = useSend("The recovery plan could not be saved");
  const [link, setLink] = useState("");
  const [summary, setSummary] = useState("");
  const base = `/api/business-services/${recovery.serviceId}/plan-versions`;
  const exercised = (number: number) => recovery.exercises.filter((exercise) => exercise.planVersionNumber === number);
  const currentUntested = recovery.currentPlanNumber !== null && exercised(recovery.currentPlanNumber).length === 0;

  return (
    <section id="plan" className="bc-sec" aria-label="Recovery plan">
      <div className="bc-row">
        <b>Recovery plan</b>
        {recovery.currentPlanNumber !== null ? <StatusChip tone="success">Version {recovery.currentPlanNumber} is current</StatusChip> : <StatusChip tone="danger">{NO_PLAN_TEXT}</StatusChip>}
      </div>
      {currentUntested && (
        <p className="bc-note warn">
          <b>Version {recovery.currentPlanNumber} has not been exercised.</b> Record an exercise against it.
        </p>
      )}
      {recovery.planVersions.length === 0 ? (
        <p className="hc-empty">No recovery plan yet.</p>
      ) : (
        <ol className="bc-timeline">
          {recovery.planVersions.map((version) => {
            const used = exercised(version.number);
            return (
              <li key={version.id} className={version.current ? "current" : version.status === "DRAFT" ? "draft" : "earlier"}>
                <div className="bc-row">
                  <b>Version {version.number}</b>
                  <StatusChip tone={version.status === "DRAFT" ? "warn" : version.current ? "success" : "neutral"}>{version.status === "DRAFT" ? "Draft" : version.current ? "Current" : "Superseded"}</StatusChip>
                  <a href={version.link} target="_blank" rel="noopener noreferrer">
                    Open the plan
                  </a>
                  {version.canApprove && (
                    <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void send(`${base}/${version.id}/approve`, "POST")}>
                      Approve version {version.number}
                    </button>
                  )}
                </div>
                <p>{version.summary}</p>
                <small className="muted">
                  Drafted {formatDay(version.createdAt)}
                  {version.createdByName ? ` by ${version.createdByName}` : ""}
                  {version.approvedAt ? `; approved ${formatDay(version.approvedAt)}${version.approvedByName ? ` by ${version.approvedByName}` : ""}` : ""}
                  {" · "}
                  {used.length > 0 ? `exercised ${used.map((exercise) => formatDay(exercise.date)).join(", ")}` : "not exercised"}
                </small>
              </li>
            );
          })}
        </ol>
      )}
      {recovery.canEditPlan ? (
        <details>
          <summary>New plan version</summary>
          <form
            aria-label="New recovery plan version"
            className="bc-form"
            onSubmit={(event) => {
              event.preventDefault();
              void send(base, "POST", { link, summary }).then((ok) => {
                if (ok) {
                  setLink("");
                  setSummary("");
                }
              });
            }}
          >
            <label>
              Plan link
              <input type="url" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://" required />
            </label>
            <label>
              Plan summary
              <textarea value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={2000} required />
            </label>
            <p className="bc-note">A new version starts as a draft. A Risk Owner or Admin who is not the owner approves it; an approved version never changes.</p>
            <div className="bc-actions">
              <button type="submit" className="hc-btn primary" disabled={busy}>
                Add as a draft version
              </button>
            </div>
          </form>
        </details>
      ) : (
        <p className="bc-note">Only the owner, a Risk Owner or an Admin adds a plan version.</p>
      )}
      {error && (
        <p role="alert" className="bc-err">
          {error}
        </p>
      )}
    </section>
  );
}
