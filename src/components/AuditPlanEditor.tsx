"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { ENTRY_KIND_LABEL, EDITABLE_STATUSES, PLAN_STATUS_LABEL, SCORE_WEIGHTS, type EntryView, type PlanDetail } from "@/lib/audit-plan-rules";
import { formatDay } from "@/lib/format";

export type Option = { value: string; label: string };
export type AuditPlanChoices = {
  systems: Option[];
  boundaries: Option[];
  organizationControls: Option[];
  /** Every Control, for the audit an entry starts. */
  controls: Option[];
  /** Internal Audits an entry can be linked to. */
  audits: Option[];
};

/** Runs one request against an Audit Plan route, refreshes the page on success and shows the server's message on failure. */
function useAction() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(url: string, method: string, body: unknown, failure: string) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json.error ?? failure);
        return null;
      }
      router.refresh();
      return json;
    } catch {
      setError(failure);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { run, error, busy };
}

const errorLine = (error: string | null) =>
  error && (
    <span role="alert" className="text-sm text-rg-danger">
      {error}
    </span>
  );

const toneOf = (status: PlanDetail["status"]) => (status === "APPROVED" ? "success" : status === "RETURNED" ? "danger" : status === "SUBMITTED" ? "warn" : "neutral");

/** The score of an entry written out from its parts, so anyone can check it. */
function scoreText(entry: EntryView) {
  const p = entry.parts;
  const months = p.monthsSinceAudit === null ? `never audited, counted as ${SCORE_WEIGHTS.monthCap}` : `${p.monthsSinceAudit} since ${formatDay(`${p.lastAuditedOn}T00:00:00.000Z`)}`;
  return `criticality ${p.criticality} × ${SCORE_WEIGHTS.criticality} = ${p.criticalityPoints}; ${p.openNonconformities} open Nonconformities (up to ${SCORE_WEIGHTS.nonconformityCap}) × ${SCORE_WEIGHTS.nonconformity} = ${p.nonconformityPoints}; months since the last audit: ${months}, × ${SCORE_WEIGHTS.month} = ${p.monthPoints}`;
}

function OverrideForm({ planId, entry, count }: { planId: string; entry: EntryView; count: number }) {
  const { run, error, busy } = useAction();
  const [rank, setRank] = useState(String(entry.override?.rank ?? entry.rank));
  const [reason, setReason] = useState("");
  const url = `/api/audit-plans/${planId}/entries/${entry.id}/override`;
  return (
    <form
      className="mt-2 flex flex-col gap-2 text-sm"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run(url, "PUT", { rank: Number(rank), reason }, "Could not override the rank")) setReason("");
      }}
    >
      <label className="flex items-center gap-2">
        Move to rank
        <input aria-label={`Rank for ${entry.name}`} type="number" min={1} max={count} className="w-20 rounded border border-rg-control p-1" value={rank} onChange={(event) => setRank(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        Reason (required, kept with the plan)
        <textarea aria-label={`Reason for ${entry.name}`} className="rounded border border-rg-control p-1" value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy || reason.trim() === ""}>
          {entry.override ? "Change the override" : "Override the rank"}
        </Button>
        {entry.override && (
          <Button type="button" disabled={busy || reason.trim() === ""} onClick={() => run(url, "PUT", { rank: null, reason }, "Could not remove the override")}>
            Remove the override
          </Button>
        )}
        {errorLine(error)}
      </div>
    </form>
  );
}

function AuditForm({ planId, entry, choices }: { planId: string; entry: EntryView; choices: AuditPlanChoices }) {
  const { run, error, busy } = useAction();
  const [dueDate, setDueDate] = useState("");
  const [controlIds, setControlIds] = useState<string[]>([]);
  const [linkId, setLinkId] = useState("");
  const url = `/api/audit-plans/${planId}/entries/${entry.id}/audit`;
  return (
    <div className="mt-2 flex flex-col gap-2 text-sm">
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(url, "POST", { action: "start", dueDate, ...(entry.kind === "CONTROL" ? {} : { controlIds }) }, "Could not start the Internal Audit");
        }}
      >
        <label className="flex items-center gap-2">
          Due date
          <input aria-label={`Due date for ${entry.name}`} type="date" className="rounded border border-rg-control p-1" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required />
        </label>
        {entry.kind !== "CONTROL" && (
          <label className="flex flex-col gap-1">
            Controls to verify
            <select aria-label={`Controls for ${entry.name}`} multiple size={5} className="rounded border border-rg-control p-1" value={controlIds} onChange={(event) => setControlIds(Array.from(event.target.selectedOptions, (option) => option.value))}>
              {choices.controls.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button type="submit" disabled={busy || dueDate === ""}>
          Start an Internal Audit
        </Button>
      </form>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(url, "POST", { action: "link", internalAuditId: linkId }, "Could not link the Internal Audit");
        }}
      >
        <select aria-label={`Existing audit for ${entry.name}`} className="rounded border border-rg-control p-1" value={linkId} onChange={(event) => setLinkId(event.target.value)}>
          <option value="">Link an existing Internal Audit</option>
          {choices.audits.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={busy || linkId === ""}>
          Link
        </Button>
      </form>
      {errorLine(error)}
    </div>
  );
}

