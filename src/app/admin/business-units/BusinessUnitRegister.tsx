"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { initials, StatFilter } from "@/app/admin/AdminParts";
import { Icon, Ring } from "@/components/HomeGraphics";
import { useSearchHotkey } from "@/components/JumpPalette";
import { userLabel } from "@/lib/active-user";
import { UNIT_HAS_REPORTS_ERROR, UNIT_IN_USE_ERROR } from "@/lib/business-unit-rules";
import type { BusinessUnitRow } from "./business-unit-data";
import "./business-units.css";

type Filter = "all" | "used" | "unused" | "nodesc";
/** What a row shows besides itself: the edit fields, the retire confirmation, or why it can't be retired. */
type RowState = { id: string; kind: "edit" } | { id: string; kind: "confirm" } | { id: string; kind: "refused"; reason: string };

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Admin -> Business Units (design proposal A): a ring of units in use, stat cards that filter, and a table edited in the row. */
export function BusinessUnitRegister({ units: loaded }: { units: BusinessUnitRow[] }) {
  const router = useRouter();
  const [units, setUnits] = useState(loaded);
  // Take the server's units again whenever the loader has run again (`router.refresh`).
  const [from, setFrom] = useState(loaded);
  if (from !== loaded) {
    setFrom(loaded);
    setUnits(loaded);
  }
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [row, setRow] = useState<RowState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  useSearchHotkey(searchRef);

  const used = units.filter((unit) => unit.systems > 0).length;
  const unused = units.length - used;
  const undescribed = units.filter((unit) => !unit.description).length;
  const most = Math.max(1, ...units.map((unit) => unit.systems));
  const needle = query.trim().toLowerCase();
  const listed = units.filter(
    (unit) =>
      (filter === "all" || (filter === "used" && unit.systems > 0) || (filter === "unused" && unit.systems === 0) || (filter === "nodesc" && !unit.description)) &&
      (!needle || `${unit.name} ${unit.description ?? ""}`.toLowerCase().includes(needle)),
  );
  const toggle = (next: Filter) => setFilter((current) => (current === next ? "all" : next));

  /** Gives focus back to a row's button once the row has been drawn again. */
  const focusLater = (label: string) => setTimeout(() => document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(label)}"]`)?.focus(), 0);

  function closeRow(unit: { name: string }, button: "Edit" | "Retire") {
    setRow(null);
    focusLater(`${button} ${unit.name}`);
  }

  function closeAdd() {
    setAdding(false);
    addButton.current?.focus();
  }

  function retire(unit: BusinessUnitRow) {
    const reason = unit.systems > 0 ? UNIT_IN_USE_ERROR : unit.leadershipReports > 0 ? UNIT_HAS_REPORTS_ERROR : null;
    setRow(reason ? { id: unit.id, kind: "refused", reason } : { id: unit.id, kind: "confirm" });
  }

  return (
    <div className="hc adm" data-page-id="ADMIN BUSINESS UNITS">
      <section className="hc-hero" aria-labelledby="bu-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Admin / Business Units</span>
          </div>
          <h1 id="bu-title">Business Units</h1>
          <p className="hc-lede">
            The catalog Systems draw on to say who uses them. A Business Unit only groups Systems for reporting; it never changes which Controls apply. A unit
            a System still declares can&apos;t be retired.
          </p>
          <div className="actions">
            <button ref={addButton} type="button" className="hc-btn primary" onClick={() => { setAdding(true); setRow(null); }}>
              Add a Business Unit
            </button>
          </div>
        </div>
        <div className="hc-move">
          <Ring
            segments={units.length === 0 ? [] : [[used / units.length, "var(--rg-accent)"], [unused / units.length, "var(--rg-gold)"]]}
            size={84}
            stroke={10}
            center={`${used}/${units.length}`}
            sub="in use"
            label={`${used} of ${plural(units.length, "Business Unit")} in use`}
          />
          <ul>
            <li>
              <i style={{ background: "var(--rg-accent)" }} />
              <b>{used}</b> used by Systems
            </li>
            <li>
              <i style={{ background: "var(--rg-gold)" }} />
              <b>{unused}</b> unused
            </li>
            <li>
              <i style={{ background: "var(--hc-line-soft)" }} />
              <b>{undescribed}</b> without a description
            </li>
          </ul>
        </div>
      </section>

      <section className="hc-stats" aria-label="Filter Business Units">
        <StatFilter label="All units" value={units.length} pressed={filter === "all"} onClick={() => setFilter("all")} />
        <StatFilter label="In use" value={used} pressed={filter === "used"} onClick={() => toggle("used")} />
        <StatFilter label="Unused" value={unused} warn={unused > 0} pressed={filter === "unused"} onClick={() => toggle("unused")} />
        <StatFilter label="No description" value={undescribed} pressed={filter === "nodesc"} onClick={() => toggle("nodesc")} />
      </section>

      <section className="hc-card sy-reg" aria-labelledby="bu-reg-h">
        <div className="hc-card-h">
          <h2 id="bu-reg-h">Catalog</h2>
          <p role="status">
            {listed.length} of {plural(units.length, "unit")}
          </p>
        </div>
        <div className="hc-tbar sy-toolbar">
          <label className="hc-search">
            <Icon name="search" size={15} />
            <input ref={searchRef} type="search" placeholder="Search units" aria-label="Search Business Units" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </div>
        <div aria-live="polite">{notice && <p className="banner">{notice}</p>}</div>
        <div className="sy-tablewrap">
          <table aria-label="Business Units">
            <thead>
              <tr>
                <th>Business Unit</th>
                <th>Description</th>
                <th>Systems</th>
                <th>Business Risk Owners</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {adding && (
                <UnitForm
                  onCancel={closeAdd}
                  onSaved={(saved) => {
                    setUnits((current) => [...current, { ...saved, systems: 0, leadershipReports: 0, owners: [] }].sort((a, b) => a.name.localeCompare(b.name)));
                    setNotice(`Added ${saved.name}.`);
                    closeAdd();
                    router.refresh();
                  }}
                />
              )}
              {listed.map((unit) => {
                if (row?.id === unit.id && row.kind === "edit") {
                  return (
                    <UnitForm
                      key={unit.id}
                      unit={unit}
                      onCancel={() => closeRow(unit, "Edit")}
                      onSaved={(saved) => {
                        setUnits((current) => current.map((item) => (item.id === unit.id ? { ...item, name: saved.name, description: saved.description } : item)));
                        setNotice(`Saved ${saved.name}.`);
                        closeRow(saved, "Edit");
                        router.refresh();
                      }}
                    />
                  );
                }
                return (
                  <UnitRows
                    key={unit.id}
                    unit={unit}
                    share={unit.systems / most}
                    state={row?.id === unit.id ? row : null}
                    onEdit={() => { setRow({ id: unit.id, kind: "edit" }); setAdding(false); }}
                    onRetire={() => retire(unit)}
                    onKeep={() => closeRow(unit, "Retire")}
                    onRefused={(reason) => setRow({ id: unit.id, kind: "refused", reason })}
                    onRetired={() => {
                      setUnits((current) => current.filter((item) => item.id !== unit.id));
                      setRow(null);
                      setNotice(`Retired ${unit.name}.`);
                      addButton.current?.focus();
                      router.refresh();
                    }}
                  />
                );
              })}
              {listed.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty">
                    {units.length === 0 ? "No Business Units yet." : "No Business Unit matches the search and filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** One unit's row, and under it the retire confirmation or the reason it can't be retired. */
function UnitRows({
  unit,
  share,
  state,
  onEdit,
  onRetire,
  onKeep,
  onRefused,
  onRetired,
}: {
  unit: BusinessUnitRow;
  share: number;
  state: RowState | null;
  onEdit: () => void;
  onRetire: () => void;
  onKeep: () => void;
  onRefused: (reason: string) => void;
  onRetired: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/business-units/${unit.id}`, { method: "DELETE" });
      if (!response.ok) {
        onRefused((await response.json().catch(() => ({}))).error ?? "Failed to retire Business Unit");
        return;
      }
      onRetired();
    } catch {
      onRefused("Failed to retire Business Unit: the server could not be reached");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <tr className="row">
        <td>
          <span className="nm">{unit.name}</span>
        </td>
        <td>{unit.description ? unit.description : <span className="nodesc">No description</span>}</td>
        <td>
          <div className="bu-use">
            <b>{unit.systems > 0 ? plural(unit.systems, "System") : <span className="muted">Unused</span>}</b>
            <span className="bar" aria-hidden="true">
              <i style={{ width: `${share * 100}%` }} />
            </span>
          </div>
        </td>
        <td>
          {unit.owners.length === 0 ? (
            <span className="muted">None</span>
          ) : (
            <ul className="bu-owners">
              {unit.owners.map((owner) => (
                <li key={owner.id}>
                  <span className="av" aria-hidden="true">
                    {initials(owner.name)}
                  </span>
                  <span>
                    {userLabel(owner)}
                    {owner.areaName && <span className="sub">through {owner.areaName}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </td>
        <td>
          <div className="acts">
            <button type="button" className="hc-btn sm" aria-label={`Edit ${unit.name}`} onClick={onEdit}>
              Edit
            </button>
            <button type="button" className="hc-btn sm danger" aria-label={`Retire ${unit.name}`} onClick={onRetire}>
              Retire
            </button>
          </div>
        </td>
      </tr>
      {state?.kind === "refused" && (
        <tr className="bu-refused">
          <td colSpan={5}>
            <span role="alert">{state.reason}</span>{" "}
            <button type="button" className="hc-btn sm" onClick={onKeep}>
              Dismiss
            </button>
          </td>
        </tr>
      )}
      {state?.kind === "confirm" && (
        <tr className="bu-confirm">
          <td colSpan={5}>
            <div role="group" aria-label={`Retire ${unit.name}?`}>
              <b>Retire {unit.name}?</b> No System declares it. It leaves the catalog for good
              {unit.owners.some((owner) => !owner.areaName) && ", and the Business Risk Owners assigned to it lose it"}.{" "}
              <button type="button" className="hc-btn sm danger" autoFocus disabled={busy} onClick={confirm}>
                {busy ? "Retiring…" : "Retire"}
              </button>{" "}
              <button type="button" className="hc-btn sm" onClick={onKeep}>
                Keep
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

type SavedUnit = { id: string; name: string; description: string | null };

/** The fields of a row being added (POST) or edited (PATCH). Escape cancels. */
function UnitForm({ unit, onCancel, onSaved }: { unit?: BusinessUnitRow; onCancel: () => void; onSaved: (unit: SavedUnit) => void }) {
  const [name, setName] = useState(unit?.name ?? "");
  const [description, setDescription] = useState(unit?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fallback = unit ? "Failed to update Business Unit" : "Failed to create Business Unit";
  const formId = `bu-form-${unit?.id ?? "new"}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(unit ? `/api/business-units/${unit.id}` : "/api/business-units", {
        method: unit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(unit ? { name, description } : { name, description: description || undefined }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? fallback);
        return;
      }
      onSaved(body.businessUnit as SavedUnit);
    } catch {
      setError(`${fallback}: the server could not be reached`);
    } finally {
      setSaving(false);
    }
  }

  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape") onCancel();
  };

  return (
    <tr className="bu-edit" onKeyDown={escape}>
      <td>
        <input
          form={formId}
          className="inp"
          aria-label={unit ? `Name for ${unit.name}` : "Name"}
          placeholder="Name"
          autoComplete="off"
          autoFocus
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {error && (
          <p role="alert" className="ferr">
            {error}
          </p>
        )}
      </td>
      <td colSpan={3}>
        <textarea
          form={formId}
          className="inp"
          rows={2}
          aria-label={unit ? `Description for ${unit.name}` : "New Business Unit description"}
          placeholder="Description (optional)"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </td>
      <td>
        <form id={formId} className="acts" onSubmit={submit}>
          <button type="submit" className="hc-btn primary sm" disabled={saving}>
            {saving ? "Saving…" : unit ? "Save" : "Create"}
          </button>
          <button type="button" className="hc-btn sm" onClick={onCancel}>
            Cancel
          </button>
        </form>
      </td>
    </tr>
  );
}
