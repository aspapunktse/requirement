"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { BusinessUnitRollup, RiskAppetiteRollup as Rollup, RiskCounts } from "@/lib/risk-appetite-rollup";

type Result = { key: string; rollup?: Rollup; error?: string };

/** The cards' shared figures: Risks above the appetite, rated, not rated. A stacked bar repeats them, and the words carry the meaning. */
function Figures({ counts }: { counts: RiskCounts }) {
  const total = counts.rated + counts.notRated;
  const within = counts.rated - counts.inBreach;
  const pct = (n: number) => `${total === 0 ? 0 : (n / total) * 100}%`;
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dd className={`text-xl font-semibold ${counts.inBreach > 0 ? "text-rg-danger" : ""}`}>{counts.inBreach}</dd>
          <dt className="text-xs text-rg-muted">above appetite</dt>
        </div>
        <div>
          <dd className="text-xl font-semibold">{counts.rated}</dd>
          <dt className="text-xs text-rg-muted">rated</dt>
        </div>
        <div>
          <dd className="text-xl font-semibold">{counts.notRated}</dd>
          <dt className="text-xs text-rg-muted">not rated</dt>
        </div>
      </dl>
      <div
        role="img"
        aria-label={`${within} within appetite, ${counts.notRated} not rated, ${counts.inBreach} above appetite`}
        className="flex h-2 overflow-hidden rounded-full bg-rg-paper"
      >
        <i className="bg-rg-success" style={{ width: pct(within) }} />
        <i className="bg-rg-line" style={{ width: pct(counts.notRated) }} />
        <i className="bg-rg-danger" style={{ width: pct(counts.inBreach) }} />
      </div>
    </>
  );
}

function UnitCard({ unit }: { unit: BusinessUnitRollup }) {
  return (
    <li className={`flex flex-col gap-2 rounded border p-3 ${unit.inBreach > 0 ? "border-rg-danger" : "border-rg-line"}`} aria-label={`Business Unit ${unit.name}`}>
      <h3 className="font-medium">{unit.name}</h3>
      <Figures counts={unit} />
      <p className="text-xs text-rg-muted">
        {unit.systems.length} {unit.systems.length === 1 ? "System" : "Systems"}
      </p>
      {unit.systems.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-rg-muted">Systems</summary>
          <table className="mt-1 w-full [overflow-wrap:anywhere]">
            <thead>
              <tr className="text-left text-rg-muted">
                <th>System</th>
                <th>Above</th>
                <th>Rated</th>
                <th>Not rated</th>
              </tr>
            </thead>
            <tbody>
              {unit.systems.map((system) => (
                <tr key={system.id}>
                  <td>
                    <Link href={`/systems/${system.id}`} className="underline">
                      {system.name}
                    </Link>
                  </td>
                  <td>{system.inBreach}</td>
                  <td>{system.rated}</td>
                  <td>{system.notRated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </li>
  );
}

/**
 * The Risk appetite roll-up on the Business Risk Owner dashboard (#636, designs A and C of #633): a card per Business Unit of the
 * portfolio with its open Risks above the appetite, rated and not rated, summed over its Systems. A Business Risk Owner assigned a
 * Business Area (an Admin always) can switch to that area: a card per Business Unit in it and a total over its Systems, each counted
 * once. Reads `/api/business-risk-owner/risk-appetite`, which scopes everything to the reader's portfolio; `businessUnitId` narrows the
 * Business Unit view to the unit picked in the dashboard's filter.
 */
export function RiskAppetiteRollup({ businessUnitId = "" }: { businessUnitId?: string }) {
  // null is the Business Unit view; an id is that Business Area.
  const [areaId, setAreaId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [areas, setAreas] = useState<{ id: string; name: string }[]>([]);
  const key = areaId ?? "";

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/business-risk-owner/risk-appetite${areaId ? `?businessAreaId=${encodeURIComponent(areaId)}` : ""}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error);
        const rollup = (await response.json()) as Rollup;
        if (cancelled) return;
        setAreas(rollup.businessAreas);
        setResult({ key, rollup });
      })
      .catch((error: Error) => {
        if (!cancelled) setResult({ key, error: error.message || "Failed to load the Risk appetite figures" });
      });
    return () => {
      cancelled = true;
    };
  }, [areaId, key, attempt]);

  const loading = result === null || result.key !== key;
  const rollup = !loading ? result.rollup : undefined;
  const units = rollup?.businessUnits.filter((unit) => !businessUnitId || unit.id === businessUnitId) ?? [];

  return (
    <section className="hc-card" aria-labelledby="ra-rollup-h">
      <div className="hc-card-h">
        <h2 id="ra-rollup-h">Risk appetite</h2>
      </div>
      <div className="hc-card-b">
        {areas.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-2" role="group" aria-label="Roll-up level">
            <Button variant="outline" aria-pressed={areaId === null} onClick={() => setAreaId(null)}>
              Business Units
            </Button>
            <Button variant="outline" aria-pressed={areaId !== null} onClick={() => setAreaId(areaId ?? areas[0].id)}>
              Business Area
            </Button>
            {areaId !== null && areas.length > 1 && (
              <select aria-label="Business Area" className="rounded border border-rg-control p-2 text-sm" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
                {areas.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        {loading ? (
          <p className="text-sm text-rg-muted">Loading…</p>
        ) : result.error ? (
          <div className="flex items-center gap-2">
            <p role="alert" className="text-sm text-rg-danger">
              {result.error}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setResult(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          </div>
        ) : rollup ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-rg-muted">
              Risk appetite {rollup.threshold} of 25: an open Risk whose residual score is above it is above appetite. Counts are open Risks on the
              Systems of each Business Unit; not rated includes Legacy assessments.
            </p>
            {rollup.area ? (
              <>
                <div className="rounded border border-rg-line p-3" aria-label={`Business Area ${rollup.area.name} total`}>
                  <h3 className="font-medium">{rollup.area.name}: total</h3>
                  <Figures counts={rollup.area.total} />
                  <p className="text-xs text-rg-muted">
                    {rollup.area.total.systemCount} {rollup.area.total.systemCount === 1 ? "System" : "Systems"}. The total counts each System once, so it can be less than
                    the sum of the Business Units below.
                  </p>
                </div>
                {rollup.area.units.length === 0 ? (
                  <p className="text-sm text-rg-muted">This Business Area has no Business Units yet.</p>
                ) : (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {rollup.area.units.map((unit) => (
                      <UnitCard key={unit.id} unit={unit} />
                    ))}
                  </ul>
                )}
              </>
            ) : units.length === 0 ? (
              <p className="text-sm text-rg-muted">No Business Units in your portfolio.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {units.map((unit) => (
                  <UnitCard key={unit.id} unit={unit} />
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
