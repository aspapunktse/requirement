"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EDITABLE_STATUSES, OPEN_STATUSES, type PlanDetail } from "@/lib/audit-plan-rules";
import { formatDay } from "@/lib/format";
import { ErrorLine, useAction } from "./plan-actions";
import { Chip } from "./PlanRegister";
import { history, planChip, progress, quarters } from "./plan-view";

type Role = "INTERNAL_AUDITOR" | "ADMIN";

function Decision({ plan, role }: { plan: PlanDetail; role: Role }) {
  const router = useRouter();
  const { run, error, busy } = useAction();
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const base = `/api/audit-plans/${plan.id}`;
  const open = plan.revisions.some((revision) => OPEN_STATUSES.includes(revision.status));
  const overrides = plan.entries.filter((entry) => entry.override);

  const frozen = plan.status === "APPROVED" && (
    <div className="ap-note ok">
      <b>Frozen.</b> Approved{plan.approvedByName ? ` by ${plan.approvedByName}` : ""} on {plan.approvedAt ? formatDay(plan.approvedAt) : "—"}. Scores, ranks, overrides and the {Math.min(plan.capacity, plan.entries.length)} audits can no longer change; audits start and close against it.
    </div>
  );

  let action = null;
  if (plan.status === "SUBMITTED") {
    action =
      role === "ADMIN" ? (
        <section className="ap-fm" aria-label="Decision">
          <div className="ap-note">
            <b>Your decision.</b> The plan is frozen while you decide. Approving freezes its entries, scores and ranks as at today.
          </div>
          {confirming ? (
            <div className="actions">
              <span>Approve this plan?</span>
              <button type="button" className="hc-btn primary" disabled={busy} onClick={() => run(`${base}/approve`, "POST", undefined, "Could not approve the plan")}>
                Yes, approve
              </button>
              <button type="button" className="hc-btn" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <div className="actions">
              <button type="button" className="hc-btn primary" onClick={() => setConfirming(true)}>
                Approve the plan
              </button>
            </div>
          )}
          <label>
            Reason, if you send it back
            <textarea aria-label="Reason for sending the plan back" placeholder="What should the Internal Auditor change?" value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="actions">
            <button type="button" className="hc-btn ap-btn-bad" disabled={busy || reason.trim() === ""} onClick={() => run(`${base}/return`, "POST", { reason }, "Could not send the plan back")}>
              Send it back with a reason
            </button>
          </div>
        </section>
      ) : (
        <div className="ap-note wait">
          <b>Waiting for an Admin.</b> The plan is frozen while it waits. Only an Admin approves it or sends it back.
        </div>
      );
  } else if (EDITABLE_STATUSES.includes(plan.status)) {
    action =
      role === "INTERNAL_AUDITOR" ? (
        <div className="actions" style={{ display: "flex", gap: 8 }}>
          <button type="button" className="hc-btn primary" disabled={busy || plan.entries.length === 0} onClick={() => run(`${base}/submit`, "POST", undefined, "Could not submit the plan")}>
            Send the plan for approval
          </button>
        </div>
      ) : (
        <div className="ap-note">Only an Internal Auditor sends the plan for approval. An Admin approves it.</div>
      );
  } else if (plan.status === "APPROVED" && role === "INTERNAL_AUDITOR" && !open) {
    action = (
      <div className="ap-tight">
        <div>
          <button
            type="button"
            className="hc-btn"
            disabled={busy}
            onClick={async () => {
              const json = await run(`${base}/revisions`, "POST", undefined, "Could not make a new revision");
              if (json?.plan?.id) router.push(`/audit-plans/${json.plan.id}`);
            }}
          >
            Make a new revision
          </button>
        </div>
        <p className="ap-muted" style={{ margin: 0 }}>
          An approved plan can&apos;t be edited. A revision starts as a draft with these entries and needs approval again.
        </p>
      </div>
    );
  }

  return (
    <div className="ap-stack" style={{ gap: 12 }}>
      <dl className="ap-kv">
        <dt>Plan</dt>
        <dd>
          Audit Plan {plan.year}, revision {plan.revision} <Chip {...planChip(plan.status)} />
        </dd>
        <dt>Audits</dt>
        <dd>
          {Math.min(plan.capacity, plan.entries.length)} of {plan.entries.length} areas, the first {plan.capacity} by rank
        </dd>
        <dt>Overrides</dt>
        <dd>{overrides.length > 0 ? `${overrides.length} with a reason` : "none"}</dd>
        {plan.submittedAt && (
          <>
            <dt>Submitted</dt>
            <dd>
              {plan.submittedByName ?? "—"}, {formatDay(plan.submittedAt)}
            </dd>
          </>
        )}
        {plan.approvedAt && (
          <>
            <dt>Approved</dt>
            <dd>
              {plan.approvedByName ?? "—"}, {formatDay(plan.approvedAt)}
            </dd>
          </>
        )}
        {plan.revisions.length > 1 && (
          <>
            <dt>Revisions</dt>
            <dd>
              {plan.revisions.map((revision) => (
                <a key={revision.id} className="mr-2 underline" style={{ marginRight: 8 }} href={`/audit-plans/${revision.id}`}>
                  {revision.revision}
                </a>
              ))}
            </dd>
          </>
        )}
      </dl>
      {overrides.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 6px", fontSize: "0.84rem" }}>What the approver sees: every override and its reason</h4>
          <ul className="ap-refs">
            {overrides.map((entry) => (
              <li key={entry.id}>
                <span>
                  <b>{entry.name}</b>: score rank {entry.scoreRank} → {entry.override!.rank}
                </span>
                <small>
                  {entry.override!.reason} ({entry.override!.byName ?? "a deleted user"}, {formatDay(entry.override!.at)})
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan.status === "RETURNED" && plan.returnReason && (
        <div className="ap-dec bad">
          <b>Sent back{plan.returnedByName ? ` by ${plan.returnedByName}` : ""}</b>
          <div className="q">{plan.returnReason}</div>
        </div>
      )}
      {frozen}
      {action}
      <ErrorLine error={error} />
    </div>
  );
}

function Progress({ plan, today }: { plan: PlanDetail; today: string }) {
  if (plan.status !== "APPROVED" && plan.status !== "SUPERSEDED") {
    return <div className="ap-note">Progress is tracked once the plan is approved. {plan.status === "SUBMITTED" ? "An Admin has it now." : plan.status === "RETURNED" ? "It was sent back." : "Today it is a draft."}</div>;
  }
  const p = progress(plan);
  return (
    <div className="ap-tight" style={{ gap: 10 }}>
      <div className="ap-row">
        <b>
          {p.closed} of {p.n} audits closed
        </b>
        <span className="ap-muted">
          {p.launched} launched, {p.draft} in draft, {p.none} not started
        </span>
      </div>
      <div className="ap-tbw">
        <table className="ap-tb">
          <thead>
            <tr>
              <th>Due in</th>
              <th className="num">Planned</th>
              <th className="num">Closed</th>
              <th className="num">Launched</th>
              <th>Progress</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {quarters(plan, today).map((q) => (
              <tr key={q.label}>
                <td>{q.label}</td>
                <td className="num">{q.planned}</td>
                <td className="num">{q.closed}</td>
                <td className="num">{q.launched}</td>
                <td>
                  <div className="ap-bar">
                    <i style={{ width: `${q.planned ? Math.round((q.closed / q.planned) * 100) : 0}%` }} />
                  </div>
                </td>
                <td>{q.behind > 0 && <Chip cls="over" label={`${q.behind} behind`} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The approval tab (#640): the decision, the progress of the audits over the year, and the plan's history. */
export function PlanApproval({ plan, role, today }: { plan: PlanDetail; role: Role; today: string }) {
  const rows = history(plan);
  return (
    <div className="ap-pane">
      <div className="ap-cols" style={{ marginTop: 0 }}>
        <section className="hc-card" aria-labelledby="ap-ap-h">
          <div className="hc-card-h">
            <h2 id="ap-ap-h">Approval</h2>
            <p>Audit Plan {plan.year}</p>
          </div>
          <div className="hc-card-b">
            <Decision plan={plan} role={role} />
          </div>
        </section>
        <div className="ap-stack">
          <section className="hc-card">
            <div className="hc-card-h">
              <h2>Progress over the year</h2>
              <p>Audits against their due date</p>
            </div>
            <div className="hc-card-b">
              <Progress plan={plan} today={today} />
            </div>
          </section>
          <section className="hc-card">
            <div className="hc-card-h">
              <h2>History</h2>
              <p>append-only</p>
            </div>
            <div className="hc-card-b">
              {rows.length === 0 ? (
                <p className="hc-empty">Nothing yet.</p>
              ) : (
                <ul className="ap-tl">
                  {rows.map((row, index) => (
                    <li key={index} className={`t-${row.tone}`}>
                      <div className="h">{row.text}</div>
                      <div className="when">{formatDay(row.at)}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
