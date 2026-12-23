"use client";

import { useState } from "react";
import { SensitivityChip } from "@/components/SensitivityChip";
import { contrastRatio, deriveDark, formatRatio, isHexColour, MIN_CONTRAST, normaliseHex } from "@/lib/sensitivity-colours";
import {
  checkSensitivityLevelEdit,
  MAX_SENSITIVITY_DESCRIPTION_LENGTH,
  MAX_SENSITIVITY_LABEL_LENGTH,
  sensitivityLevelEditSchema,
  type SensitivityLevelInfo,
} from "@/lib/sensitivity-level";

/** Where a level is in use now. */
export type LevelUsage = { systems: number; controls: number; informationTypes: number };

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Has the level been changed from its default wording or colours? */
export const isCustomised = (level: SensitivityLevelInfo, fallback: SensitivityLevelInfo) =>
  level.label !== fallback.label ||
  level.description !== fallback.description ||
  level.textColor.toUpperCase() !== fallback.textColor.toUpperCase() ||
  level.backgroundColor.toUpperCase() !== fallback.backgroundColor.toUpperCase();

type Draft = { label: string; description: string; textColor: string; backgroundColor: string };
const toDraft = (level: SensitivityLevelInfo): Draft => ({
  label: level.label,
  description: level.description,
  textColor: level.textColor,
  backgroundColor: level.backgroundColor,
});

