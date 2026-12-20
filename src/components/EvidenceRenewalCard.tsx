"use client";

import { useCallback, useEffect, useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { EvidenceRenewalWork } from "@/components/EvidenceRenewalWork";
import { describeProblem, RENEWAL_MODE_LABEL, RENEWAL_STATE_LABEL, type RenewalMode, type RenewalView } from "@/lib/evidence-renewal-rules";

const today = () => new Date().toISOString().slice(0, 10);

async function errorOf(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body?.error === "string" ? body.error : fallback;
}

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Loaded = { view: RenewalView } | { error: string };

async function fetchRenewal(endpoint: string): Promise<Loaded> {
  try {
    const response = await fetch(endpoint);
    if (!response.ok) return { error: await errorOf(response, "Couldn't load the renewal setup") };
    const body = await response.json().catch(() => null);
    if (!body || typeof body !== "object" || !("setup" in body) || !("problems" in body)) return { error: "Couldn't load the renewal setup" };
    return { view: body as RenewalView };
  } catch {
    return { error: "Couldn't load the renewal setup" };
  }
}

type Panel = "setup" | "reassign" | "disable" | null;

/**
 * The "Renewal" card of one target (#576, slice 1 of #548): a System's Control Assessment in the Control drawer, or an
 * Organization Control Implementation on the Organization Controls page. It shows the setup read-only to everyone who can see the
 * target (status, reviewer, owner, how the due date is found, whether an attestation alone is allowed, and what is wrong), and
 * gives a Compliance Manager the forms to enable or edit it, reassign the reviewer and disable it, each through `endpoint`
 * (`GET`/`PUT`, and `POST` to `/disable` and `/reassign`). A Compliance Manager also reads the history. The open request (#577) shows its due date and state; submitting and reviewing it (#578) is `EvidenceRenewalWork` inside the card. Loads itself unless the page passes `initial`; every write reloads the card from the server, and `onChanged` tells the page around it (the renewal queue) to refresh.
 */
export function EvidenceRenewalCard({ endpoint, controlCode, initial, onChanged }: { endpoint: string; controlCode: string; initial?: RenewalView; onChanged?: () => void }) {
  const [view, setView] = useState<RenewalView | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reviewerId, setReviewerId] = useState("");
  const [mode, setMode] = useState<RenewalMode>("EXPIRY");
  const [cadence, setCadence] = useState("12");
  const [firstDue, setFirstDue] = useState(today);
  const [attestation, setAttestation] = useState(false);
  const [reason, setReason] = useState("");

  const apply = useCallback((result: Loaded) => {
    if ("view" in result) {
      setView(result.view);
      setLoadError(null);
    } else {
      setLoadError(result.error);
    }
  }, []);
  const load = useCallback(async () => {
    apply(await fetchRenewal(endpoint));
    onChanged?.();
  }, [apply, endpoint, onChanged]);

  useEffect(() => {
    if (initial !== undefined) return;
    let cancelled = false;
    void fetchRenewal(endpoint).then((result) => {
      if (!cancelled) apply(result);
    });
    return () => {
      cancelled = true;
    };
  }, [initial, endpoint, apply]);

  function open(next: Panel) {
    if (next === "setup" && view?.setup) {
      setReviewerId(view.setup.reviewer.id);
      setMode(view.setup.mode);
      setCadence(String(view.setup.cadenceMonths ?? 12));
      setFirstDue(view.setup.firstDueDate);
      setAttestation(view.setup.allowAttestationOnly);
    } else if (next === "setup") {
      setReviewerId(view?.reviewers[0]?.id ?? "");
      setMode("EXPIRY");
      setCadence("12");
      setFirstDue(today());
      setAttestation(false);
    } else {
      setReviewerId(view?.reviewers.find((person) => person.id !== view.setup?.reviewer.id)?.id ?? "");
    }
    setReason("");
    setError(null);
    setPanel(next);
  }

  async function send(method: "PUT" | "POST", path: string, body: unknown, failure: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${endpoint}${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        setError(await errorOf(response, failure));
        return;
      }
      setPanel(null);
      await load();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  if (view === null) {
    return (
      <section className="sc-dsec" aria-label="Renewal">
        <h3>Renewal</h3>
        {loadError ? (
          <p className="sc-err">
            {loadError}
          </p>
        ) : (
          <p className="sc-faint">Loading…</p>
        )}
      </section>
    );
  }

  const setup = view.setup;
  // Fully inherited coverage: renewal is requested from the source, so there is nothing to set up or edit here (#579).
  const inherited = view.ineligibleReason?.startsWith("Fully inherited from") ? view.ineligibleReason : null;

  return (
    <section className="sc-dsec" aria-label={`Renewal of ${controlCode}`}>
      <h3>Renewal</h3>
      {loadError && (
        <p className="sc-err">
          {loadError}
        </p>
      )}
      {setup === null ? (
        <p className="sc-faint">{inherited ? `Not set up here: ${inherited}` : "Evidence renewal is not set up on this target."}</p>
      ) : (
        <RenewalOverview view={view} setup={setup} inherited={inherited} endpoint={endpoint} controlCode={controlCode} done={load} />
      )}
      {view.readOnlyReason && <p className="sc-faint">{view.readOnlyReason}</p>}

      {view.canManage && panel === null && !(inherited && !setup?.enabled) && (
        <div className="sc-btnrow">
          {!inherited && (
            <button type="button" className="hc-btn" onClick={() => open("setup")}>
              {setup === null ? "Set up renewal" : setup.enabled ? "Edit setup" : "Re-enable renewal"}
            </button>
          )}
          {setup && (
            <button type="button" className="hc-btn" onClick={() => open("reassign")}>
              Reassign reviewer
            </button>
          )}
          {setup?.enabled && (
            <button type="button" className="hc-btn" onClick={() => open("disable")}>
              Disable renewal
            </button>
          )}
        </div>
      )}

      {view.canManage && (
        <RenewalForms
          setup={setup}
          reviewerChoices={view.reviewers}
          controlCode={controlCode}
          panel={panel}
          busy={busy}
          error={error}
          reviewerId={reviewerId}
          mode={mode}
          cadence={cadence}
          firstDue={firstDue}
          attestation={attestation}
          reason={reason}
          setReviewerId={setReviewerId}
          setMode={setMode}
          setCadence={setCadence}
          setFirstDue={setFirstDue}
          setAttestation={setAttestation}
          setReason={setReason}
          send={send}
          onCancel={() => setPanel(null)}
        />
      )}

      {view.history.length > 0 && (
        <details>
          <summary className="sc-faint">History ({view.history.length})</summary>
          <ul className="sc-evlist">
            {view.history.map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="sc-evitem">
                <span>
                  {entry.detail}
                  {entry.reason ? `: ${entry.reason}` : ""}
                </span>
                <span className="sc-faint">
                  {entry.by} · {new Date(entry.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function RenewalOverview({
  view,
  setup,
  inherited,
  endpoint,
  controlCode,
  done,
}: {
  view: RenewalView;
  setup: NonNullable<RenewalView["setup"]>;
  inherited: string | null;
  endpoint: string;
  controlCode: string;
  done: () => Promise<void>;
}) {
  const people = { owner: view.owner?.name ?? null, reviewer: setup.reviewer.name ?? "" };
  return (
    <>
      <div className="sc-evmain">
        <StatusChip tone={setup.enabled ? "success" : "neutral"}>{setup.enabled ? "Enabled" : "Disabled"}</StatusChip>
      </div>
      <dl className="sc-faint sc-rn">
        <div>
          <dt>Reviewer</dt>
          <dd>{setup.reviewer.name}</dd>
        </div>
        <div>
          <dt>Owner</dt>
          <dd>{view.owner ? `${view.owner.name}${view.owner.deactivated ? " (deactivated)" : ""}` : "No owner"}</dd>
        </div>
        <div>
          <dt>Due date</dt>
          <dd>
            {setup.mode === "CADENCE"
              ? `Every ${setup.cadenceMonths} ${setup.cadenceMonths === 1 ? "month" : "months"} from ${day(setup.firstDueDate)}`
              : `${RENEWAL_MODE_LABEL.EXPIRY}; first due ${day(setup.firstDueDate)} until Evidence is accepted`}
          </dd>
        </div>
        {setup.enabled && (
          <div>
            <dt>Renewal request</dt>
            <dd>
              {view.request
                ? `${RENEWAL_STATE_LABEL[view.request.state]}, due ${day(view.request.dueDate)}${view.request.overdue ? " (overdue)" : ""}`
                : "None open; one opens 30 days before the due date"}
            </dd>
          </div>
        )}
        <div>
          <dt>Attestation alone</dt>
          <dd>{setup.allowAttestationOnly ? "Allowed" : "Not allowed"}</dd>
        </div>
      </dl>
      {view.request?.paused && (
        <p role="status" className="sc-faint">
          Paused: {view.request.paused.reason}. The request keeps its due date and resumes when the target can take renewal again; nothing can be submitted or reviewed meanwhile.
        </p>
      )}
      {!view.request && view.ineligibleReason && !(inherited && !setup.enabled) && (
        <p role="status" className="sc-faint">
          Not requested here: {view.ineligibleReason}
        </p>
      )}
      {view.problems.map((problem) => (
        <p key={problem} role="status" className="sc-err">
          {describeProblem(problem, people)}
        </p>
      ))}
      {setup.enabled && (view.request?.revisions.length || view.canSubmit || view.canReview || view.lastAccepted) ? (
        <EvidenceRenewalWork view={view} endpoint={endpoint} controlCode={controlCode} done={done} />
      ) : null}
    </>
  );
}

function RenewalForms({
  setup,
  reviewerChoices,
  controlCode,
  panel,
  busy,
  error,
  reviewerId,
  mode,
  cadence,
  firstDue,
  attestation,
  reason,
  setReviewerId,
  setMode,
  setCadence,
  setFirstDue,
  setAttestation,
  setReason,
  send,
  onCancel,
}: {
  setup: RenewalView["setup"];
  reviewerChoices: RenewalView["reviewers"];
  controlCode: string;
  panel: Panel;
  busy: boolean;
  error: string | null;
  reviewerId: string;
  mode: RenewalMode;
  cadence: string;
  firstDue: string;
  attestation: boolean;
  reason: string;
  setReviewerId: (value: string) => void;
  setMode: (value: RenewalMode) => void;
  setCadence: (value: string) => void;
  setFirstDue: (value: string) => void;
  setAttestation: (value: boolean) => void;
  setReason: (value: string) => void;
  send: (method: "PUT" | "POST", path: string, body: unknown, failure: string) => Promise<void>;
  onCancel: () => void;
}) {
  return (
    <>
      {panel === "setup" && (
        <form
          className="sc-dform"
          aria-label={`Renewal setup for ${controlCode}`}
          onSubmit={(event) => {
            event.preventDefault();
            void send(
              "PUT",
              "",
              { reviewerId, mode, cadenceMonths: mode === "CADENCE" ? Number(cadence) : null, firstDueDate: firstDue, allowAttestationOnly: attestation, reason: reason.trim() || undefined },
              "Couldn't save the renewal setup",
            );
          }}
        >
          {error && (
            <p role="alert" className="sc-err">
              {error}
            </p>
          )}
          {setup ? (
            <p className="sc-faint">Reviewer: {setup.reviewer.name}. To change it, use Reassign reviewer.</p>
          ) : (
            <label className="sc-field">
              <span>Reviewer (a Compliance Manager)</span>
              <select aria-label={`Renewal reviewer for ${controlCode}`} value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
                <option value="">Choose a reviewer</option>
                {reviewerChoices.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <fieldset className="sc-field">
            <legend>How the due date is found</legend>
            <label>
              <input type="radio" name={`renewal-mode-${controlCode}`} checked={mode === "EXPIRY"} onChange={() => setMode("EXPIRY")} /> {RENEWAL_MODE_LABEL.EXPIRY}
            </label>
            <label>
              <input type="radio" name={`renewal-mode-${controlCode}`} checked={mode === "CADENCE"} onChange={() => setMode("CADENCE")} /> {RENEWAL_MODE_LABEL.CADENCE}
            </label>
          </fieldset>
          {mode === "CADENCE" && (
            <label className="sc-field">
              <span>Cadence (months)</span>
              <input type="number" min={1} aria-label={`Renewal cadence in months for ${controlCode}`} value={cadence} onChange={(event) => setCadence(event.target.value)} />
            </label>
          )}
          <label className="sc-field">
            <span>{mode === "CADENCE" ? "First due date" : "First due date (used until Evidence is accepted)"}</span>
            <input type="date" aria-label={`Renewal first due date for ${controlCode}`} value={firstDue} onChange={(event) => setFirstDue(event.target.value)} />
          </label>
          <label>
            <input type="checkbox" checked={attestation} onChange={(event) => setAttestation(event.target.checked)} /> Allow an attestation alone, without an Evidence reference
          </label>
          <label className="sc-field">
            <span>Reason (optional)</span>
            <input aria-label={`Renewal setup reason for ${controlCode}`} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="sc-btnrow">
            <button type="submit" className="hc-btn primary" disabled={busy || (setup === null && reviewerId === "") || firstDue === ""}>
              {setup === null ? "Enable renewal" : setup.enabled ? "Save setup" : "Re-enable renewal"}
            </button>
            <button type="button" className="hc-btn" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {panel === "reassign" && setup && (
        <form
          className="sc-dform"
          aria-label={`Reassign the renewal reviewer of ${controlCode}`}
          onSubmit={(event) => {
            event.preventDefault();
            void send("POST", "/reassign", { reviewerId, reason }, "Couldn't reassign the reviewer");
          }}
        >
          {error && (
            <p role="alert" className="sc-err">
              {error}
            </p>
          )}
          <label className="sc-field">
            <span>New reviewer (a Compliance Manager other than the owner)</span>
            <select aria-label={`New renewal reviewer for ${controlCode}`} value={reviewerId} onChange={(event) => setReviewerId(event.target.value)}>
              <option value="">Choose a reviewer</option>
              {reviewerChoices
                .filter((person) => person.id !== setup.reviewer.id)
                .map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="sc-field">
            <span>Reason</span>
            <input aria-label={`Reassignment reason for ${controlCode}`} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="sc-btnrow">
            <button type="submit" className="hc-btn primary" disabled={busy || reviewerId === "" || reason.trim() === ""}>
              Reassign
            </button>
            <button type="button" className="hc-btn" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {panel === "disable" && setup && (
        <form
          className="sc-dform"
          aria-label={`Disable renewal of ${controlCode}`}
          onSubmit={(event) => {
            event.preventDefault();
            void send("POST", "/disable", { reason }, "Couldn't disable renewal");
          }}
        >
          {error && (
            <p role="alert" className="sc-err">
              {error}
            </p>
          )}
          <label className="sc-field">
            <span>Reason</span>
            <input aria-label={`Disable reason for ${controlCode}`} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="sc-btnrow">
            <button type="submit" className="hc-btn primary" disabled={busy || reason.trim() === ""}>
              Disable renewal
            </button>
            <button type="button" className="hc-btn" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  );
}
