"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { ExerciseFormDependency, ExerciseView } from "@/lib/business-service-recovery";
import { EXERCISE_RESULTS, EXERCISE_RESULT_LABELS, EXERCISE_STATUS_LABELS, type ExerciseResultValue } from "@/lib/business-service-recovery-rules";

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";
const NUMBER = `${FIELD} w-28`;
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
const keyOf = (entry: { kind: string; id: string }) => `${entry.kind}:${entry.id}`;

/** The form for recording an exercise, or editing a returned one (`exercise` set: PATCH and resubmit). */
function ExerciseForm({ serviceId, dependencies, exercise, onDone }: { serviceId: string; dependencies: ExerciseFormDependency[]; exercise?: ExerciseView; onDone: () => void }) {
  const router = useRouter();
  const [date, setDate] = useState(exercise?.date ?? new Date().toISOString().slice(0, 10));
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(exercise ? `/api/business-services/${serviceId}/exercises/${exercise.id}` : `/api/business-services/${serviceId}/exercises`, {
        method: exercise ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          date,
          scenario,
          result,
          findings,
          dependencies: dependencies.map((dependency) => ({
            ...(dependency.kind === "SYSTEM" ? { systemId: dependency.id } : { vendorId: dependency.id }),
            achievedRecoveryTimeHours: toNumber(achieved[keyOf(dependency)].hours),
            achievedRecoveryPointMinutes: toNumber(achieved[keyOf(dependency)].minutes),
          })),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The exercise could not be saved");
        return;
      }
      onDone();
      router.refresh();
    } catch {
      setError("The exercise could not be saved");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={exercise ? "Edit and resubmit the exercise" : "Record an exercise"} className="flex max-w-2xl flex-col gap-3 rounded-[var(--rg-radius-md)] border border-rg-line p-3">
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
          Exercise date
          <input className={FIELD} type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
          Result
          <select className={FIELD} value={result} onChange={(event) => setResult(event.target.value as ExerciseResultValue)}>
            {EXERCISE_RESULTS.map((value) => (
              <option key={value} value={value}>
                {EXERCISE_RESULT_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
        Scenario
        <textarea className={FIELD} value={scenario} onChange={(event) => setScenario(event.target.value)} rows={2} maxLength={2000} required />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
        Findings {result === "PASSED" ? "(optional)" : "(required)"}
        <textarea className={FIELD} value={findings} onChange={(event) => setFindings(event.target.value)} rows={3} maxLength={4000} required={result !== "PASSED"} />
      </label>
      {dependencies.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold text-rg-ink">Achieved per dependency</legend>
          {dependencies.map((dependency) => (
            <div key={keyOf(dependency)} className="flex flex-wrap items-end gap-2">
              <span className="w-48 text-sm text-rg-ink">
                {dependency.name} <span className="text-rg-muted">{dependency.kind === "SYSTEM" ? "System" : "Vendor"}</span>
              </span>
              <label className="flex flex-col gap-1 text-xs text-rg-muted">
                Recovery time (hours) for {dependency.name}
                <input
                  className={NUMBER}
                  type="number"
                  min={0}
                  step={1}
                  value={achieved[keyOf(dependency)].hours}
                  onChange={(event) => setAchieved({ ...achieved, [keyOf(dependency)]: { ...achieved[keyOf(dependency)], hours: event.target.value } })}
                  required
                />
                <span>target {dependency.recoveryTimeHours} h</span>
              </label>
              <label className="flex flex-col gap-1 text-xs text-rg-muted">
                Recovery point (minutes) for {dependency.name}
                <input
                  className={NUMBER}
                  type="number"
                  min={0}
                  step={1}
                  value={achieved[keyOf(dependency)].minutes}
                  onChange={(event) => setAchieved({ ...achieved, [keyOf(dependency)]: { ...achieved[keyOf(dependency)], minutes: event.target.value } })}
                  required
                />
                <span>target {dependency.recoveryPointMinutes} min</span>
              </label>
            </div>
          ))}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={busy}>
        {exercise ? "Resubmit for sign-off" : "Record the exercise"}
      </Button>
    </form>
  );
}

/** Sign off or return one submitted exercise: a note (required for a return). */
function DecisionControls({ serviceId, exercise, hasPrimary }: { serviceId: string; exercise: ExerciseView; hasPrimary: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision: "SIGN_OFF" | "RETURN") {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/business-services/${serviceId}/exercises/${exercise.id}/decision`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision, note }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The decision could not be saved");
        return;
      }
      router.refresh();
    } catch {
      setError("The decision could not be saved");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm font-semibold text-rg-ink">
        Note (required to return)
        <input className={FIELD} value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} />
      </label>
      {exercise.result === "FAILED" && <p className="text-xs text-rg-muted">{hasPrimary ? "Signing off a failed exercise opens a Risk on the primary System." : "This service has no primary System: pick one before signing off a failed exercise."}</p>}
      <div className="flex gap-2">
        <Button variant="primary" disabled={busy} onClick={() => decide("SIGN_OFF")}>
          Sign off
        </Button>
        <Button variant="outline" disabled={busy || note.trim() === ""} onClick={() => decide("RETURN")}>
          Return with a reason
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The Recovery Exercises of a Business Service (#651), minimal: the list with results per dependency, the follow-up Risk, the decision
 * controls for someone who may sign off, a form to record one for the owner (or an Admin) and the edit form for a returned one.
 */
export function ExercisesSection({ serviceId, exercises, canRecord, hasPrimary, dependencies }: { serviceId: string; exercises: ExerciseView[]; canRecord: boolean; hasPrimary: boolean; dependencies: ExerciseFormDependency[] }) {
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <section id="exercises" aria-label="Recovery exercises" className="mb-6">
      <h2 className="mb-2 mt-6 text-lg">Recovery exercises</h2>
      {exercises.length === 0 ? (
        <p className="mb-2 text-sm text-rg-muted">Never exercised: no result has been recorded for this service.</p>
      ) : (
        <ul className="mb-3 flex flex-col gap-2 text-sm">
          {exercises.map((exercise) => (
            <li key={exercise.id} className="rounded-[var(--rg-radius-md)] border border-rg-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <b>{exercise.date}</b>
                <span>{EXERCISE_RESULT_LABELS[exercise.result]}</span>
                <span className="text-rg-muted">{EXERCISE_STATUS_LABELS[exercise.status]}</span>
                <span className="text-xs text-rg-muted">{exercise.planVersionNumber ? `plan version ${exercise.planVersionNumber}` : "no approved plan"}</span>
              </div>
              <p className="mt-1">{exercise.scenario}</p>
              {exercise.findings && <p className="mt-1 text-rg-muted">Findings: {exercise.findings}</p>}
              {exercise.dependencies.length > 0 && (
                <ul className="mt-1 text-xs text-rg-muted">
                  {exercise.dependencies.map((entry) => (
                    <li key={keyOf(entry)}>
                      {entry.name}: {entry.achievedRecoveryTimeHours} h (target {entry.targetRecoveryTimeHours}), {entry.achievedRecoveryPointMinutes} min (target {entry.targetRecoveryPointMinutes})
                    </li>
                  ))}
                </ul>
              )}
              {exercise.hiddenDependencyCount > 0 && <p className="text-xs text-rg-muted">{exercise.hiddenDependencyCount} more result{exercise.hiddenDependencyCount === 1 ? "" : "s"} for Systems you can&apos;t see.</p>}
              <p className="text-xs text-rg-muted">
                Recorded by {exercise.recordedByName ?? "someone"}
                {exercise.decidedAt ? `; ${exercise.status === "RETURNED" ? "returned" : "signed off"} ${exercise.decidedAt.slice(0, 10)}${exercise.decidedByName ? ` by ${exercise.decidedByName}` : ""}` : ""}
              </p>
              {exercise.status === "RETURNED" && exercise.decisionNote && <p className="mt-1 text-sm">Returned: {exercise.decisionNote}</p>}
              {exercise.status === "SIGNED_OFF" && exercise.decisionNote && <p className="mt-1 text-sm">Sign-off note: {exercise.decisionNote}</p>}
              {exercise.followUpRisk && (
                <p className="mt-1 text-sm">
                  Follow-up Risk{exercise.followUpRisk.systemId ? <> opened on <a href={`/systems/${exercise.followUpRisk.systemId}`}>{exercise.followUpRisk.systemName}</a></> : " opened on the primary System"}: {exercise.followUpRisk.title}
                </p>
              )}
              {exercise.canSignOffOrReturn && <DecisionControls serviceId={serviceId} exercise={exercise} hasPrimary={hasPrimary} />}
              {exercise.canResubmit &&
                (editing === exercise.id ? (
                  <div className="mt-2">
                    <ExerciseForm serviceId={serviceId} dependencies={dependencies} exercise={exercise} onDone={() => setEditing(null)} />
                  </div>
                ) : (
                  <Button className="mt-2" variant="secondary" onClick={() => setEditing(exercise.id)}>
                    Edit and resubmit
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
      {canRecord &&
        (recording ? <ExerciseForm serviceId={serviceId} dependencies={dependencies} onDone={() => setRecording(false)} /> : (
          <Button variant="secondary" onClick={() => setRecording(true)}>
            Record an exercise
          </Button>
        ))}
    </section>
  );
}
