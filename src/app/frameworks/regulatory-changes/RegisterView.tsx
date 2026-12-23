import Link from "next/link";
import { countChanges, FILTERS, lanesFor, registerHref, type ChangeFilter } from "@/lib/regulatory-change-register-rules";
import type { RegulatoryChangeListItem } from "@/lib/regulatory-changes";
import { StateChip, dueText } from "./StateChip";

const STAT_TONES: Record<ChangeFilter, string> = { overdue: "danger", decision: "warn", publication: "warn" };

/**
 * The register (#632, design proposal A): stat cards that filter, the changes in lanes, and the selected one beside them (`detail`).
 * The filter, the Framework or owner it is narrowed to and the selection are all in the address.
 */
export function RegisterView({
  items,
  canCreate,
  filter,
  framework,
  owner,
  selected,
  detail,
}: {
  items: RegulatoryChangeListItem[];
  canCreate: boolean;
  filter: ChangeFilter | null;
  framework: string | null;
  owner: string | null;
  selected: string | null;
  detail: React.ReactNode;
}) {
  const scoped = items.filter((item) => (!framework || item.frameworkId === framework) && (!owner || item.ownerId === owner));
  const counts = countChanges(scoped);
  const lanes = lanesFor(scoped, filter);
  const active = FILTERS.find((entry) => entry.key === filter);
  const scopeName = [framework && scoped[0]?.frameworkLabel, owner && scoped[0]?.ownerName].filter(Boolean).join(", ");

  return (
    <div className="rc-stack">
      <section className="hc-stats" aria-label="Filter the register">
        {FILTERS.map((entry) => (
          <Link
            key={entry.key}
            href={registerHref({ filter: filter === entry.key ? null : entry.key, framework, owner, selected })}
            scroll={false}
            aria-current={filter === entry.key ? "true" : undefined}
            className={`hc-card hc-stat ${counts[entry.key] > 0 ? STAT_TONES[entry.key] : ""}`}
          >
            <span className="k">
              {entry.title}
              <em aria-hidden="true">{filter === entry.key ? "On ✕" : "Filter →"}</em>
            </span>
            <span className="v">{counts[entry.key]}</span>
            <span className="k">{entry.note}</span>
          </Link>
        ))}
      </section>

      <div className="rc-main">
        <section className="hc-card" aria-labelledby="rc-register-h">
          <div className="hc-card-h">
            <h2 id="rc-register-h">Register</h2>
            <p>{active ? `Filtered: ${active.title}` : "Every change"}</p>
            {canCreate && (
              <Link href="/frameworks/regulatory-changes/new" className="hc-btn primary">
                Record a change
              </Link>
            )}
          </div>
          {(framework || owner) && (
            <p className="rc-scope">
              Only {scopeName || "a selection with nothing you can see"}. <Link href={registerHref({ filter, selected })}>Show all</Link>
            </p>
          )}
          {items.length === 0 ? (
            <p className="rc-empty">No Regulatory Changes to show.</p>
          ) : (
            lanes.map((lane) => (
              <section key={lane.key} aria-label={lane.title}>
                <h3 className="hc-lane-h">
                  <i className={`rc-dot ${lane.key}`} />
                  {lane.title}
                  <small>{lane.items.length}</small>
                </h3>
                {lane.items.length === 0 ? (
                  <p className="rc-empty">Nothing here.</p>
                ) : (
                  <ul className="rc-rows">
                    {lane.items.map((item) => (
                      <li key={item.id}>
                        <Link href={registerHref({ filter, framework, owner, selected: item.id })} scroll={false} aria-current={item.id === selected ? "true" : undefined}>
                          <span className="rc-row-t">
                            <b>{item.title}</b>
                            <small>
                              {item.frameworkLabel} · owner {item.ownerName}
                            </small>
                          </span>
                          <span className="rc-row-side">
                            <StateChip change={item} />
                            <small className={item.overdue ? "late" : undefined}>{dueText(item)}</small>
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

        <aside className="hc-card rc-panel" aria-label="Selected Regulatory Change">
          <div className="hc-card-b">{detail}</div>
        </aside>
      </div>
    </div>
  );
}
