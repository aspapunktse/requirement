"use client";

import Link from "next/link";
import { useState } from "react";
import { initials, StatFilter } from "@/app/admin/AdminParts";
import { Ring } from "@/components/HomeGraphics";
import { StatusChip } from "@/components/ui/StatusChip";
import { userLabel } from "@/lib/active-user";
import { portfolioVia, type PortfolioSystem } from "@/lib/business-risk-owner-portfolio";
import { frameworkLabel } from "@/lib/framework-label";
import type { RiskOwnerMatrixData } from "./risk-owner-data";
import "./risk-owners.css";

type Owner = RiskOwnerMatrixData["owners"][number];
type Filter = "all" | "nothing" | "every" | "deactivated";
type Axis = "unit" | "area" | "framework";

/** The route segment, the body key and the response key of each axis, and the Owner field it fills. */
const AXES = {
  unit: { segment: "business-unit-scopes", body: "businessUnitId", response: "businessUnits", field: "unitIds" },
  area: { segment: "business-area-scopes", body: "businessAreaId", response: "businessAreas", field: "areaIds" },
  framework: { segment: "framework-scopes", body: "frameworkId", response: "frameworks", field: "frameworkIds" },
} as const;

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * Admin -> Business Risk Owners (design proposal A): one matrix of owners by Business Areas, Business Units and Frameworks,
 * how many Systems each portfolio covers, and for the selected owner which Systems and why.
 */
