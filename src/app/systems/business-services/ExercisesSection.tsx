"use client";

import { useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { ExerciseFormDependency, ExerciseView, RecoveryView } from "@/lib/business-service-recovery";
import { EXERCISE_RESULTS, EXERCISE_RESULT_LABELS, EXERCISE_STATUS_LABELS, type ExerciseResultValue } from "@/lib/business-service-recovery-rules";
import { EXERCISE_CADENCE_MONTHS, hoursText, minutesText, summarizeTesting, TEST_STATE_LABELS, TEST_STATE_TONES } from "@/lib/business-service-register-rules";
import { toNumber, useSend } from "./use-send";

const keyOf = (entry: { kind: string; id: string }) => `${entry.kind}:${entry.id}`;
const today = () => new Date().toISOString().slice(0, 10);
const RESULT_TONES = { PASSED: "success", PARTLY_PASSED: "warn", FAILED: "danger" } as const;
const STATUS_TONES = { SUBMITTED: "accent", SIGNED_OFF: "success", RETURNED: "warn" } as const;

/** Recording an exercise, or editing a returned one (`exercise` set: PATCH, which resubmits it for sign-off). */
function ExerciseForm({ recovery, exercise, onDone }: { recovery: RecoveryView; exercise?: ExerciseView; onDone: () => void }) {
  const { send, error, busy, setError } = useSend("The exercise could not be saved");
  const dependencies: ExerciseFormDependency[] = recovery.formDependencies;
  const [date, setDate] = useState(exercise?.date ?? today());
  const [scenario, setScenario] = useState(exercise?.scenario ?? "");
  const [result, setResult] = useState<ExerciseResultValue>(exercise?.result ?? "PASSED");
  const [findings, setFindings] = useState(exercise?.findings ?? "");
  const [achieved, setAchieved] = useState<Record<string, { hours: string; minutes: string }>>(() =>
    Object.fromEntries(
      dependencies.map((dependency) => {
        const previous = exercise?.dependencies.find((entry) => entry.kind === dependency.kind && entry.id === dependency.id);
        return [keyOf(dependency), { hours: String(previous?.achievedRecoveryTimeHours ?? dependency.recoveryTimeHours), minutes: String(previous?.achievedRecoveryPointMinutes ?? dependency.recoveryPointMinutes) }];
      }),
    ),
  );
  const setOne = (dependency: ExerciseFormDependency, patch: Partial<{ hours: string; minutes: string }>) => setAchieved({ ...achieved, [keyOf(dependency)]: { ...achieved[keyOf(dependency)], ...patch } });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const ok = await send(
      exercise ? `/api/business-services/${recovery.serviceId}/exercises/${exercise.id}` : `/api/business-services/${recovery.serviceId}/exercises`,
      exercise ? "PATCH" : "POST",
      {
        date,
        scenario,
        result,
        findings,
        dependencies: dependencies.map((dependency) => ({
          ...(dependency.kind === "SYSTEM" ? { systemId: dependency.id } : { vendorId: dependency.id }),
          achievedRecoveryTimeHours: toNumber(achieved[keyOf(dependency)].hours),
          achievedRecoveryPointMinutes: toNumber(achieved[keyOf(dependency)].minutes),
        })),
      },
    );
    if (ok) onDone();
  }

  return (
    <form onSubmit={submit} aria-label={exercise ? "Edit and resubmit the exercise" : "Record an exercise"} className="bc-form">
      <div className="two">
        <label>
          Exercise date
          <input type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label>
          Result
          <select value={result} onChange={(event) => setResult(event.target.value as ExerciseResultValue)}>
            {EXERCISE_RESULTS.map((value) => (
              <option key={value} value={value}>
                {EXERCISE_RESULT_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Scenario
        <input type="text" value={scenario} onChange={(event) => setScenario(event.target.value)} maxLength={2000} placeholder="What was tested" required />
      </label>
      <label>
        Findings {result === "PASSED" ? "(optional)" : "(required)"}
        <textarea value={findings} onChange={(event) => setFindings(event.target.value)} maxLength={4000} required={result !== "PASSED"} />
      </label>
      {dependencies.length > 0 && (
        <fieldset>
          <legend>Achieved per dependency</legend>
          {dependencies.map((dependency) => (
            <div key={keyOf(dependency)} className="two">
              <label>
                Recovery time (hours) for {dependency.name}
                <input type="number" min={0} step={1} value={achieved[keyOf(dependency)].hours} onChange={(event) => setOne(dependency, { hours: event.target.value })} required />
                <small className="muted">Target {hoursText(dependency.recoveryTimeHours)}</small>
              </label>
              <label>
                Recovery point (minutes) for {dependency.name}
                <input type="number" min={0} step={1} value={achieved[keyOf(dependency)].minutes} onChange={(event) => setOne(dependency, { minutes: event.target.value })} required />
                <small className="muted">Target {minutesText(dependency.recoveryPointMinutes)}</small>
              </label>
            </div>
          ))}
        </fieldset>
      )}
      {!exercise && (
        <p className="bc-note">
          {recovery.hasPrimary
            ? "Saving sends the result for sign-off. When a Risk Owner or Admin who is not the owner signs off a failed result, a follow-up Risk opens on the primary System."
            : "This service has no primary System, so a failed result can't be signed off. Pick a primary System first."}
        </p>
      )}
      {error && (
        <p role="alert" className="bc-err">
          {error}
        </p>
      )}
      <div className="bc-actions">
        <button type="submit" className="hc-btn primary" disabled={busy}>
          {exercise ? "Resubmit for sign-off" : "Record the exercise"}
        </button>
      </div>
    </form>
  );
}

/** Sign off or return one submitted exercise, with a note (required to return). */
function DecisionControls({ recovery, exercise }: { recovery: RecoveryView; exercise: ExerciseView }) {
  const { send, error, busy } = useSend("The decision could not be saved");
  const [note, setNote] = useState("");
  const decide = (decision: "SIGN_OFF" | "RETURN") => send(`/api/business-services/${recovery.serviceId}/exercises/${exercise.id}/decision`, "POST", { decision, note });

  return (
    <div className="bc-form">
      <p className="bc-note">
        <b>Waiting for you.</b> You are not this service&apos;s owner and did not record the exercise.
        {exercise.result === "FAILED" && (recovery.hasPrimary ? " Signing off a failed exercise opens a Risk on the primary System." : " This service has no primary System: pick one before signing off a failed exercise.")}
      </p>
      <label>
        Note (required to return)
        <input type="text" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} />
      </label>
      <div className="bc-actions">
        <button type="button" className="hc-btn primary" disabled={busy} onClick={() => void decide("SIGN_OFF")}>
          Sign off
        </button>
        <button type="button" className="hc-btn" disabled={busy || note.trim() === ""} onClick={() => void decide("RETURN")}>
          Return with a reason
        </button>
      </div>
      {error && (
        <p role="alert" className="bc-err">
          {error}
        </p>
      )}
    </div>
  );
}

function ExerciseBox({ recovery, exercise }: { recovery: RecoveryView; exercise: ExerciseView }) {
  const [editing, setEditing] = useState(false);
  return (
    <li className={`bc-ex ${exercise.result === "FAILED" ? "failed" : ""}`} aria-label={`Exercise of ${exercise.date}`}>
      <div className="bc-row">
        <b>{formatDay(exercise.date)}</b>
        <StatusChip tone={RESULT_TONES[exercise.result]}>{EXERCISE_RESULT_LABELS[exercise.result]}</StatusChip>
        <StatusChip tone={STATUS_TONES[exercise.status]}>{EXERCISE_STATUS_LABELS[exercise.status]}</StatusChip>
        <small className="muted">{exercise.planVersionNumber ? `plan version ${exercise.planVersionNumber}` : "no approved plan"}</small>
      </div>
      <p>{exercise.scenario}</p>
      {exercise.dependencies.length > 0 && (
        <div className="bc-table-wrap">
          <table className="bc-table">
            <thead>
              <tr>
                <th>Dependency</th>
                <th>Recovery time</th>
                <th>Recovery point</th>
              </tr>
            </thead>
            <tbody>
              {exercise.dependencies.map((entry) => (
                <tr key={keyOf(entry)}>
                  <td>
                    {entry.name}
                    <small>{entry.kind === "SYSTEM" ? "System" : "Vendor"}</small>
                  </td>
                  <td className={entry.achievedRecoveryTimeHours > entry.targetRecoveryTimeHours ? "bad" : ""}>
                    {hoursText(entry.achievedRecoveryTimeHours)} <small>target {hoursText(entry.targetRecoveryTimeHours)}</small>
                  </td>
                  <td className={entry.achievedRecoveryPointMinutes > entry.targetRecoveryPointMinutes ? "bad" : ""}>
                    {minutesText(entry.achievedRecoveryPointMinutes)} <small>target {minutesText(entry.targetRecoveryPointMinutes)}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {exercise.hiddenDependencyCount > 0 && (
        <small className="muted">
          {exercise.hiddenDependencyCount} more {exercise.hiddenDependencyCount === 1 ? "result" : "results"} for Systems you can&apos;t see.
        </small>
      )}
      {exercise.findings && <p className="bc-quote">{exercise.findings}</p>}
      <small className="muted">Recorded by {exercise.recordedByName ?? "someone"}</small>
      {exercise.status === "SIGNED_OFF" && (
        <p className="bc-dec">
          <b>Signed off</b> by {exercise.decidedByName ?? "someone"}
          {exercise.decidedAt ? `, ${formatDay(exercise.decidedAt)}` : ""}
          {exercise.decisionNote ? `: ${exercise.decisionNote}` : ""}
        </p>
      )}
      {exercise.status === "RETURNED" && (
        <p className="bc-dec returned">
          <b>Returned</b> by {exercise.decidedByName ?? "someone"}
          {exercise.decidedAt ? `, ${formatDay(exercise.decidedAt)}` : ""}
          {exercise.decisionNote ? `: ${exercise.decisionNote}` : ""}
        </p>
      )}
      {exercise.status === "SUBMITTED" &&
        (exercise.canSignOffOrReturn ? (
          <DecisionControls recovery={recovery} exercise={exercise} />
        ) : (
          <p className="bc-note">
            <b>Waiting for sign-off.</b> A Risk Owner or Admin who is not the owner, and did not record it, signs it off or returns it.
          </p>
        ))}
      {exercise.followUpRisk && (
        <p className="bc-fu">
          <StatusChip tone="danger">Follow-up Risk</StatusChip>{" "}
          {exercise.followUpRisk.systemId ? (
            <>
              opened on <a href={`/systems/${exercise.followUpRisk.systemId}`}>{exercise.followUpRisk.systemName}</a>
            </>
          ) : (
            "opened on the primary System"
          )}
        </p>
      )}
      {exercise.canResubmit &&
        (editing ? <ExerciseForm recovery={recovery} exercise={exercise} onDone={() => setEditing(false)} /> : (
          <div className="bc-actions">
            <button type="button" className="hc-btn" onClick={() => setEditing(true)}>
              Edit and resubmit
            </button>
          </div>
        ))}
    </li>
  );
}

/**
 * The Recovery Exercises of a Business Service (#651, laid out to design proposal A in #652): when the next one is due, the follow-up
 * Risks, every result with the sign-off or return, and a form to record one for the owner (or an Admin). The prototype's exercise
 * kind and overall achieved times are not in the model; the results are per dependency.
 */
export function ExercisesSection({ recovery, ownerName }: { recovery: RecoveryView; ownerName: string }) {
  const [recording, setRecording] = useState(false);
  const testing = summarizeTesting(
    recovery.exercises.map((exercise) => ({ date: exercise.date, createdAt: exercise.createdAt, status: exercise.status, result: exercise.result })),
    today(),
  );
  const risks = recovery.exercises.filter((exercise) => exercise.followUpRisk);

  return (
    <section id="exercises" className="bc-sec" aria-label="Recovery exercises">
      <div className="bc-row">
        <b>Recovery exercises</b>
        <StatusChip tone={TEST_STATE_TONES[testing.state]}>{TEST_STATE_LABELS[testing.state]}</StatusChip>
      </div>
      <p className={`bc-note ${testing.state === "TESTED" ? "ok" : "warn"}`}>
        {testing.nextDue ? (
          <>
            <b>Next exercise due {formatDay(testing.nextDue)}</b> (every {EXERCISE_CADENCE_MONTHS} months from the last signed-off result).
          </>
        ) : (
          <>
            <b>Not due yet, not tested.</b> The cadence starts at the first signed-off result.
          </>
        )}
      </p>
      <h4>Follow-up Risks</h4>
      {risks.length === 0 ? (
        <p className="hc-empty">No signed-off exercise has failed, so there is no follow-up Risk.</p>
      ) : (
        <ul className="bc-tasks">
          {risks.map((exercise) => (
            <li key={exercise.id} className="bc-fu">
              <b>{exercise.followUpRisk!.title}</b>
              <small className="muted">
                {exercise.followUpRisk!.systemName ? `On ${exercise.followUpRisk!.systemName} · ` : ""}
                {exercise.followUpRisk!.status.toLowerCase()} · from the exercise of {formatDay(exercise.date)}
              </small>
            </li>
          ))}
        </ul>
      )}
      <h4>Results</h4>
      {recovery.exercises.length === 0 ? (
        <p className="bc-note bad">
          <b>Never exercised.</b> No result has been recorded for this service.
        </p>
      ) : (
        <ul className="bc-tasks">
          {recovery.exercises.map((exercise) => (
            <ExerciseBox key={exercise.id} recovery={recovery} exercise={exercise} />
          ))}
        </ul>
      )}
      {recovery.canRecord ? (
        <details open={recording} onToggle={(event) => setRecording(event.currentTarget.open)}>
          <summary>Record an exercise</summary>
          {recording && <ExerciseForm recovery={recovery} onDone={() => setRecording(false)} />}
        </details>
      ) : (
        <p className="bc-note">Only the owner ({ownerName}) or an Admin records an exercise result.</p>
      )}
    </section>
  );
}
