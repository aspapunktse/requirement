"use client";

/**
 * The 5x5 heat map of the rubric (#636, proposal A): likelihood down the side (5 at the top), impact along the bottom, one cell per
 * score with the number of Risks rated there. A cell above the Risk appetite is hatched and outlined as well as tinted, so colour is
 * never the only signal. Risks that aren't rated aren't on the map. A cell is a toggle: `selected` is `"likelihood,impact"` or null.
 */
export type HeatCells = Record<string, number>;

export const heatKey = (likelihood: number, impact: number) => `${likelihood},${impact}`;

const LEVELS = [1, 2, 3, 4, 5] as const;

/** A cell is `over` the appetite, `near` it (within 4 below) or `ok`. */
export const heatTone = (score: number, threshold: number) => (score > threshold ? "over" : score > threshold - 4 ? "near" : "ok");

export function RiskHeatMap({
  cells,
  threshold,
  likelihoodLabels,
  impactLabels,
  selected,
  onSelect,
}: {
  cells: HeatCells;
  threshold: number;
  likelihoodLabels: string[];
  impactLabels: string[];
  selected: string | null;
  onSelect: (key: string | null) => void;
}) {
  return (
    <div className="rr-heatwrap">
      <div className="rr-heat" role="group" aria-label="Likelihood by impact">
        {[...LEVELS].reverse().map((likelihood) => (
          <div key={likelihood} className="rr-heat-row">
            <div className="rr-ax">
              {likelihood}
              <small>{likelihoodLabels[likelihood - 1] ?? ""}</small>
            </div>
            {LEVELS.map((impact) => {
              const key = heatKey(likelihood, impact);
              const score = likelihood * impact;
              const count = cells[key] ?? 0;
              const tone = heatTone(score, threshold);
              return (
                <button
                  key={key}
                  type="button"
                  className={`rr-hc ${tone}`}
                  aria-pressed={selected === key}
                  aria-label={`Likelihood ${likelihood}, impact ${impact}, score ${score}, ${count} ${count === 1 ? "Risk" : "Risks"}${tone === "over" ? ", above the appetite" : ""}`}
                  onClick={() => onSelect(selected === key ? null : key)}
                >
                  <span className="rr-hc-n">{count || ""}</span>
                  <span className="rr-hc-s">{score}</span>
                </button>
              );
            })}
          </div>
        ))}
        <div className="rr-heat-row">
          <div className="rr-ax" />
          {LEVELS.map((impact) => (
            <div key={impact} className="rr-ax x">
              {impact}
              <small>{impactLabels[impact - 1] ?? ""}</small>
            </div>
          ))}
        </div>
      </div>
      <p className="rr-key">
        <span className="rr-k over" /> above the appetite (score over {threshold}) <span className="rr-k near" /> within 4 of it <span className="rr-k ok" /> well within · Rows are likelihood, columns are impact
      </p>
    </div>
  );
}