export function RiskOwnerMatrix({ data }: { data: RiskOwnerMatrixData }) {
  const [owners, setOwners] = useState(data.owners);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(data.owners[0]?.id ?? null);
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const { units, areas, frameworks, systems } = data;

  const baseId = frameworks.find((framework) => framework.isBase)?.id ?? null;
  const areaName = new Map(areas.map((area) => [area.id, area.name]));

  /** The Systems the owner's assignments cover, each with why. */
  function coverage(owner: Owner) {
    const unitIds = new Set(owner.unitIds);
    for (const unit of units) if (unit.businessAreaId && owner.areaIds.includes(unit.businessAreaId)) unitIds.add(unit.id);
    const portfolio = { unitIds, frameworkIds: new Set(owner.frameworkIds), baseFrameworkId: baseId && owner.frameworkIds.includes(baseId) ? baseId : null };
    return systems.flatMap((system) => {
      const via = portfolioVia(system, portfolio);
      return via ? [{ system, via }] : [];
    });
  }
  const covered = new Map(owners.map((owner) => [owner.id, coverage(owner)]));
  const seenByActive = new Set(owners.filter((owner) => !owner.deactivatedAt).flatMap((owner) => covered.get(owner.id)!.map((entry) => entry.system.id)));

  const seesNothing = (owner: Owner) => !owner.deactivatedAt && covered.get(owner.id)!.length === 0;
  const holdsBase = (owner: Owner) => !!baseId && owner.frameworkIds.includes(baseId);
  const deactivatedHolding = (owner: Owner) => !!owner.deactivatedAt && owner.unitIds.length + owner.areaIds.length + owner.frameworkIds.length > 0;
  const listed = owners.filter(
    (owner) => filter === "all" || (filter === "nothing" && seesNothing(owner)) || (filter === "every" && holdsBase(owner)) || (filter === "deactivated" && deactivatedHolding(owner)),
  );
  const toggleFilter = (next: Filter) => setFilter((current) => (current === next ? "all" : next));
  const nothingCount = owners.filter(seesNothing).length;
  const shown = listed.find((owner) => owner.id === selected) ?? listed[0] ?? null;

  async function toggle(owner: Owner, axis: Axis, id: string, assigned: boolean) {
    const { segment, body, response: key, field } = AXES[axis];
    const cell = `${owner.id}:${id}`;
    if (saving.has(cell)) return;
    setError(null);
    setSaving((current) => new Set(current).add(cell));
    try {
      const response = await fetch(assigned ? `/api/users/${owner.id}/${segment}/${id}` : `/api/users/${owner.id}/${segment}`, {
        method: assigned ? "DELETE" : "POST",
        headers: assigned ? undefined : { "Content-Type": "application/json" },
        body: assigned ? undefined : JSON.stringify({ [body]: id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? "Failed to update assignment");
        return;
      }
      // Only this cell, so answers arriving out of order don't undo each other.
      const now = (result[key] as { id: string }[]).some((item) => item.id === id);
      setOwners((current) =>
        current.map((item) => (item.id === owner.id ? { ...item, [field]: [...item[field].filter((value) => value !== id), ...(now ? [id] : [])] } : item)),
      );
      setSelected(owner.id);
    } catch {
      setError("Failed to update assignment: the server could not be reached");
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(cell);
        return next;
      });
    }
  }

  function cell(owner: Owner, axis: Axis, id: string, label: string, via?: string) {
    const assigned = owner[AXES[axis].field].includes(id);
    const viaId = via ? `via-${owner.id}-${id}` : undefined;
    return (
      <td key={id} className="c">
        <input
          type="checkbox"
          aria-label={`${owner.name}: ${label}`}
          aria-describedby={viaId}
          checked={assigned}
          // Busy, not disabled, while saving: a disabled box would drop the keyboard focus.
          aria-busy={saving.has(`${owner.id}:${id}`)}
          // A deactivated User can be unassigned but not given more (#365).
          disabled={!!owner.deactivatedAt && !assigned}
          onChange={() => toggle(owner, axis, id, assigned)}
        />
        {via && (
          <span id={viaId} className="via">
            {assigned ? "also " : ""}through {via}
          </span>
        )}
      </td>
    );
  }

  const groups = [
    { title: "Business Areas", names: areas.map((area) => ({ id: area.id, name: area.name })) },
    { title: "Business Units", names: units },
    { title: "Frameworks", names: frameworks.map((framework) => ({ id: framework.id, name: frameworkLabel(framework) })) },
  ];
  const columns = areas.length + units.length + frameworks.length + 2;
  const total = systems.length;
  const seen = seenByActive.size;

  return (
    <div className="hc adm" data-page-id="ADMIN BUSINESS RISK OWNERS">
      <section className="hc-hero" aria-labelledby="ro-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Admin / Business Risk Owners</span>
          </div>
          <h1 id="ro-title">Business Risk Owners</h1>
          <p className="hc-lede">
            Assign each Business Risk Owner the Business Units, Business Areas and Frameworks they see Risks and compliance for. A Business Area gives every
            Business Unit in it, now and later. An owner may hold any of these, or none yet, and sees the Systems that match any of them.
          </p>
        </div>
        <div className="hc-move">
          <Ring
            segments={total === 0 ? [] : [[seen / total, "var(--rg-accent)"], [(total - seen) / total, "var(--rg-gold)"]]}
            size={84}
            stroke={10}
            center={`${seen}/${total}`}
            sub="Systems seen"
            label={`${seen} of ${plural(total, "System")} in the portfolio of some active Business Risk Owner`}
          />
          <ul>
            <li>
              <i style={{ background: "var(--rg-accent)" }} />
              <b>{seen}</b> Systems some owner sees
            </li>
            <li>
              <i style={{ background: "var(--rg-gold)" }} />
              <b>{total - seen}</b> seen by no active owner
            </li>
          </ul>
        </div>
      </section>

      <section className="hc-stats" aria-label="Filter owners">
        <StatFilter label="Business Risk Owners" value={owners.length} pressed={filter === "all"} onClick={() => setFilter("all")} />
        <StatFilter label="See nothing yet" value={nothingCount} warn={nothingCount > 0} pressed={filter === "nothing"} onClick={() => toggleFilter("nothing")} />
        <StatFilter label="See every System (base Framework)" value={owners.filter(holdsBase).length} pressed={filter === "every"} onClick={() => toggleFilter("every")} />
        <StatFilter label="Deactivated, still holding scope" value={owners.filter(deactivatedHolding).length} pressed={filter === "deactivated"} onClick={() => toggleFilter("deactivated")} />
      </section>

      <section className="hc-card sy-reg" aria-labelledby="ro-reg-h">
        <div className="hc-card-h">
          <h2 id="ro-reg-h">Assignments</h2>
          <p>Owning the base Framework means seeing every System. A deactivated User can be unassigned but not given more.</p>
        </div>
        {areas.length === 0 && <p className="ro-note">No Business Areas yet.</p>}
        {error && (
          <p className="ro-note ferr" role="alert">
            {error}
          </p>
        )}
        {owners.length === 0 ? (
          <p className="ro-note">
            No Users have the Business Risk Owner role yet. An Admin gives a User that role on <Link href="/admin/users">Users</Link>.
          </p>
        ) : (
          <div className="sy-tablewrap ro-matrix">
            <table aria-label="Business Risk Owner assignments">
              <thead>
                <tr>
                  <th rowSpan={2} scope="col">
                    Business Risk Owner
                  </th>
                  {groups.map(
                    (group) =>
                      group.names.length > 0 && (
                        <th key={group.title} className="g" colSpan={group.names.length} scope="colgroup">
                          {group.title}
                        </th>
                      ),
                  )}
                  <th rowSpan={2} scope="col">
                    Sees
                  </th>
                </tr>
                <tr>
                  {groups.flatMap((group) =>
                    group.names.map((item) => (
                      <th key={item.id} className="c v" scope="col">
                        {item.name}
                      </th>
                    )),
                  )}
                </tr>
              </thead>
              <tbody>
                {listed.map((owner) => {
                  const count = covered.get(owner.id)!.length;
                  return (
                    <tr key={owner.id} className={`row${shown?.id === owner.id ? " sel" : ""}`}>
                      <th scope="row">
                        <button type="button" className="ro-who" aria-pressed={shown?.id === owner.id} onClick={() => setSelected(owner.id)}>
                          <span className="av" aria-hidden="true">
                            {initials(owner.name)}
                          </span>
                          <span>
                            <b>{userLabel(owner)}</b>
                            <span className="sub">{owner.email}</span>
                          </span>
                        </button>
                      </th>
                      {areas.map((area) => cell(owner, "area", area.id, `Business Area ${area.name}`))}
                      {units.map((unit) =>
                        cell(owner, "unit", unit.id, `Business Unit ${unit.name}`, unit.businessAreaId && owner.areaIds.includes(unit.businessAreaId) ? areaName.get(unit.businessAreaId) : undefined),
                      )}
                      {frameworks.map((framework) => cell(owner, "framework", framework.id, `Framework ${frameworkLabel(framework)}`))}
                      <td>
                        {owner.deactivatedAt ? (
                          <StatusChip tone="neutral">Deactivated</StatusChip>
                        ) : count === 0 ? (
                          <StatusChip tone="warn">Nothing yet</StatusChip>
                        ) : holdsBase(owner) ? (
                          <StatusChip tone="accent">Every System</StatusChip>
                        ) : (
                          <StatusChip tone="success">{plural(count, "System")}</StatusChip>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {listed.length === 0 && (
                  <tr>
                    <td colSpan={columns} className="empty">
                      No Business Risk Owner matches.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {shown && <Sees owner={shown} entries={covered.get(shown.id)!} total={total} every={holdsBase(shown)} units={units} areaName={areaName} frameworks={frameworks} />}
    </div>
  );
}

/** "What X sees": the Systems in one owner's portfolio, and through which Business Units and Frameworks. */
function Sees({
  owner,
  entries,
  total,
  every,
  units,
  areaName,
  frameworks,
}: {
  owner: Owner;
  entries: { system: PortfolioSystem; via: { unitIds: string[]; frameworkIds: string[] } }[];
  total: number;
  every: boolean;
  units: RiskOwnerMatrixData["units"];
  areaName: Map<string, string>;
  frameworks: RiskOwnerMatrixData["frameworks"];
}) {
  const unitName = (id: string) => {
    const unit = units.find((candidate) => candidate.id === id)!;
    const through = !owner.unitIds.includes(id) && unit.businessAreaId ? areaName.get(unit.businessAreaId) : undefined;
    return through ? `${unit.name} (through ${through})` : unit.name;
  };
  const via = ({ unitIds, frameworkIds }: { unitIds: string[]; frameworkIds: string[] }) =>
    [...unitIds.map(unitName), ...frameworkIds.map((id) => frameworkLabel(frameworks.find((candidate) => candidate.id === id)!))].join(", ");
  return (
    <section className="hc-card" aria-labelledby="ro-sees-h">
      <div className="hc-card-h">
        <h2 id="ro-sees-h">What {owner.name} sees</h2>
        <p>{every ? "Every System, through the base Framework" : `${plural(entries.length, "System")} of ${total}`}</p>
      </div>
      {owner.deactivatedAt && (
        <p className="ro-note">
          {owner.name} is deactivated and can&apos;t act, so sees nothing now. These are the Systems the assignments cover.
        </p>
      )}
      {entries.length === 0 ? (
        <p className="ro-note">Nothing yet. With no matching Business Unit, Business Area or Framework there is no default to everything.</p>
      ) : (
        <ul className="ro-why">
          {entries.map(({ system, via: reasons }) => (
            <li key={system.id}>
              <Link href={`/systems/${system.id}`}>{system.name}</Link>
              <span className="sub">via {via(reasons)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