function AddEntries({ planId, choices }: { planId: string; choices: AuditPlanChoices }) {
  const { run, error, busy } = useAction();
  const [chosen, setChosen] = useState<string[]>([]);
  const groups = [
    { kind: "SYSTEM", label: "Systems", options: choices.systems },
    { kind: "BOUNDARY", label: "Compliance Boundaries", options: choices.boundaries },
    { kind: "CONTROL", label: "Organization Controls", options: choices.organizationControls },
  ] as const;
  return (
    <form
      className="mt-4 flex flex-col gap-2 border-t border-rg-line pt-3 text-sm"
      onSubmit={async (event) => {
        event.preventDefault();
        const entries = chosen.map((value) => ({ kind: value.split(":")[0], id: value.split(":")[1] }));
        if (await run(`/api/audit-plans/${planId}/entries`, "POST", { entries }, "Could not add the entries")) setChosen([]);
      }}
    >
      <label htmlFor="plan-add">Add to the plan</label>
      <select id="plan-add" multiple size={8} className="rounded border border-rg-control p-1" value={chosen} onChange={(event) => setChosen(Array.from(event.target.selectedOptions, (option) => option.value))}>
        {groups.map((group) => (
          <optgroup key={group.kind} label={group.label}>
            {group.options.map((option) => (
              <option key={option.value} value={`${group.kind}:${option.value}`}>
                {option.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={busy || chosen.length === 0}>
          Add
        </Button>
        {errorLine(error)}
      </div>
    </form>
  );
}

/**
 * The Audit Plan page's body (#638): the ranked entries with their score parts, and the actions the acting role has. An Internal Auditor edits
 * a draft or returned plan, submits it, makes a revision of the approved one and starts or links audits; an Admin approves or sends back a
 * submitted plan. The server refuses every other action, so what shows here is only a convenience. The full UI follows in #640.
 */
export function AuditPlanEditor({ plan, role, choices }: { plan: PlanDetail; role: "INTERNAL_AUDITOR" | "ADMIN"; choices: AuditPlanChoices }) {
  const router = useRouter();
  const { run, error, busy } = useAction();
  const [capacity, setCapacity] = useState(String(plan.capacity));
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const auditor = role === "INTERNAL_AUDITOR";
  const editable = auditor && EDITABLE_STATUSES.includes(plan.status);
  const base = `/api/audit-plans/${plan.id}`;
  const open = plan.revisions.find((revision) => ["DRAFT", "SUBMITTED", "RETURNED"].includes(revision.status));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <StatusChip tone={toneOf(plan.status)}>{PLAN_STATUS_LABEL[plan.status]}</StatusChip>
        <span className="text-sm text-rg-muted">
          {plan.scoredAt ? `Scores and ranks frozen as at ${formatDay(plan.scoredAt)}${plan.approvedByName ? `, approved by ${plan.approvedByName}` : ""}.` : "Scores are live until the plan is approved."} The first {plan.capacity} by rank are in the plan.
        </span>
      </div>
      {plan.status === "RETURNED" && plan.returnReason && (
        <p role="status" className="rounded border border-rg-line p-3 text-sm">
          <b>Sent back{plan.returnedByName ? ` by ${plan.returnedByName}` : ""}:</b> {plan.returnReason}
        </p>
      )}
      {plan.revisions.length > 1 && (
        <p className="text-sm text-rg-muted">
          Revisions of {plan.year}:{" "}
          {plan.revisions.map((revision) => (
            <a key={revision.id} className="mr-2 underline" href={`/audit-plans/${revision.id}`}>
              {revision.revision} ({PLAN_STATUS_LABEL[revision.status]})
            </a>
          ))}
        </p>
      )}

      {plan.entries.length === 0 ? (
        <p className="text-sm text-rg-muted">No entries yet.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {plan.entries.map((entry) => (
            <li key={entry.id} className="rounded border border-rg-line p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <b>#{entry.rank}</b>
                <span>{entry.name}</span>
                <span className="text-xs text-rg-muted">{ENTRY_KIND_LABEL[entry.kind]}</span>
                <span className="ml-auto text-sm">
                  Score <b>{entry.parts.score}</b> {entry.inPlan ? <StatusChip tone="accent">In plan</StatusChip> : <StatusChip tone="neutral">Not in plan</StatusChip>}
                </span>
              </div>
              <p className="mt-1 text-xs text-rg-muted">{scoreText(entry)}</p>
              {entry.override && (
                <p className="mt-1 text-sm">
                  Overridden from score rank {entry.scoreRank} to rank {entry.override.rank} by {entry.override.byName ?? "a deleted user"}: {entry.override.reason}
                </p>
              )}
              {entry.overrideHistory.length > 1 || (entry.overrideHistory.length === 1 && !entry.override) ? (
                <details className="mt-1 text-xs text-rg-muted">
                  <summary>Override history ({entry.overrideHistory.length})</summary>
                  <ul>
                    {entry.overrideHistory.map((record) => (
                      <li key={record.id}>
                        {formatDay(record.at)}: {record.rank === null ? "removed" : `rank ${record.rank}`} (score rank {record.scoreRank}) by {record.byName ?? "a deleted user"}. {record.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {entry.internalAudit && (
                <p className="mt-1 text-sm">
                  Internal Audit: <a className="underline" href={`/internal-audits/${entry.internalAudit.id}`}>{entry.internalAudit.title}</a> ({entry.internalAudit.status.toLowerCase()})
                </p>
              )}
              {editable && (
                <>
                  <OverrideForm planId={plan.id} entry={entry} count={plan.entries.length} />
                  <div className="mt-2">
                    <Button type="button" disabled={busy} onClick={() => run(`${base}/entries/${entry.id}`, "DELETE", undefined, "Could not remove the entry")}>
                      Remove from the plan
                    </Button>
                  </div>
                </>
              )}
              {auditor && plan.status === "APPROVED" && entry.inPlan && !entry.internalAudit && <AuditForm planId={plan.id} entry={entry} choices={choices} />}
            </li>
          ))}
        </ol>
      )}

      {editable && (
        <>
          <form
            className="flex items-center gap-2 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void run(base, "PATCH", { capacity: Number(capacity) }, "Could not change the capacity");
            }}
          >
            <label className="flex items-center gap-2">
              Audits the plan holds
              <input type="number" min={1} max={200} className="w-20 rounded border border-rg-control p-1" value={capacity} onChange={(event) => setCapacity(event.target.value)} />
            </label>
            <Button type="submit" disabled={busy || Number(capacity) === plan.capacity}>
              Set
            </Button>
          </form>
          <AddEntries planId={plan.id} choices={choices} />
          <div>
            <Button type="button" variant="primary" disabled={busy || plan.entries.length === 0} onClick={() => run(`${base}/submit`, "POST", undefined, "Could not submit the plan")}>
              Submit for approval
            </Button>
          </div>
        </>
      )}

      {auditor && plan.status === "APPROVED" && !open && (
        <div>
          <Button type="button" disabled={busy} onClick={async () => {
            const json = await run(`${base}/revisions`, "POST", undefined, "Could not make a new revision");
            if (json?.plan?.id) router.push(`/audit-plans/${json.plan.id}`);
          }}>
            Make a new revision
          </Button>
          <p className="mt-1 text-xs text-rg-muted">An approved plan can&apos;t be edited. A revision starts as a draft with these entries and needs approval again.</p>
        </div>
      )}

      {role === "ADMIN" && plan.status === "SUBMITTED" && (
        <section className="rounded border border-rg-line p-3 text-sm" aria-label="Decision">
          <h2 className="text-base">Decide</h2>
          {confirming ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span>Approve this plan? Its entries, scores and ranks are frozen as at today.</span>
              <Button type="button" variant="primary" disabled={busy} onClick={() => run(`${base}/approve`, "POST", undefined, "Could not approve the plan")}>
                Yes, approve
              </Button>
              <Button type="button" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <div className="mt-2">
              <Button type="button" variant="primary" onClick={() => setConfirming(true)}>
                Approve
              </Button>
            </div>
          )}
          <label className="mt-3 flex flex-col gap-1">
            Reason for sending it back (required)
            <textarea aria-label="Reason for sending the plan back" className="rounded border border-rg-control p-1" value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="mt-2">
            <Button type="button" disabled={busy || reason.trim() === ""} onClick={() => run(`${base}/return`, "POST", { reason }, "Could not send the plan back")}>
              Send back
            </Button>
          </div>
        </section>
      )}
      {errorLine(error)}
    </div>
  );
}
