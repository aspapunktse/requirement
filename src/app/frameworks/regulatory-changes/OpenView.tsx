import Link from "next/link";
import { openCountsBy, registerHref, type OpenGroup } from "@/lib/regulatory-change-register-rules";
import type { RegulatoryChangeListItem } from "@/lib/regulatory-changes";

/** The open changes counted per Framework and per change owner (#632). A row opens the register narrowed to it. */
export function OpenView({ items, frameworkOwners }: { items: RegulatoryChangeListItem[]; frameworkOwners: Record<string, string> }) {
  return (
    <div className="rc-cols">
      <Counts
        title="Open per Framework"
        heading="Framework"
        groups={openCountsBy(items, "framework")}
        href={(id) => registerHref({ framework: id })}
        note={(id) => `Framework Owner: ${frameworkOwners[id] ?? "none shown"}`}
      />
      <Counts title="Open per owner" heading="Owner" groups={openCountsBy(items, "owner")} href={(id) => registerHref({ owner: id })} />
    </div>
  );
}

function Counts({
  title,
  heading,
  groups,
  href,
  note,
}: {
  title: string;
  heading: string;
  groups: OpenGroup[];
  href: (id: string) => string;
  note?: (id: string) => string;
}) {
  return (
    <section className="hc-card" aria-label={title}>
      <div className="hc-card-h">
        <h2>{title}</h2>
        <p>Open a row to see its changes</p>
      </div>
      {groups.length === 0 ? (
        <p className="rc-empty">Nothing is open.</p>
      ) : (
        <div className="rc-scroll">
          <table className="rc-table" aria-label={title}>
            <thead>
              <tr>
                <th>{heading}</th>
                <th>Needs decision</th>
                <th>Waiting</th>
                <th>Overdue</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id}>
                  <td>
                    <Link href={href(group.id)}>{group.name}</Link>
                    {note && <small>{note(group.id)}</small>}
                  </td>
                  <td>{group.decision}</td>
                  <td>{group.publication}</td>
                  <td className={group.overdue > 0 ? "late" : undefined}>{group.overdue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
