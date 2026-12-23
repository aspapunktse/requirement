"use client";

import { useRef, useState } from "react";
import { StatFilter } from "@/app/admin/AdminParts";
import { AppSettingsForm } from "./AppSettingsForm";
import { Icon, Ring } from "@/components/HomeGraphics";
import { useSearchHotkey } from "@/components/JumpPalette";
import { isCustomised, SensitivityLevelsForm, type LevelUsage } from "./SensitivityLevelsForm";
// Types only: `app-settings` also holds server code, so the page passes the registry in.
import type { AppSettingDefinition, AppSettingValue } from "@/lib/app-settings";
import type { SensitivityLevelInfo } from "@/lib/sensitivity-level";
import { DEFAULT_SENSITIVITY_LEVELS } from "@/lib/sensitivity-level-defaults";
import type { SettingFacts } from "./settings-effects";
import "./settings.css";

type Filter = "all" | "changed" | "default" | "levels";

/**
 * Admin -> Settings (#240, design proposal A): a ring of how many App Settings differ from their default, stat cards that
 * filter, a search, and one register with a lane per section and the Sensitivity Levels below.
 */
export function SettingsRegister({
  sections,
  definitions,
  values: initialValues,
  levels: initialLevels,
  levelUsage,
  facts,
}: {
  sections: readonly string[];
  definitions: readonly AppSettingDefinition[];
  values: AppSettingValue[];
  levels: SensitivityLevelInfo[];
  levelUsage: Record<number, LevelUsage>;
  facts: SettingFacts;
}) {
  const [values, setValues] = useState(initialValues);
  const [levels, setLevels] = useState(initialLevels);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  useSearchHotkey(searchRef);

  const isChanged = (definition: AppSettingDefinition) => values.find((value) => value.key === definition.key)!.value !== definition.default;
  const customised = (level: SensitivityLevelInfo) => isCustomised(level, DEFAULT_SENSITIVITY_LEVELS.find((row) => row.level === level.level) ?? level);
  const total = definitions.length;
  const changed = definitions.filter(isChanged).length;
  const customisedLevels = levels.filter(customised).length;

  const needle = query.trim().toLowerCase();
  const matches = (text: string) => !needle || text.toLowerCase().includes(needle);
  const settingShown = (definition: AppSettingDefinition) =>
    (filter === "all" || (filter === "changed" && isChanged(definition)) || (filter === "default" && !isChanged(definition))) &&
    matches(`${definition.label} ${definition.help} ${definition.section}`);
  const levelShown = (level: SensitivityLevelInfo) =>
    (filter === "all" || filter === "levels" || (filter === "changed" && customised(level))) && matches(`Sensitivity Levels ${level.label} ${level.description}`);
  const nothing = !definitions.some(settingShown) && !levels.some(levelShown);
  const toggle = (next: Filter) => setFilter((current) => (current === next ? "all" : next));

  return (
    <div className="hc adm" data-page-id="ADMIN SETTINGS">
      <section className="hc-hero" aria-labelledby="st-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Admin / Settings</span>
          </div>
          <h1 id="st-title">Settings</h1>
          <p className="hc-lede">
            App Settings change how the app behaves without a deploy; Sensitivity Levels set the wording and colours of the five levels. Changes take
            effect at once, and each App Settings change is recorded in Recent activity.
          </p>
        </div>
        <div className="hc-move">
          <Ring
            segments={[
              [changed / total, "var(--rg-gold)"],
              [(total - changed) / total, "var(--rg-accent)"],
            ]}
            size={84}
            stroke={10}
            center={`${changed}/${total}`}
            sub="changed"
            label={`${changed} of ${total} App Settings changed from their default`}
          />
          <ul>
            <li>
              <i style={{ background: "var(--rg-gold)" }} />
              <b>{changed}</b> settings changed
            </li>
            <li>
              <i style={{ background: "var(--rg-accent)" }} />
              <b>{total - changed}</b> at their default
            </li>
            <li>
              <i style={{ background: "var(--hc-line-soft)" }} />
              <b>{customisedLevels}</b> of {levels.length} levels customised
            </li>
          </ul>
        </div>
      </section>

      <section className="hc-stats" aria-label="Filter settings">
        <StatFilter label="All settings" value={total} pressed={filter === "all"} onClick={() => setFilter("all")} />
        <StatFilter label="Changed from default" value={changed} pressed={filter === "changed"} onClick={() => toggle("changed")} />
        <StatFilter label="At default" value={total - changed} pressed={filter === "default"} onClick={() => toggle("default")} />
        <StatFilter label="Sensitivity Levels" value={levels.length} pressed={filter === "levels"} onClick={() => toggle("levels")} />
      </section>

      <section className="hc-card sy-reg" aria-labelledby="st-reg-h">
        <div className="hc-card-h">
          <h2 id="st-reg-h">App Settings</h2>
        </div>
        <div className="hc-tbar sy-toolbar">
          <label className="hc-search">
            <Icon name="search" size={15} />
            <input ref={searchRef} type="search" placeholder="Search settings" aria-label="Search settings" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </div>
        <div className="st-lanes">
          <AppSettingsForm
            sections={sections}
            definitions={definitions}
            values={values}
            reviewGroups={facts.reviewGroups}
            facts={facts}
            isShown={settingShown}
            onSaved={(saved) => setValues((current) => current.map((value) => (value.key === saved.key ? saved : value)))}
          />
          <SensitivityLevelsForm
            levels={levels}
            defaults={DEFAULT_SENSITIVITY_LEVELS}
            usage={levelUsage}
            isShown={levelShown}
            onSaved={(saved) => setLevels((current) => current.map((level) => (level.level === saved.level ? saved : level)))}
          />
        </div>
        <p className="lane-note" role="status" hidden={!nothing}>
          No setting matches.
        </p>
      </section>
    </div>
  );
}