/** A colour field: the browser's picker and the hex text. The picker only takes a full `#rrggbb`, so it shows the saved colour until the hex is one. */
function ColourField({
  id,
  name,
  value,
  fallback,
  disabled,
  onChange,
}: {
  id: string;
  name: string;
  value: string;
  fallback: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <span className="colour">
      <input
        type="color"
        aria-label={`${name} picker`}
        className="inp pick"
        value={isHexColour(value.trim()) ? value.trim().toLowerCase() : fallback.toLowerCase()}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
      />
      <input
        id={id}
        aria-label={`${name} hex`}
        className="inp hex"
        value={value}
        maxLength={7}
        spellCheck={false}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}

/**
 * One level: the draft being edited, its live preview and contrast, and a Save for this level alone. Saves with PATCH
 * /api/sensitivity-levels. The fields are locked while a save is pending, so the saved response never overwrites later edits.
 */
function LevelRow({
  saved,
  siblings,
  defaults,
  usage,
  hidden,
  onSaved,
}: {
  usage?: LevelUsage;
  hidden: boolean;
  saved: SensitivityLevelInfo;
  siblings: SensitivityLevelInfo[];
  defaults: SensitivityLevelInfo;
  onSaved: (level: SensitivityLevelInfo) => void;
}) {
  const n = saved.level;
  const [draft, setDraft] = useState<Draft>(toDraft(saved));
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [justSaved, setJustSaved] = useState(false);
  const edit = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setServerErrors([]);
    setJustSaved(false);
  };

  const parsed = sensitivityLevelEditSchema.safeParse({ level: n, ...draft });
  const problems = parsed.success
    ? checkSensitivityLevelEdit(parsed.data, [...siblings, ...(siblings.some((s) => s.level === n) ? [] : [saved])])
    : parsed.error.issues.map((issue) => issue.message);
  const unchanged =
    parsed.success &&
    parsed.data.label === saved.label &&
    parsed.data.description === saved.description &&
    parsed.data.textColor === saved.textColor.toUpperCase() &&
    parsed.data.backgroundColor === saved.backgroundColor.toUpperCase();
  const dirty =
    draft.label !== saved.label ||
    draft.description !== saved.description ||
    normaliseHex(draft.textColor) !== saved.textColor.toUpperCase() ||
    normaliseHex(draft.backgroundColor) !== saved.backgroundColor.toUpperCase();

  const colours = parsed.success
    ? { textColor: parsed.data.textColor, backgroundColor: parsed.data.backgroundColor }
    : isHexColour(normaliseHex(draft.textColor)) && isHexColour(normaliseHex(draft.backgroundColor))
      ? { textColor: normaliseHex(draft.textColor), backgroundColor: normaliseHex(draft.backgroundColor) }
      : null;
  const ratio = colours ? contrastRatio(colours.textColor, colours.backgroundColor) : null;
  const dark = colours ? deriveDark(colours.textColor, colours.backgroundColor) : null;
  const previewLabel = draft.label.trim() || "Label";
  const shownProblems = [...problems, ...serverErrors.filter((message) => !problems.includes(message))];

  async function save() {
    setSaving(true);
    setServerErrors([]);
    setJustSaved(false);
    try {
      const response = await fetch("/api/sensitivity-levels", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ level: n, ...draft }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setServerErrors(Array.isArray(body.errors) ? body.errors : [body.error ?? "Failed to save"]);
        return;
      }
      const next = body.level as SensitivityLevelInfo;
      setDraft(toDraft(next));
      onSaved(next);
      setJustSaved(true);
    } catch {
      setServerErrors(["Failed to save"]);
    } finally {
      setSaving(false);
    }
  }

  const messages = dirty ? shownProblems : serverErrors;
  const messageId = `sensitivity-${n}-messages`;
  return (
    <li data-level-row={n} className="lv" hidden={hidden}>
      <div className="stack">
        <span className="cap">Level {n}</span>
        <span>
          <SensitivityChip level={n} label={previewLabel} colors={colours ?? undefined} />
        </span>
        {usage && (
          <span className="hint">
            {plural(usage.systems, "System")}, {plural(usage.informationTypes, "Information Type")}, {plural(usage.controls, "Control")} with this minimum
          </span>
        )}
        {isCustomised(saved, defaults) && <span className="hint">Customised</span>}
      </div>

      <div className="stack">
        <input
          aria-label={`Label for level ${n}`}
          className="inp"
          value={draft.label}
          maxLength={MAX_SENSITIVITY_LABEL_LENGTH + 10}
          autoComplete="off"
          disabled={saving}
          onChange={(event) => edit({ label: event.target.value })}
        />
        <textarea
          aria-label={`Description for level ${n}`}
          className="inp"
          rows={2}
          value={draft.description}
          maxLength={MAX_SENSITIVITY_DESCRIPTION_LENGTH + 50}
          disabled={saving}
          onChange={(event) => edit({ description: event.target.value })}
        />
      </div>

      <div className="stack">
        <span className="cap">Text colour</span>
        <ColourField id={`sensitivity-${n}-text`} name={`Text colour, level ${n}`} value={draft.textColor} fallback={saved.textColor} disabled={saving} onChange={(value) => edit({ textColor: value })} />
      </div>

      <div className="stack">
        <span className="cap">Background colour</span>
        <ColourField id={`sensitivity-${n}-background`} name={`Background colour, level ${n}`} value={draft.backgroundColor} fallback={saved.backgroundColor} disabled={saving} onChange={(value) => edit({ backgroundColor: value })} />
      </div>

      <div className="stack">
        <span className="cap">Contrast (WCAG AA)</span>
        {ratio === null || dark === null ? (
          <span className="hint">Enter two hex colours</span>
        ) : (
          <>
            <span data-testid={`light-ratio-${n}`} className={ratio >= MIN_CONTRAST ? "fok" : "ferr"}>
              <b>{formatRatio(ratio)}</b> {ratio >= MIN_CONTRAST ? "Passes AA" : `Fails AA (needs ${MIN_CONTRAST}:1)`}
            </span>
            <span className="dark">
              <SensitivityChip level={n} label={previewLabel} size="sm" colors={{ textColor: dark.textColor, backgroundColor: dark.backgroundColor }} />
              <span data-testid={`dark-ratio-${n}`} className={dark.ratio >= MIN_CONTRAST ? "fok" : "ferr"}>
                <b>{formatRatio(dark.ratio)}</b> {dark.ratio >= MIN_CONTRAST ? "Passes AA" : "Fails AA"}
              </span>
            </span>
            <span className="hint">Dark is derived from the light pair.</span>
          </>
        )}
      </div>

      <div className="lv-acts">
        <button type="button" className="hc-btn primary sm" disabled={saving || !parsed.success || problems.length > 0 || unchanged} onClick={save} aria-label={`Save level ${n}`}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" className="hc-btn sm" disabled={saving || !dirty} onClick={() => { setDraft(toDraft(saved)); setServerErrors([]); }} aria-label={`Revert level ${n}`}>
          Revert
        </button>
        <button
          type="button"
          className="hc-btn sm"
          disabled={saving}
          title="Back to the default wording and colours"
          aria-label={`Default for level ${n}`}
          onClick={() => { setDraft(toDraft(defaults)); setServerErrors([]); setJustSaved(false); }}
        >
          Default
        </button>
        {dirty && <span className="hint">Unsaved</span>}
        {justSaved && !dirty && <span role="status" className="fok">Saved</span>}
      </div>

      {messages.length > 0 && (
        <div id={messageId} role="alert" className="lv-errors">
          {messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
    </li>
  );
}

/**
 * The Sensitivity Levels lane of the Settings page (#291, design proposal A): a row per level with its label, description,
 * text and background colour, a live preview and the contrast, and a Save per row. The five levels can't be added,
 * removed or reordered. Dark mode colours are derived from the light pair. Edits are not Change Events.
 */
export function SensitivityLevelsForm({
  levels,
  defaults,
  usage,
  isShown = () => true,
  onSaved,
}: {
  levels: SensitivityLevelInfo[];
  defaults: readonly SensitivityLevelInfo[];
  usage?: Record<number, LevelUsage>;
  /** The register's filter and search. A row left out is hidden, not unmounted, so its unsaved draft stays. */
  isShown?: (level: SensitivityLevelInfo) => boolean;
  onSaved?: (level: SensitivityLevelInfo) => void;
}) {
  const [current, setCurrent] = useState(levels);
  return (
    <section aria-labelledby="section-sensitivity-levels" hidden={!current.some(isShown)}>
      <div className="hc-lane-h">
        <i style={{ background: "var(--rg-gold)" }} />
        <h3 id="section-sensitivity-levels">Sensitivity Levels</h3>
      </div>
      <p className="lane-note">
        The five levels a System&apos;s owner picks from. Change the wording and the colours; the levels themselves stay fixed. A pair needs a contrast of at least 4.5:1
        (WCAG AA), and the dark mode colours are derived from it. These changes are not recorded in Recent activity, and show on the next page load.
      </p>
      <ul>
        {current.map((level) => (
          <LevelRow
            key={level.level}
            saved={level}
            siblings={current.filter((other) => other.level !== level.level)}
            defaults={defaults.find((row) => row.level === level.level) ?? level}
            usage={usage?.[level.level]}
            hidden={!isShown(level)}
            onSaved={(next) => {
              setCurrent((rows) => rows.map((row) => (row.level === next.level ? next : row)));
              onSaved?.(next);
            }}
          />
        ))}
      </ul>
    </section>
  );
}
