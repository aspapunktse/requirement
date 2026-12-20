"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { RISK_TREATMENTS, RISK_TREATMENT_LABEL, ratingScore, ratingStatus, type RiskTreatmentValue } from "@/lib/risk-rating-rules";

type RubricLevel = { axis: "LIKELIHOOD" | "IMPACT"; level: number; label: string };
type Rating = {
  id: string;
  inherentLikelihood: number;
  inherentImpact: number;
  residualLikelihood: number | null;
  residualImpact: number | null;
  treatment: RiskTreatmentValue | null;
  treatmentDecidedOn: string | null;
  ratedAt: string;
  rubric: { version: number };
  actor: { name: string } | null;
  controls: { controlId: string | null; controlCode: string }[];
};
type Panel = { ratings: Rating[]; appetite?: { threshold: number; breach: { score: number; threshold: number } | null }; rubric: { version: number; levels: RubricLevel[] } | null; controlOptions: { id: string; code: string; title: string }[] };

const day = (value: string | null) => (value ? value.slice(0, 10) : "");

/**
 * A Risk's rating (#634): minimal. It loads when opened. A Risk with no rating shows as a legacy assessment (its severity and likelihood,
 * unchanged) and a half-done rating (no residual or no treatment decision) as not rated. Those who `canRate` get a form that records a
 * new rating against the current rubric version; the history lists every rating with its actor, time and rubric version.
 */
