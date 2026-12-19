import type { PolicyHistoryView } from "@/lib/organization-policies";
import { formatDay } from "@/lib/format";

/**
 * One timeline per policy (#613): history rows, publications, how many readers acknowledged each version, and reviews, newest first,
 * each with who and when. A line that counts acknowledgements opens to the names only when the payload carries them, which it does
 * for the owner, Compliance Managers and Admins; the timeline itself is theirs only.
 */
export function PolicyHistory({ entries }: { entries: PolicyHistoryView[] }) {
  if (entries.length === 0) return <p className="muted">Nothing has happened yet.</p>;
  return (
    <ol className="pl-tl" aria-label="History">
      {entries.map((entry) => (
        <li key={entry.id} data-kind={entry.kind}>
          <span className="muted">{formatDay(entry.createdAt)}</span> · <b>{entry.actorName}</b>
          {entry.versionLabel && <span className="pl-tag">v{entry.versionLabel}</span>}
          <div className="pl-wide">{entry.detail}</div>
          {entry.acknowledgements && entry.acknowledgements.people.length > 0 && (
            <details>
              <summary>Who ({entry.acknowledgements.count})</summary>
              <ul className="pl-list">
                {entry.acknowledgements.people.map((person) => (
                  <li key={`${person.name}${person.acknowledgedAt}`}>
                    {person.name} <span className="muted">· {formatDay(person.acknowledgedAt)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}
