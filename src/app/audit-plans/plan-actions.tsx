"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EntryView } from "@/lib/audit-plan-rules";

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

/** Runs one request against an Audit Plan route, refreshes the page on success and keeps the server's message on failure. */
export function useAction() {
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

export const ErrorLine = ({ error }: { error: string | null }) =>
  error ? (
    <span role="alert" className="ap-err">
      {error}
    </span>
  ) : null;

/** Move an entry to a rank, with the reason the plan keeps. */
export function OverrideForm({ planId, entry, count }: { planId: string; entry: EntryView; count: number }) {
  const { run, error, busy } = useAction();
  const [rank, setRank] = useState(String(entry.override?.rank ?? entry.rank));
  const [reason, setReason] = useState(entry.override?.reason ?? "");
  const url = `/api/audit-plans/${planId}/entries/${entry.id}/override`;
  return (
    <form
      className="ap-fm"
      onSubmit={async (event) => {
        event.preventDefault();
        await run(url, "PUT", { rank: Number(rank), reason }, "Could not override the rank");
      }}
    >
      <label>
        Move to rank
        <select aria-label={`Rank for ${entry.name}`} value={rank} onChange={(event) => setRank(event.target.value)}>
          {Array.from({ length: count }, (_, index) => (
            <option key={index + 1} value={index + 1}>
              {index + 1}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          Reason <span className="hint">required, kept with the plan and shown to the approver</span>
        </span>
        <textarea aria-label={`Reason for ${entry.name}`} placeholder="Why should this rank differ from the score?" value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <div className="actions">
        <button type="submit" className="hc-btn" disabled={busy || reason.trim() === ""}>
          {entry.override ? "Change the override" : "Override the rank"}
        </button>
        {entry.override && (
          <button type="button" className="hc-btn" disabled={busy || reason.trim() === ""} onClick={() => run(url, "PUT", { rank: null, reason }, "Could not remove the override")}>
            Remove it
          </button>
        )}
        <ErrorLine error={error} />
      </div>
    </form>
  );
}

/** Set or clear the quarter an entry is planned for. A failed save puts the stored value back and says why. */
export function QuarterForm({ planId, entry, year }: { planId: string; entry: EntryView; year: number }) {
  const { run, error, busy } = useAction();
  const stored = String(entry.plannedQuarter ?? "");
  const [value, setValue] = useState(stored);
  return (
    <form
      className="ap-fm"
      onSubmit={async (event) => {
        event.preventDefault();
        const quarter = value === "" ? null : Number(value);
        if (!(await run(`/api/audit-plans/${planId}/entries/${entry.id}/quarter`, "PUT", { quarter }, "Could not set the quarter"))) setValue(stored);
      }}
    >
      <label>
        Planned quarter
        <select aria-label={`Planned quarter for ${entry.name}`} value={value} disabled={busy} onChange={(event) => setValue(event.target.value)}>
          <option value="">No quarter</option>
          {[1, 2, 3, 4].map((q) => (
            <option key={q} value={q}>
              Q{q} {year}
            </option>
          ))}
        </select>
      </label>
      <div className="actions">
        <button type="submit" className="hc-btn" disabled={busy || value === stored}>
          {busy ? "Saving…" : "Save the quarter"}
        </button>
        <ErrorLine error={error} />
      </div>
    </form>
  );
}

/** Start an Internal Audit from an entry of the approved plan, or link an existing one. */
export function AuditForm({ planId, entry, choices }: { planId: string; entry: EntryView; choices: AuditPlanChoices }) {
  const { run, error, busy } = useAction();
  const [dueDate, setDueDate] = useState("");
  const [controlIds, setControlIds] = useState<string[]>([]);
  const [linkId, setLinkId] = useState("");
  const url = `/api/audit-plans/${planId}/entries/${entry.id}/audit`;
  return (
    <div className="ap-stack" style={{ gap: 10 }}>
      <form
        className="ap-fm"
        onSubmit={(event) => {
          event.preventDefault();
          void run(url, "POST", { action: "start", dueDate, ...(entry.kind === "CONTROL" ? {} : { controlIds }) }, "Could not start the Internal Audit");
        }}
      >
        <label>
          Due date
          <input aria-label={`Due date for ${entry.name}`} type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required />
        </label>
        {entry.kind !== "CONTROL" && (
          <label>
            Controls to verify
            <select aria-label={`Controls for ${entry.name}`} multiple size={5} value={controlIds} onChange={(event) => setControlIds(Array.from(event.target.selectedOptions, (option) => option.value))}>
              {choices.controls.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="actions">
          <button type="submit" className="hc-btn primary" disabled={busy || dueDate === ""}>
            Start an Internal Audit
          </button>
        </div>
      </form>
      {choices.audits.length > 0 && (
        <form
          className="ap-fm"
          onSubmit={(event) => {
            event.preventDefault();
            void run(url, "POST", { action: "link", internalAuditId: linkId }, "Could not link the Internal Audit");
          }}
        >
          <label>
            Or link an existing Internal Audit
            <select aria-label={`Existing audit for ${entry.name}`} value={linkId} onChange={(event) => setLinkId(event.target.value)}>
              <option value="">Choose one</option>
              {choices.audits.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            <button type="submit" className="hc-btn" disabled={busy || linkId === ""}>
              Link it
            </button>
          </div>
        </form>
      )}
      <ErrorLine error={error} />
    </div>
  );
}

/** Add Systems, Compliance Boundaries and Organization Controls to an open plan. */
export function AddEntries({ planId, choices }: { planId: string; choices: AuditPlanChoices }) {
  const { run, error, busy } = useAction();
  const [chosen, setChosen] = useState<string[]>([]);
  const groups = [
    { kind: "SYSTEM", label: "Systems", options: choices.systems },
    { kind: "BOUNDARY", label: "Compliance Boundaries", options: choices.boundaries },
    { kind: "CONTROL", label: "Organization Controls", options: choices.organizationControls },
  ] as const;
  return (
    <form
      className="ap-fm"
      onSubmit={async (event) => {
        event.preventDefault();
        const entries = chosen.map((value) => ({ kind: value.split(":")[0], id: value.split(":")[1] }));
        if (await run(`/api/audit-plans/${planId}/entries`, "POST", { entries }, "Could not add the entries")) setChosen([]);
      }}
    >
      <label>
        Add to the plan
        <select multiple size={8} value={chosen} onChange={(event) => setChosen(Array.from(event.target.selectedOptions, (option) => option.value))}>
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
      </label>
      <div className="actions">
        <button type="submit" className="hc-btn" disabled={busy || chosen.length === 0}>
          Add
        </button>
        <ErrorLine error={error} />
      </div>
    </form>
  );
}
