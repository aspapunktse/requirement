"use client";

import { useState } from "react";
import type { AppSettingDefinition, AppSettingValue } from "@/lib/app-settings";
import { settingEffect, type SettingFacts } from "./settings-effects";

/** A Review Group an Admin can choose for a `reviewGroup` setting. */
export type ReviewGroupOption = { id: string; name: string };

const when = (iso: string) => new Date(iso).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });

/** One setting: its current value, default and last change, and a Save. Saves with PATCH /api/settings. */
function SettingRow({
  definition,
  initial,
  reviewGroups,
  facts,
  hidden,
  onSaved,
}: {
  definition: AppSettingDefinition;
  initial: AppSettingValue;
  reviewGroups: ReviewGroupOption[];
  facts?: SettingFacts;
  hidden: boolean;
  onSaved?: (value: AppSettingValue) => void;
}) {
  const [current, setCurrent] = useState(initial);
  const [draft, setDraft] = useState(String(initial.value));
  const isBoolean = definition.type === "boolean";
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const inputId = `setting-${definition.key}`;

  // The value the draft would save, and whether it is acceptable: a whole number in range, or text within its length.
  const parsed: number | string | boolean =
    definition.type === "boolean" ? draft === "true" : definition.type === "text" || definition.type === "reviewGroup" ? draft.trim() : /^\d+$/.test(draft.trim()) ? Number(draft.trim()) : NaN;
  const inRange =
    definition.type === "boolean"
      ? true
      : definition.type === "text"
        ? (parsed as string).length <= definition.maxLength
        : definition.type === "reviewGroup"
          ? parsed === "" || reviewGroups.some((group) => group.id === parsed)
          : Number.isInteger(parsed) && (parsed as number) >= definition.min && (parsed as number) <= definition.max;
  const unchanged = inRange && parsed === current.value;
  const isText = definition.type === "text";

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: definition.key, value: parsed }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ kind: "error", text: body.error ?? "Failed to save" });
        return;
      }
      setCurrent(body.setting as AppSettingValue);
      setDraft(String((body.setting as AppSettingValue).value));
      setMessage({ kind: "ok", text: "Saved" });
      onSaved?.(body.setting as AppSettingValue);
    } catch {
      setMessage({ kind: "error", text: "Failed to save" });
    } finally {
      setSaving(false);
    }
  }

  const effect = facts && inRange ? settingEffect(definition, parsed, current.value, facts) : null;
  const change = (next: string) => {
    setDraft(next);
    setMessage(null);
  };

  return (
    <li className="set" hidden={hidden}>
      <div>
        <h4>
          <label htmlFor={inputId}>{definition.label}</label>
        </h4>
        <p className="help">{definition.help}</p>
        <p id={`${inputId}-meta`} className="meta">
          {definition.type === "boolean"
            ? `Default ${definition.default ? "on" : "off"}.`
            : definition.type === "text"
              ? "Not set by default."
              : definition.type === "reviewGroup"
                ? "Not set by default: until a group is chosen, no one can decide."
                : `Default ${definition.default} ${definition.unit}.`}{" "}
          {current.updatedAt
            ? `Last changed by ${current.updatedByName ?? "a removed user"} on ${when(current.updatedAt)}.`
            : "Not changed yet; the default is in use."}
        </p>
      </div>

      <div>
        <div className="ctl">
          {isBoolean ? (
            <label className="on">
              <input id={inputId} type="checkbox" checked={draft === "true"} onChange={(event) => change(String(event.target.checked))} aria-describedby={`${inputId}-meta`} />
              On
            </label>
          ) : definition.type === "reviewGroup" ? (
            <select id={inputId} className="inp" value={draft} onChange={(event) => change(event.target.value)} aria-describedby={`${inputId}-meta`}>
              <option value="">Not set</option>
              {reviewGroups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              id={inputId}
              {...(definition.type === "text" ? { type: "text", maxLength: definition.maxLength + 50 } : { inputMode: "numeric" as const })}
              className={`inp${isText ? "" : " num"}`}
              value={draft}
              onChange={(event) => change(event.target.value)}
              aria-invalid={!inRange}
              aria-describedby={`${inputId}-meta`}
            />
          )}
          {definition.type === "integer" && <span className="muted">{definition.unit}</span>}
          <button type="button" className="hc-btn primary sm" disabled={saving || !inRange || unchanged} onClick={save}>
            {saving ? "Saving…" : "Save"}
          </button>
          {parsed !== definition.default && (
            <button type="button" className="hc-btn sm" disabled={saving} aria-label={`Use default for ${definition.label}`} onClick={() => change(String(definition.default))}>
              Use default
            </button>
          )}
        </div>
        {!inRange && (
          <p role="alert" className="ferr">
            {definition.type === "reviewGroup" ? "Choose an existing Review Group" : definition.type === "text" ? `At most ${definition.maxLength} characters` : definition.type === "integer" ? `A whole number from ${definition.min} to ${definition.max}` : ""}
          </p>
        )}
        {message && (
          <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "ferr" : "fok"}>
            {message.text}
          </p>
        )}
      </div>

      {facts && (
        <div className="eff">
          <b>If you save this</b>
          <p>{effect ? effect.text : "Enter a valid value to see its effect."}</p>
          {effect && effect.items.length > 0 && (
            <ul>
              {effect.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

/** The App Settings on the settings page: a lane per section, rendered from the registry passed in by the server page. */
export function AppSettingsForm({
  sections,
  definitions,
  values,
  reviewGroups = [],
  facts,
  isShown = () => true,
  onSaved,
}: {
  sections: readonly string[];
  definitions: readonly AppSettingDefinition[];
  values: AppSettingValue[];
  reviewGroups?: ReviewGroupOption[];
  /** The figures behind each "If you save this"; without them it is left out. */
  facts?: SettingFacts;
  /** The register's filter and search. A row left out is hidden, not unmounted, so its unsaved draft stays. */
  isShown?: (definition: AppSettingDefinition) => boolean;
  onSaved?: (value: AppSettingValue) => void;
}) {
  const byKey = new Map(values.map((value) => [value.key, value]));
  return (
    <>
      {sections.map((section) => {
        const inSection = definitions.filter((definition) => definition.section === section);
        const shown = inSection.filter(isShown);
        return (
          <section key={section} aria-labelledby={`section-${section}`} hidden={shown.length === 0}>
            <div className="hc-lane-h">
              <i style={{ background: "var(--rg-accent)" }} />
              <h3 id={`section-${section}`}>{section}</h3>
              <small>{shown.length}</small>
            </div>
            <ul>
              {inSection.map((definition) => (
                <SettingRow
                  key={definition.key}
                  definition={definition}
                  initial={byKey.get(definition.key)!}
                  reviewGroups={reviewGroups}
                  facts={facts}
                  hidden={!isShown(definition)}
                  onSaved={onSaved}
                />
              ))}
            </ul>
            {inSection.some((definition) => definition.type === "integer" && definition.affectsTrends) && (
              <p className="lane-note">
                The trend lines on the Systems list count earlier days under the value that was in force then, so a line can jump on the
                day a threshold changes.
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}
