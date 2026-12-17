"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/HomeGraphics";
import { StatusChip } from "@/components/ui/StatusChip";
import { frameworkLabel } from "@/lib/framework-label";
import { INTERNAL_AUDIT_STATUS_LABEL } from "@/lib/internal-audit-rules";
import { isEmptyFilter, ONBOARDING_STATUS_LABEL, ONBOARDING_STATUSES, type SystemFilter } from "@/lib/internal-audit-system-filter";
import type { SystemFilterOptions } from "@/lib/internal-audits";
import { AUDIT_FREQUENCIES, AUDIT_FREQUENCY_LABEL, DEFAULT_DUE_AFTER_DAYS, MAX_DUE_AFTER_DAYS, MIN_DUE_AFTER_DAYS } from "@/lib/recurring-audit-rules";
import type { RecurringTemplate } from "@/lib/recurring-audits";
import type { AuditFrequency } from "@prisma/client";
import "@/app/home/home.css";
import "../control-packs/control-packs.css";
import "./recurring.css";

export type TemplateControl = { id: string; code: string; title: string; category: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
type Question = { text: string; guidance: string | null };

/** `null` is a new template that isn't saved yet. */
type Editing = string | null | undefined;

/**
 * Manage Recurring Internal Audits (#475): the templates with how often they run and whether an earlier run is still open, and an
 * editor beside them (title, frequency, due date rule, System filter, Controls and their questions). The schedule makes a draft
 * Internal Audit from a template once per period; the Internal Auditor launches it. The Internal Auditor edits; every other role that
 * may open the page sees the same editor read-only. The routes decide who may write, `canWrite` only shapes what is offered.
 */
export function RecurringAuditsManager({
  initialTemplates,
  controls,
  options,
  canWrite,
}: {
  initialTemplates: RecurringTemplate[];
  controls: TemplateControl[];
  options: SystemFilterOptions;
  canWrite: boolean;
}) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [editing, setEditing] = useState<Editing>(undefined);
  // Bumped after every save so the editor remounts from the saved record (a Control added now shows the questions it was given).
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const edited = editing ? templates.find((template) => template.id === editing) : undefined;

  function saved(template: RecurringTemplate, created: boolean) {
    setTemplates((current) => (created ? [...current, template] : current.map((item) => (item.id === template.id ? template : item))));
    setNotice(created ? `Added ${template.title}. The schedule makes its first draft within a day.` : `Saved ${template.title}. Runs already made are unchanged.`);
    setEditing(template.id);
    setVersion((v) => v + 1);
  }
  function deleted(template: RecurringTemplate) {
    setTemplates((current) => current.filter((item) => item.id !== template.id));
    setNotice(`Deleted ${template.title}. Its runs stay as ordinary Internal Audits.`);
    setEditing(undefined);
  }

  return (
    <div className="hc pk" data-page-id="INTERNAL AUDITS . RECURRING">
      <nav className="pk-crumb" aria-label="Breadcrumb">
        <Link href="/internal-audits">Internal Audits</Link>
        <span>/</span>
        <span>Recurring</span>
      </nav>

      <section className="hc-hero" aria-labelledby="rc-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Assurance</span>
          </div>
          <h1 id="rc-title">Recurring Internal Audits</h1>
          <p className="hc-lede">
            A template makes a draft Internal Audit each month, quarter, half-year or year, over the Systems its filter matches at that time. The Internal Auditor
            launches each draft; nothing is sent automatically. {plural(templates.length, "template")}.
            {!canWrite && " Only an Internal Auditor changes them."}
          </p>
        </div>
      </section>

      <div aria-live="polite">
        {notice && (
          <p className="pk-banner" role="status">
            {notice}{" "}
            <button type="button" className="pk-link" onClick={() => setNotice(null)}>
              Dismiss
            </button>
          </p>
        )}
      </div>

      <div className="pk-main">
        {editing !== null && (
          <section className="hc-card" aria-labelledby="rc-list-h">
            <div className="hc-card-h">
              <h2 id="rc-list-h">Templates</h2>
              {canWrite && (
                <button type="button" className="hc-btn primary" onClick={() => setEditing(null)}>
                  New Recurring Internal Audit
                </button>
              )}
            </div>
            {templates.length === 0 ? (
              <p className="pk-empty">{canWrite ? "No templates yet. Add one for an audit you run again and again." : "No templates yet."}</p>
            ) : (
              <ul className="pk-list">
                {templates.map((template) => (
                  <li key={template.id}>
                    <button type="button" className="pk-row" aria-pressed={editing === template.id} onClick={() => setEditing(template.id)}>
                      <span className="ib">
                        <Icon name="audit" size={18} />
                      </span>
                      <b>{template.title}</b>
                      <small>
                        {AUDIT_FREQUENCY_LABEL[template.frequency]} · {plural(template.controls.length, "Control")}
                      </small>
                      <span className="pk-count">{template.active ? template.currentPeriod : "Paused"}</span>
                      <span className="rc-row-meta">
                        {!template.active && <StatusChip tone="neutral">Paused</StatusChip>}
                        {template.openRunCount > 0 && <StatusChip tone="warn">{plural(template.openRunCount, "run")} open</StatusChip>}
                        {template.active && !template.currentRun && <StatusChip tone="neutral">No run for {template.currentPeriod} yet</StatusChip>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {editing !== undefined && (editing === null || edited) && (
          <TemplateEditor
            key={`${editing ?? "new"}-${version}`}
            template={edited ?? null}
            controls={controls}
            options={options}
            canWrite={canWrite}
            onSaved={saved}
            onDeleted={deleted}
            onClose={() => setEditing(undefined)}
          />
        )}
      </div>
    </div>
  );
}

function TemplateEditor({
  template,
  controls,
  options,
  canWrite,
  onSaved,
  onDeleted,
  onClose,
}: {
  template: RecurringTemplate | null;
  controls: TemplateControl[];
  options: SystemFilterOptions;
  canWrite: boolean;
  onSaved: (template: RecurringTemplate, created: boolean) => void;
  onDeleted: (template: RecurringTemplate) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(template?.title ?? "");
  const [scope, setScope] = useState(template?.scopeDescription ?? "");
  const [frequency, setFrequency] = useState<AuditFrequency>(template?.frequency ?? "QUARTERLY");
  const [dueAfterDays, setDueAfterDays] = useState(String(template?.dueAfterDays ?? DEFAULT_DUE_AFTER_DAYS));
  const [includeOrganization, setIncludeOrganization] = useState(template?.includeOrganization ?? false);
  const [active, setActive] = useState(template?.active ?? true);
  const [filter, setFilter] = useState<SystemFilter>(template?.filter ?? {});
  const [picked, setPicked] = useState<Set<string>>(new Set(template?.controls.map((control) => control.controlId) ?? []));
  // The questions of a Control the template already has, kept as structured items so a multiline question and its guidance survive a save.
  // A Control picked now has none here and gets its default questions when saved.
  const [questions, setQuestions] = useState<Record<string, Question[]>>(
    Object.fromEntries((template?.controls ?? []).map((control) => [control.controlId, control.questions.map((q) => ({ text: q.text, guidance: q.guidance ?? null }))])),
  );
  const setQuestionsOf = (controlId: string, update: (list: Question[]) => Question[]) =>
    setQuestions((current) => ({ ...current, [controlId]: update(current[controlId] ?? []) }));
  const [query, setQuery] = useState("");
  const [onlyPicked, setOnlyPicked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const needle = query.trim().toLowerCase();
  const shown = useMemo(
    () => controls.filter((control) => (!onlyPicked || picked.has(control.id)) && (!needle || `${control.code} ${control.title}`.toLowerCase().includes(needle))),
    [controls, onlyPicked, picked, needle],
  );
  const knownIds = useMemo(() => new Set(controls.map((control) => control.id)), [controls]);
  const trimmed = title.trim();
  const readOnly = !canWrite;

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  function change(next: SystemFilter) {
    setFilter(next);
    setPreview(null);
  }

  async function previewMatches() {
    setPreview(null);
    setError(null);
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) if (value) search.set(key, value);
    try {
      const response = await fetch(`/api/internal-audits/system-filter?${search}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return setError(body.error ?? "Could not look up the matching Systems.");
      const n = (body.systems as unknown[]).length;
      setPreview(`${plural(n, "System")} match${n === 1 ? "es" : ""} now. The filter is checked again at every run.`);
    } catch {
      setError("Could not look up the matching Systems.");
    }
  }

  async function save() {
    if (!trimmed) return setError("Give the Recurring Internal Audit a title.");
    if (picked.size === 0) return setError("Pick at least one Control.");
    const days = Number(dueAfterDays);
    if (!Number.isInteger(days) || days < MIN_DUE_AFTER_DAYS || days > MAX_DUE_AFTER_DAYS) {
      return setError(`The due date must be ${MIN_DUE_AFTER_DAYS} to ${MAX_DUE_AFTER_DAYS} days after the run is made.`);
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(template ? `/api/recurring-internal-audits/${template.id}` : "/api/recurring-internal-audits", {
        method: template ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          scopeDescription: scope.trim(),
          frequency,
          dueAfterDays: days,
          includeOrganization,
          active,
          filter,
          controls: [...picked]
            .filter((id) => knownIds.has(id))
            .map((controlId) =>
              questions[controlId] === undefined
                ? { controlId }
                : { controlId, questions: questions[controlId].filter((q) => q.text.trim() !== "").map((q) => ({ text: q.text, guidance: q.guidance })) },
            ),
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.template) return setError(body?.error ?? "Could not save the Recurring Internal Audit.");
      onSaved(body.template, !template);
    } catch {
      setError("Could not save the Recurring Internal Audit.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!template) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/recurring-internal-audits/${template.id}`, { method: "DELETE" });
      if (response.ok || response.status === 404) return onDeleted(template);
      const body = await response.json().catch(() => null);
      setError(body?.error ?? "Could not delete the Recurring Internal Audit.");
    } catch {
      setError("Could not delete the Recurring Internal Audit.");
    } finally {
      setBusy(false);
    }
  }

  const select = (label: string, value: string | undefined, onChange: (value: string | undefined) => void, items: { value: string; label: string }[]) => (
    <label className="pk-field">
      {label}
      <select value={value ?? ""} disabled={readOnly} onChange={(event) => onChange(event.target.value || undefined)}>
        <option value="">Any</option>
        {items.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="hc-card pk-editor" aria-labelledby="rc-ed-h">
      <div className="hc-card-h">
        <h2 id="rc-ed-h">{template ? (canWrite ? "Edit Recurring Internal Audit" : template.title) : "New Recurring Internal Audit"}</h2>
        <button type="button" className="hc-btn ghost" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="pk-body">
        {error && (
          <p role="alert" className="pk-error">
            {error}
          </p>
        )}
        {template && template.openRunCount > 0 && (
          <p className="rc-flag" role="status">
            {plural(template.openRunCount, "run")} of this template {template.openRunCount === 1 ? "is" : "are"} not closed yet. An open run never blocks the next one.
            {template.lastRun && (
              <>
                {" "}
                Latest: <Link href={`/internal-audits/${template.lastRun.id}`}>{template.lastRun.title}</Link> ({INTERNAL_AUDIT_STATUS_LABEL[template.lastRun.status].toLowerCase()}).
              </>
            )}
          </p>
        )}
        <label className="pk-field">
          Title
          <input value={title} readOnly={readOnly} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="pk-field">
          Scope (optional)
          <input value={scope} readOnly={readOnly} placeholder={canWrite ? "Copied to each run" : ""} onChange={(event) => setScope(event.target.value)} />
        </label>
        <div className="rc-grid">
          <label className="pk-field">
            Frequency
            <select value={frequency} disabled={readOnly} onChange={(event) => setFrequency(event.target.value as AuditFrequency)}>
              {AUDIT_FREQUENCIES.map((value) => (
                <option key={value} value={value}>
                  {AUDIT_FREQUENCY_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="pk-field">
            Due days after the run is made
            <input type="number" min={MIN_DUE_AFTER_DAYS} max={MAX_DUE_AFTER_DAYS} value={dueAfterDays} readOnly={readOnly} onChange={(event) => setDueAfterDays(event.target.value)} />
          </label>
        </div>
        <label className="pk-check">
          <input type="checkbox" checked={includeOrganization} disabled={readOnly} onChange={(event) => setIncludeOrganization(event.target.checked)} />
          Include the Organization
        </label>
        <label className="pk-check">
          <input type="checkbox" checked={!active} disabled={readOnly} onChange={(event) => setActive(!event.target.checked)} />
          Paused (makes no new runs)
        </label>

        <fieldset className="rc-fieldset">
          <legend>Systems</legend>
          <p className="rc-hint">Checked again at every run, so a System that joins later is included. Leave every criterion on Any to take every System that is still open.</p>
          <div className="rc-grid">
            {select("Framework", filter.frameworkId, (value) => change({ ...filter, frameworkId: value }), options.frameworks.map((f) => ({ value: f.id, label: frameworkLabel(f) })))}
            {select("Deployment Facet", filter.deploymentFacetId, (value) => change({ ...filter, deploymentFacetId: value }), options.deploymentFacets.map((f) => ({ value: f.id, label: f.name })))}
            {select("Business Unit", filter.businessUnitId, (value) => change({ ...filter, businessUnitId: value }), options.businessUnits.map((u) => ({ value: u.id, label: u.name })))}
            {select(
              "Onboarding status",
              filter.status,
              (value) => change({ ...filter, status: value as SystemFilter["status"] }),
              ONBOARDING_STATUSES.map((status) => ({ value: status, label: ONBOARDING_STATUS_LABEL[status] })),
            )}
          </div>
          <div className="rc-preview">
            {canWrite && (
              <button type="button" className="hc-btn" onClick={previewMatches}>
                Preview matches
              </button>
            )}
            {isEmptyFilter(filter) && <span className="rc-hint">No criterion set.</span>}
            {preview && <span role="status">{preview}</span>}
          </div>
        </fieldset>

        <div className="pk-picker">
          <div className="pk-picker-h">
            <b>
              Controls <span className="pk-count">{picked.size} picked</span>
            </b>
            <label className="hc-search">
              <Icon name="search" size={15} />
              <input type="search" placeholder="Search by code or title" aria-label="Search Controls" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
            <label className="pk-check">
              <input type="checkbox" checked={onlyPicked} onChange={(event) => setOnlyPicked(event.target.checked)} />
              Picked only
            </label>
          </div>
          <ul className="pk-controls" aria-label="Controls">
            {shown.map((control) => (
              <li key={control.id}>
                <label className="pk-control">
                  <input type="checkbox" checked={picked.has(control.id)} disabled={readOnly} onChange={() => toggle(control.id)} />
                  <span className="pk-code">{control.code}</span>
                  <span className="pk-title">{control.title}</span>
                  <small>{control.category}</small>
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="pk-empty">{onlyPicked && !needle ? "No Controls picked." : "No Control matches."}</li>}
          </ul>
        </div>

        {template && template.controls.some((control) => picked.has(control.controlId)) && (
          <div className="rc-questions">
            <b>Questions</b>
            <p className="rc-hint">Each run starts with a copy; changing them never changes a run already made. A Control picked now starts with its Audit Questions when you save.</p>
            {template.controls
              .filter((control) => picked.has(control.controlId))
              .map((control) => (
                <fieldset key={control.controlId} className="rc-fieldset">
                  <legend>
                    {control.code} {control.title}
                  </legend>
                  {(questions[control.controlId] ?? []).map((question, index) => (
                    <div key={index} className="rc-question">
                      <label className="pk-field">
                        Question {index + 1} of {control.code}
                        <textarea
                          value={question.text}
                          readOnly={readOnly}
                          onChange={(event) => setQuestionsOf(control.controlId, (list) => list.map((q, i) => (i === index ? { ...q, text: event.target.value } : q)))}
                        />
                      </label>
                      {question.guidance && <small className="rc-hint">Guidance: {question.guidance}</small>}
                      {canWrite && (
                        <button type="button" className="hc-btn ghost" onClick={() => setQuestionsOf(control.controlId, (list) => list.filter((_, i) => i !== index))}>
                          Remove question {index + 1} of {control.code}
                        </button>
                      )}
                    </div>
                  ))}
                  {canWrite && (
                    <button type="button" className="hc-btn" onClick={() => setQuestionsOf(control.controlId, (list) => [...list, { text: "", guidance: null }])}>
                      Add question to {control.code}
                    </button>
                  )}
                </fieldset>
              ))}
          </div>
        )}

        {canWrite && (
          <div className="pk-actions">
            {template &&
              (confirming ? (
                <span className="pk-confirm" role="alert">
                  Delete {template.title}? Its runs stay as ordinary Internal Audits.
                  <button type="button" className="hc-btn pk-danger" disabled={busy} onClick={remove}>
                    {busy ? "Deleting…" : "Delete"}
                  </button>
                  <button type="button" className="hc-btn ghost" onClick={() => setConfirming(false)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="hc-btn pk-danger" onClick={() => setConfirming(true)}>
                  Delete template
                </button>
              ))}
            <span className="pk-grow" />
            <button type="button" className="hc-btn primary" disabled={busy || !trimmed} onClick={save}>
              {busy ? "Saving…" : template ? "Save" : "Add Recurring Internal Audit"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
