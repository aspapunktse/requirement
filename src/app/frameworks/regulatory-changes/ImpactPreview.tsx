import Link from "next/link";
import type { RegulatoryChangeImpactView } from "@/lib/regulatory-change-impact";

type Preview = Extract<RegulatoryChangeImpactView, { state: "ready" }>;

function List({ title, items }: { title: string; items: { key: string; node: React.ReactNode }[] }) {
  return (
    <div className="mb-3">
      <h3 className="font-semibold text-rg-ink">{title}</h3>
      {items.length === 0 ? (
        <p className="text-rg-muted">None.</p>
      ) : (
        <ul className="list-disc pl-5">
          {items.map((item) => (
            <li key={item.key}>{item.node}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The comparison and impact preview of the answering version (#631): plain lists. */
export function ImpactPreview({ preview }: { preview: Preview }) {
  const { comparison, impact, current, linked } = preview;
  const { requirements, mappings } = comparison;
  const named = (items: { id: string; name: string }[], base: string) =>
    items.map((item) => ({ key: item.id, node: <Link href={`${base}/${item.id}`}>{item.name}</Link> }));
  const requirementItems = (rows: typeof requirements.added) => rows.map((r) => ({ key: r.code, node: `${r.code} ${r.title}` }));
  const mappingItems = (rows: typeof mappings.added) =>
    rows.map((m) => ({ key: `${m.requirementCode}:${m.control.id}`, node: `${m.requirementCode} and ${m.control.code} ${m.control.title} (${m.coverage === "FULL" ? "Full" : "Partial"})` }));

  return (
    <>
      <section className="mt-6 text-sm" aria-labelledby="rc-compare-h">
        <h2 id="rc-compare-h" className="mb-2 text-lg">
          Comparison: {current.label} and {linked.label}
        </h2>
        <List title="Added Requirements" items={requirementItems(requirements.added)} />
        <List title="Removed Requirements" items={requirementItems(requirements.removed)} />
        <List
          title="Revised Requirements"
          items={requirements.revised.map((r) => ({
            key: r.code,
            node: (
              <>
                {r.code} {r.after.title}
                {r.changed.map((field) => (
                  <div key={field} className="whitespace-pre-wrap text-rg-muted">
                    {field}: was “{r.before[field]}”, now “{r.after[field]}”
                  </div>
                ))}
              </>
            ),
          }))}
        />
        <List title="Added Control Mappings" items={mappingItems(mappings.added)} />
        <List title="Removed Control Mappings" items={mappingItems(mappings.removed)} />
        <List
          title="Revised Control Mappings"
          items={mappings.revised.map((m) => ({
            key: `${m.requirementCode}:${m.control.id}`,
            node: (
              <>
                {m.requirementCode} and {m.control.code} {m.control.title}
                {m.changed.map((field) => (
                  <div key={field} className="text-rg-muted">
                    {field}: was “{m.before[field]}”, now “{m.after[field]}”
                  </div>
                ))}
              </>
            ),
          }))}
        />
      </section>
      <section className="mt-6 text-sm" aria-labelledby="rc-impact-h">
        <h2 id="rc-impact-h" className="mb-2 text-lg">
          Impact preview
        </h2>
        <List title="Controls" items={impact.controls.map((c) => ({ key: c.id, node: `${c.code} ${c.title}` }))} />
        {impact.controlsHidden && <p className="mb-3 text-rg-muted">Some Controls you can&apos;t see are left out.</p>}
        <List title="Systems with the linked version in scope (publishing recomputes them)" items={named(impact.systems.linked, "/systems")} />
        <List title="Systems with only the current version in scope" items={named(impact.systems.currentOnly, "/systems")} />
        {impact.systemsHidden && <p className="mb-3 text-rg-muted">Some Systems you can&apos;t see are left out.</p>}
        <List title="Compliance Boundaries with the linked version" items={named(impact.boundaries.linked, "/compliance-boundaries")} />
        <List title="Compliance Boundaries with only the current version" items={named(impact.boundaries.currentOnly, "/compliance-boundaries")} />
        <List
          title="Review Groups"
          items={impact.reviewGroups.map((g) => ({
            key: g.id,
            node: `${g.name} (${g.current && g.linked ? "both versions" : g.current ? "current version" : "linked version"})`,
          }))}
        />
      </section>
    </>
  );
}
