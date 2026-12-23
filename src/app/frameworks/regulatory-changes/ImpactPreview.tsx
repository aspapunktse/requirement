import Link from "next/link";
import type { VersionImpact } from "@/lib/regulatory-change-impact";

type Kind = "added" | "removed" | "revised";
const KINDS: Record<Kind, { word: string; symbol: string; className: string }> = {
  added: { word: "Added", symbol: "+", className: "add" },
  removed: { word: "Removed", symbol: "−", className: "rem" },
  revised: { word: "Revised", symbol: "~", className: "rev" },
};

type Row = { key: string; what: "Requirement" | "Control Mapping"; kind: Kind; reference: string; detail: React.ReactNode };

function diffRows({ requirements, mappings }: VersionImpact["comparison"]): Row[] {
  const requirement = (kind: Kind, code: string, detail: React.ReactNode): Row => ({ key: `r:${kind}:${code}`, what: "Requirement", kind, reference: code, detail });
  const mapping = (kind: Kind, m: (typeof mappings.added | typeof mappings.revised)[number], detail: React.ReactNode): Row => ({
    key: `m:${kind}:${m.requirementCode}:${m.control.id}`,
    what: "Control Mapping",
    kind,
    reference: `${m.requirementCode} → ${m.control.code}`,
    detail,
  });
  const coverage = (value: "FULL" | "PARTIAL") => (value === "FULL" ? "Full" : "Partial");
  return [
    ...requirements.added.map((r) => requirement("added", r.code, r.title)),
    ...requirements.removed.map((r) => requirement("removed", r.code, r.title)),
    ...requirements.revised.map((r) =>
      requirement(
        "revised",
        r.code,
        <>
          {r.after.title}
          {r.changed.map((field) => (
            <span key={field} className="rc-was">
              {field}: was “{r.before[field]}”, now “{r.after[field]}”
            </span>
          ))}
        </>,
      ),
    ),
    ...mappings.added.map((m) => mapping("added", m, `${m.control.title} (${coverage(m.coverage)})`)),
    ...mappings.removed.map((m) => mapping("removed", m, `${m.control.title} (${coverage(m.coverage)})`)),
    ...mappings.revised.map((m) =>
      mapping(
        "revised",
        m,
        <>
          {m.control.title}
          {m.changed.map((field) => (
            <span key={field} className="rc-was">
              {field}: was “{m.before[field]}”, now “{m.after[field]}”
            </span>
          ))}
        </>,
      ),
    ),
  ];
}

/** How many differences and how many things reached, among what the viewer may see. */
export function impactTotals({ comparison, impact }: VersionImpact) {
  const count = (group: { added: unknown[]; removed: unknown[]; revised: unknown[] }) => group.added.length + group.removed.length + group.revised.length;
  return {
    differences: count(comparison.requirements) + count(comparison.mappings),
    affected:
      impact.controls.length +
      impact.systems.linked.length +
      impact.systems.currentOnly.length +
      impact.boundaries.linked.length +
      impact.boundaries.currentOnly.length +
      impact.reviewGroups.length,
  };
}

function Counts({ label, group }: { label: string; group: { added: unknown[]; removed: unknown[]; revised: unknown[] } }) {
  return (
    <div className="rc-cell">
      <b>{label}</b>
      <span>
        {(Object.keys(KINDS) as Kind[]).map((kind) => (
          <i key={kind} className={`rc-d ${KINDS[kind].className}`}>
            <span aria-hidden="true">{KINDS[kind].symbol}</span>
            {group[kind].length}
            <span className="sr-only"> {KINDS[kind].word.toLowerCase()}</span>
          </i>
        ))}
      </span>
    </div>
  );
}

type Item = { key: string; node: React.ReactNode };

function Reach({ title, groups, hidden }: { title: string; groups: { label?: string; items: Item[] }[]; hidden?: string | false }) {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  return (
    <div className="rc-reach">
      <h4>
        {title} <small>{total}</small>
      </h4>
      {total === 0 && <p className="rc-muted">None.</p>}
      {groups.map(
        (group, index) =>
          group.items.length > 0 && (
            <div key={group.label ?? index}>
              {group.label && <p className="rc-muted">{group.label}</p>}
              <ul>
                {group.items.map((item) => (
                  <li key={item.key}>{item.node}</li>
                ))}
              </ul>
            </div>
          ),
      )}
      {hidden && <p className="rc-muted">{hidden}</p>}
    </div>
  );
}

/** The comparison and impact preview of two versions (#631, #632): counts, the differences, and what they reach. */
export function ImpactPreview({ preview, reachTitle = "Reaches" }: { preview: VersionImpact; reachTitle?: string }) {
  const { comparison, impact, current, linked } = preview;
  const rows = diffRows(comparison);
  const named = (items: { id: string; name: string }[], base: string) => items.map((item) => ({ key: item.id, node: <Link href={`${base}/${item.id}`}>{item.name}</Link> }));

  return (
    <div className="rc-stack">
      <div className="rc-counts">
        <Counts label="Requirements" group={comparison.requirements} />
        <Counts label="Control Mappings" group={comparison.mappings} />
        <div className="rc-cell">
          <b>Compared</b>
          <span>
            {current.label} → {linked.label}
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rc-muted">No differences you can see between the two versions.</p>
      ) : (
        <div className="rc-scroll">
          <table className="rc-table" aria-label="Differences">
            <thead>
              <tr>
                <th>What</th>
                <th>Change</th>
                <th>Reference</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>{row.what}</td>
                  <td>
                    <i className={`rc-d ${KINDS[row.kind].className}`}>{KINDS[row.kind].word}</i>
                  </td>
                  <td>
                    <b>{row.reference}</b>
                  </td>
                  <td>{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h3 className="rc-sh">{reachTitle}</h3>
      <div className="rc-reaches">
        <Reach
          title="Controls"
          groups={[{ items: impact.controls.map((c) => ({ key: c.id, node: `${c.code} ${c.title}` })) }]}
          hidden={impact.controlsHidden && "Some Controls you can't see are left out."}
        />
        <Reach
          title="Systems"
          groups={[
            { label: "With the new version in scope (publishing recomputes them)", items: named(impact.systems.linked, "/systems") },
            { label: "With only the current version in scope", items: named(impact.systems.currentOnly, "/systems") },
          ]}
          hidden={impact.systemsHidden && "Some Systems you can't see are left out."}
        />
        <Reach
          title="Compliance Boundaries"
          groups={[
            { label: "With the new version", items: named(impact.boundaries.linked, "/compliance-boundaries") },
            { label: "With only the current version", items: named(impact.boundaries.currentOnly, "/compliance-boundaries") },
          ]}
        />
        <Reach
          title="Review Groups"
          groups={[
            {
              items: impact.reviewGroups.map((g) => ({ key: g.id, node: `${g.name} (${g.current && g.linked ? "both versions" : g.current ? "current version" : "new version"})` })),
            },
          ]}
        />
      </div>
    </div>
  );
}
