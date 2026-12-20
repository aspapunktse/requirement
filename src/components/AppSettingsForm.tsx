"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { AppSettingDefinition, AppSettingValue } from "@/lib/app-settings";

const INPUT_CLASS =
  "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";

/** A Review Group an Admin can choose for a `reviewGroup` setting. */
export type ReviewGroupOption = { id: string; name: string };

const when = (iso: string) => new Date(iso).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });

/** One setting: its current value, default and last change, and a Save. Saves with PATCH /api/settings. */
function SettingRow({ definition, initial, reviewGroups }: { definition: AppSettingDefinition; initial: AppSettingValue; reviewGroups: ReviewGroupOption[] }) {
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
    } catch {
      setMessage({ kind: "error", text: "Failed to save" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 border-t border-rg-line py-4 first:border-t-0 first:pt-0">
      <label htmlFor={inputId} className="font-semibold text-rg-ink">
        {definition.label}
      </label>
      <p className="text-sm text-rg-muted">{definition.help}</p>
      <div className="flex flex-wrap items-center gap-2">
        {isBoolean ? (
          <label className="flex items-center gap-2 text-sm text-rg-ink">
            <input
              id={inputId}
              type="checkbox"
              checked={draft === "true"}
              onChange={(event) => {
                setDraft(String(event.target.checked));
                setMessage(null);
              }}
              aria-describedby={`${inputId}-meta`}
            />
            On
          </label>
        ) : definition.type === "reviewGroup" ? (
          <select
            id={inputId}
            className={`${INPUT_CLASS} w-full max-w-md`}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setMessage(null);
            }}
            aria-describedby={`${inputId}-meta`}
          >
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
            className={`${INPUT_CLASS} ${isText ? "w-full max-w-md" : "w-24"}`}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setMessage(null);
            }}
            aria-invalid={!inRange}
            aria-describedby={`${inputId}-meta`}
          />
        )}
        {definition.type === "integer" && <span className="text-sm text-rg-muted">{definition.unit}</span>}
        <Button variant="primary" disabled={saving || !inRange || unchanged} onClick={save}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {!inRange && (
          <span role="alert" className="text-sm text-rg-danger">
            {definition.type === "reviewGroup" ? "Choose an existing Review Group" : definition.type === "text" ? `At most ${definition.maxLength} characters` : definition.type === "integer" ? `A whole number from ${definition.min} to ${definition.max}` : ""}
          </span>
        )}
        {message && (
          <span role={message.kind === "error" ? "alert" : "status"} className={`text-sm ${message.kind === "error" ? "text-rg-danger" : "text-rg-success"}`}>
            {message.text}
          </span>
        )}
      </div>
      <p id={`${inputId}-meta`} className="text-xs text-rg-muted">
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
    </li>
  );
}

/** The settings page's body: a card per section, rendered from the registry passed in by the server page. */
export function AppSettingsForm({
  sections,
  definitions,
  values,
  reviewGroups = [],
}: {
  sections: readonly string[];
  definitions: readonly AppSettingDefinition[];
  values: AppSettingValue[];
  reviewGroups?: ReviewGroupOption[];
}) {
  const byKey = new Map(values.map((value) => [value.key, value]));
  return (
    <div className="flex flex-col gap-5">
      {sections.map((section) => {
        const inSection = definitions.filter((definition) => definition.section === section);
        return (
          <section key={section} aria-labelledby={`section-${section}`} className="rounded-2xl border border-rg-line bg-rg-surface p-5">
            <h2 id={`section-${section}`} className="mb-4 text-lg font-semibold text-rg-ink">
              {section}
            </h2>
            <ul className="flex flex-col">
              {inSection.map((definition) => (
                <SettingRow key={definition.key} definition={definition} initial={byKey.get(definition.key)!} reviewGroups={reviewGroups} />
              ))}
            </ul>
            {inSection.some((definition) => definition.type === "integer" && definition.affectsTrends) && (
              <p className="mt-4 text-sm text-rg-muted">
                The trend lines on the Systems list count earlier days under the value that was in force then, so a line can jump on the
                day a threshold changes.
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
