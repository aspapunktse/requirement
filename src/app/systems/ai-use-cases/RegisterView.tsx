import Link from "next/link";
import { RISK_TIERS, RISK_TIER_LABELS, type RiskTierValue } from "@/lib/ai-use-case-rules";
import { laneCounts, lanesFor, LANES, registerHref, type Lane } from "@/lib/ai-use-case-register-rules";
import type { UseCaseListItem } from "@/lib/ai-use-cases";
import { TierChip } from "./chips";

/**
 * The register (#656, design proposal A): stat cards and a risk-tier filter, the use cases in lanes by review state, and the
 * selected one beside them (`detail`). The filters and the selection are in the address.
 */
export function RegisterView({
  items,
  canRegister,
  state,
  tier,
  selected,
  detail,
}: {
  items: UseCaseListItem[];
  canRegister: boolean;
  state: Lane | null;
  tier: RiskTierValue | null;
  selected: string | null;
  detail: React.ReactNode;
}) {
  const scoped = tier ? items.filter((item) => item.riskTier === tier) : items;
  const counts = laneCounts(scoped);
  const active = LANES.find((lane) => lane.key === state);

  return (
    <div className="ai-stack">
      <section className="hc-stats" aria-label="Filter the register by review state">
        {LANES.map((lane) => (
          <Link
            key={lane.key}
            href={registerHref({ state: state === lane.key ? null : lane.key, tier, selected })}
            scroll={false}
            aria-current={state === lane.key ? "true" : undefined}
            className={`hc-card hc-stat ${lane.tone}`}
          >
            <span className="k">
              {lane.title}
              <em aria-hidden="true">{state === lane.key ? "On ✕" : "Filter →"}</em>
            </span>
            <span className="v">{counts[lane.key]}</span>
            <span className="k">{lane.note}</span>
          </Link>
        ))}
      </section>

      <nav className="ai-seg" aria-label="Filter by risk tier">
        <Link href={registerHref({ state, selected })} scroll={false} aria-current={tier === null ? "true" : undefined}>
          All tiers
        </Link>
        {RISK_TIERS.map((entry) => (
          <Link key={entry} href={registerHref({ state, tier: entry, selected })} scroll={false} aria-current={tier === entry ? "true" : undefined}>
            {RISK_TIER_LABELS[entry]}
          </Link>
        ))}
      </nav>

      <div className="ai-main">
        <section className="hc-card" aria-labelledby="ai-register-h">
          <div className="hc-card-h">
            <h2 id="ai-register-h">Register</h2>
            <p>
              {active ? `Filtered: ${active.title}` : "Every use case"}
              {tier ? ` · ${RISK_TIER_LABELS[tier]}` : ""}
            </p>
            {canRegister && (
              <Link href="/systems/ai-use-cases/new" className="hc-btn primary">
                Register a use case
              </Link>
            )}
          </div>
          {items.length === 0 ? (
            <p className="ai-empty">No AI use cases you can read.</p>
          ) : (
            lanesFor(scoped, state).map((lane) => (
              <section key={lane.key} aria-label={lane.title}>
                <h3 className="hc-lane-h">
                  <i className={`ai-dot lane-${lane.key}`} />
                  {lane.title}
                  <small>{lane.items.length}</small>
                </h3>
                {lane.items.length === 0 ? (
                  <p className="ai-empty">Nothing here.</p>
                ) : (
                  <ul className="ai-rows">
                    {lane.items.map((item) => (
                      <li key={item.id}>
                        <Link href={registerHref({ state, tier, selected: item.id })} scroll={false} aria-current={item.id === selected ? "true" : undefined}>
                          <span className="ai-row-t">
                            <b>{item.name}</b>
                            <small>
                              {item.systemName} · {item.ownerName}
                            </small>
                          </span>
                          <span className="ai-row-side">
                            <TierChip tier={item.riskTier} />
                            {item.canDecide && <small className="you">You can decide</small>}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))
          )}
        </section>

        <aside className="hc-card ai-panel" aria-label="Selected AI use case">
          <div className="hc-card-b">{detail}</div>
        </aside>
      </div>
    </div>
  );
}