export function RiskRatingPanel({
  ratingsUrl,
  riskTitle,
  canRate,
  alwaysOpen = false,
  onRated,
}: {
  ratingsUrl: string;
  riskTitle: string;
  canRate: boolean;
  /** Open from the start, without the toggle: the Risk register's detail panel (#636). */
  alwaysOpen?: boolean;
  /** Called after a rating is saved, so a page that shows the Risk's current rating can read it again. */
  onRated?: () => void;
}) {
  const [open, setOpen] = useState(alwaysOpen);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(alwaysOpen);

  async function fetchPanel() {
    try {
      const response = await fetch(ratingsUrl);
      if (!response.ok) throw new Error();
      setPanel(await response.json());
    } catch {
      setLoadError("Failed to load the rating");
    } finally {
      setLoading(false);
    }
  }

  function load() {
    setLoading(true);
    setLoadError(null);
    return fetchPanel();
  }

  // Opened from the start: load once on mount (`loading` already starts true, so nothing is set before the request).
  useEffect(() => {
    if (!alwaysOpen) return;
    fetch(ratingsUrl)
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(setPanel)
      .catch(() => setLoadError("Failed to load the rating"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !panel) void load();
  }

  const status = panel ? ratingStatus(panel.ratings) : null;
  const current = status?.current ?? null;

  return (
    <div role="group" aria-label={`Rating of ${riskTitle}`} className="mt-2 flex flex-col gap-2 border-t border-rg-line pt-2 text-sm">
      {!alwaysOpen && (
        <Button variant="outline" aria-expanded={open} onClick={toggle}>
          {open ? "Hide rating" : "Rating"}
        </Button>
      )}
      {open && loading && <p className="text-xs text-rg-muted">Loading…</p>}
      {open && loadError && (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-rg-danger">
            {loadError}
          </p>
          <Button variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}
      {open && panel && (
        <>
          <p className="text-xs text-rg-muted">
            {current
              ? `Inherent ${ratingScore(current.inherentLikelihood, current.inherentImpact)}, residual ${ratingScore(current.residualLikelihood!, current.residualImpact!)} (rubric version ${current.rubric.version})`
              : status?.state === "not-rated"
                ? "Not rated: no complete rating yet"
                : "Legacy assessment: not yet rated against the rubric"}
            {current && status?.inProgress && " · a newer rating is in progress"}
          </p>
          {panel.appetite?.breach && (
            <p role="status" className="text-xs font-medium text-rg-danger">
              Above appetite: residual {panel.appetite.breach.score}, appetite {panel.appetite.breach.threshold}
            </p>
          )}
          {panel.ratings.length > 0 && (
            <ul aria-label="Rating history" className="flex flex-col gap-1 text-xs text-rg-muted">
              {panel.ratings.map((rating) => (
                <li key={rating.id}>
                  {new Date(rating.ratedAt).toISOString().slice(0, 16).replace("T", " ")} · {rating.actor?.name ?? "Unknown"} · rubric v{rating.rubric.version} · inherent{" "}
                  {rating.inherentLikelihood}×{rating.inherentImpact}={ratingScore(rating.inherentLikelihood, rating.inherentImpact)}
                  {rating.residualLikelihood !== null && rating.residualImpact !== null
                    ? `, residual ${rating.residualLikelihood}×${rating.residualImpact}=${ratingScore(rating.residualLikelihood!, rating.residualImpact!)}`
                    : ", no residual yet"}
                  {rating.treatment && `, ${RISK_TREATMENT_LABEL[rating.treatment]} on ${day(rating.treatmentDecidedOn)}`}
                  {rating.controls.length > 0 && `, Controls: ${rating.controls.map((c) => c.controlCode).join(", ")}`}
                </li>
              ))}
            </ul>
          )}
          {canRate && panel.rubric && <RatingForm key={panel.ratings[0]?.id ?? "none"} ratingsUrl={ratingsUrl} panel={panel} onSaved={() => {
            void load();
            onRated?.();
          }} />}
        </>
      )}
    </div>
  );
}

function RatingForm({ ratingsUrl, panel, onSaved }: { ratingsUrl: string; panel: Panel; onSaved: () => void }) {
  const levels = panel.rubric?.levels ?? [];
  const [inherentL, setInherentL] = useState(3);
  const [inherentI, setInherentI] = useState(3);
  const [residualL, setResidualL] = useState(3);
  const [residualI, setResidualI] = useState(3);
  const [treatment, setTreatment] = useState<RiskTreatmentValue>("MITIGATE");
  const [decidedOn, setDecidedOn] = useState(new Date().toISOString().slice(0, 10));
  const [controlIds, setControlIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const scale = (axis: RubricLevel["axis"], name: string, value: number, set: (n: number) => void) => (
    <label className="flex flex-col gap-1">
      <span>{name}</span>
      <select aria-label={name} value={value} onChange={(event) => set(Number(event.target.value))}>
        {levels
          .filter((l) => l.axis === axis)
          .map((l) => (
            <option key={l.level} value={l.level}>
              {l.level} · {l.label}
            </option>
          ))}
      </select>
    </label>
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(ratingsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inherentLikelihood: inherentL,
          inherentImpact: inherentI,
          residualLikelihood: residualL,
          residualImpact: residualI,
          treatment,
          treatmentDecidedOn: decidedOn,
          controlIds,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error ?? "Failed to save the rating");
        return;
      }
      onSaved();
    } catch {
      setError("Failed to save the rating");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Rate this Risk" className="flex flex-col gap-2">
      {error && (
        <p role="alert" className="text-rg-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {scale("LIKELIHOOD", "Inherent likelihood", inherentL, setInherentL)}
        {scale("IMPACT", "Inherent impact", inherentI, setInherentI)}
        {scale("LIKELIHOOD", "Residual likelihood", residualL, setResidualL)}
        {scale("IMPACT", "Residual impact", residualI, setResidualI)}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend>Mitigating Controls</legend>
        {panel.controlOptions.length === 0 && <span className="text-xs text-rg-muted">No Controls to pick from.</span>}
        {panel.controlOptions.map((control) => (
          <label key={control.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={controlIds.includes(control.id)}
              onChange={(event) => setControlIds((ids) => (event.target.checked ? [...ids, control.id] : ids.filter((id) => id !== control.id)))}
            />
            {control.code} {control.title}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1">
          <span>Treatment decision</span>
          <select aria-label="Treatment decision" value={treatment} onChange={(event) => setTreatment(event.target.value as RiskTreatmentValue)}>
            {RISK_TREATMENTS.map((t) => (
              <option key={t} value={t}>
                {RISK_TREATMENT_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span>Decided on</span>
          <input type="date" aria-label="Decided on" value={decidedOn} onChange={(event) => setDecidedOn(event.target.value)} required />
        </label>
      </div>
      <Button type="submit" variant="primary" disabled={saving}>
        Save rating
      </Button>
    </form>
  );
}
