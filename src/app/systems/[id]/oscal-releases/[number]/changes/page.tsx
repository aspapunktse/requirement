import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getVisibleSystem } from "@/lib/system-visibility";
import { loadReleaseChanges } from "@/lib/oscal/release-changes";
import { humanize, type Change, type SectionName } from "@/lib/oscal/release-compare";
import { TRIGGER_LABEL } from "@/lib/oscal/release-labels";
import { formatDay } from "../../../system-page-logic";
import { PrintButton } from "./PrintButton";
import "@/app/home/home.css";
import "../../../system-cockpit.css";
import "./release-changes.css";
import { accessState } from "@/components/access/access-state";

const SECTIONS: { name: SectionName; title: string; intro: string }[] = [
  { name: "scope", title: "Scope", intro: "Controls added to or removed from the System's Profile" },
  { name: "implementation", title: "Implementation", intro: "Effective status, who carries each Control, and its description, with the status changes recorded between the releases" },
  { name: "evidence", title: "Evidence", intro: "Evidence added or removed, or changed by file hash or expiry" },
  { name: "assessment", title: "Assessment", intro: "New assessment results and findings that changed state" },
  { name: "remediation", title: "Remediation", intro: "Plan of Action and Milestones: items opened or closed, deadlines moved, milestones completed, with the Risk's status changes" },
];
const KIND_LABEL = { added: "Added", removed: "Removed", changed: "Changed" } as const;
const positive = (raw: string | undefined) => (raw !== undefined && /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null);

function Row({ change }: { change: Change }) {
  return (
    <tr>
      <td>{change.label}</td>
      <td>
        <span className={`rc-kind ${change.kind}`}>{KIND_LABEL[change.kind]}</span>
      </td>
      <td>
        <ul className="rc-details">
          {change.details.map((d, i) => (
            <li key={i}>
              {d.text}
              {(d.from !== undefined || d.to !== undefined) && (
                <>
                  {": "}
                  {d.from !== undefined && d.from !== null && <span className="rc-from rc-text">{d.from || "(empty)"}</span>}
                  {d.from !== undefined && d.to !== undefined && <span className="rc-arrow">→</span>}
                  {d.to !== undefined && d.to !== null && <span className="rc-to rc-text">{d.to || "(empty)"}</span>}
                </>
              )}
            </li>
          ))}
        </ul>
      </td>
      <td>
        {change.history.length === 0 ? (
          <span className="muted">None recorded</span>
        ) : (
          <ul className="rc-history">
            {change.history.map((h, i) => (
              <li key={i}>
                {h.from ? `${humanize(h.from)} → ${humanize(h.to)}` : `Created as ${humanize(h.to)}`}, {h.by ?? "by the system"}, {formatDay(h.at)}
              </li>
            ))}
          </ul>
        )}
      </td>
    </tr>
  );
}

/**
 * What changed between two stored OSCAL Releases of a System (#467), at `/systems/<id>/oscal-releases/<number>/changes`. This
 * release is compared with the one before it, or with the one `?against=<number>` names. Read from the two stored releases and the
 * System's status history, never the live System. The same access as the release page: an unknown or invisible System, a number the
 * System doesn't have, or an `against` it doesn't have, is not found (404). The page prints as a plain document.
 */
export default async function OscalReleaseChangesPage({ params, searchParams }: PageProps<"/systems/[id]/oscal-releases/[number]/changes">) {
  const { id, number: raw } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "oscal-release", state: "no-user" });

  const system = await getVisibleSystem(user, id);
  if (!system) notFound();
  const number = positive(raw);
  if (number === null) notFound();
  const query = (await searchParams).against;
  const againstRaw = Array.isArray(query) ? query[0] : query;
  const against = againstRaw === undefined ? null : positive(againstRaw);
  if (againstRaw !== undefined && against === null) notFound();
  const changes = await loadReleaseChanges(id, number, against);
  if (!changes) notFound();
  const { releases, pair, comparison } = changes;
  const others = releases.filter((r) => r.number !== number);
  const selected = pair ? (pair.from.number === number ? pair.to.number : pair.from.number) : null;

  return (
    <div className="hc rc-doc">
      <p className="rc-screen-only">
        <Link className="sc-link" href={`/systems/${id}/oscal-releases/${number}`}>
          ← Release {number} of {system.name}
        </Link>
      </p>
      <section className="hc-card" aria-labelledby="rc-h">
        <div className="hc-card-h">
          <h1 id="rc-h">
            {pair ? `Changes from Release ${pair.from.number} to Release ${pair.to.number}` : `Changes in Release ${number}`} of {system.name}
          </h1>
          {pair && <PrintButton />}
        </div>
        <div className="hc-card-b">
          {pair && (
            <dl className="sc-dl">
              <dt>Release {pair.from.number}</dt>
              <dd>
                {formatDay(pair.from.createdAt.toISOString())}, {TRIGGER_LABEL[pair.from.trigger as keyof typeof TRIGGER_LABEL] ?? pair.from.trigger}
              </dd>
              <dt>Release {pair.to.number}</dt>
              <dd>
                {formatDay(pair.to.createdAt.toISOString())}, {TRIGGER_LABEL[pair.to.trigger as keyof typeof TRIGGER_LABEL] ?? pair.to.trigger}
              </dd>
            </dl>
          )}
          <p className="muted">Read from the two stored releases and the status history between them, not from the System as it is now.</p>
          {others.length > 0 ? (
            <form className="rc-picker rc-screen-only" method="get">
              <label>
                Compare Release {number} with{" "}
                <select name="against" defaultValue={selected ?? ""}>
                  {selected === null && (
                    <option value="" disabled>
                      Choose a release
                    </option>
                  )}
                  {others.map((r) => (
                    <option key={r.number} value={r.number}>
                      Release {r.number} ({formatDay(r.createdAt.toISOString())})
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="hc-btn">
                Compare
              </button>
            </form>
          ) : (
            <p className="hc-empty">This is the System&apos;s only release, so there is nothing to compare it with.</p>
          )}
          {pair === null && others.length > 0 && <p className="hc-empty">Release {number} is the first release. Choose a later one to compare it with.</p>}
          {comparison && (
            <ul className="rc-sections rc-screen-only" aria-label="Sections">
              {SECTIONS.map((s) => (
                <li key={s.name}>
                  <a href={`#rc-${s.name}`}>
                    {s.title} <b>{comparison.sections[s.name].length}</b>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {comparison && comparison.total === 0 && <p role="status">No changes between Release {comparison.from} and Release {comparison.to}.</p>}
        </div>
      </section>

      {comparison &&
        SECTIONS.map((s) => {
          const items = comparison.sections[s.name];
          return (
            <section key={s.name} className="hc-card" id={`rc-${s.name}`} aria-labelledby={`rc-${s.name}-h`}>
              <div className="hc-card-h">
                <h2 id={`rc-${s.name}-h`}>{s.title}</h2>
                <p>{s.intro}</p>
              </div>
              <div className="hc-card-b sc-tablewrap">
                {items.length === 0 ? (
                  <p className="hc-empty">No changes.</p>
                ) : (
                  <table className="sc-rt">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Change</th>
                        <th>Details</th>
                        <th>Status history</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((c) => (
                        <Row key={c.key} change={c} />
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          );
        })}
    </div>
  );
}
