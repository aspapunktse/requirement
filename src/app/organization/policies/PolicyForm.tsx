"use client";

import { useState } from "react";
import { DEFAULT_CADENCE_MONTHS, POLICY_ROLES, POLICY_ROLE_LABEL } from "@/lib/organization-policy-rules";
import type { PolicyListRow } from "@/lib/organization-policies";
import type { UserRole } from "@prisma/client";
import type { PolicyChoices } from "./policy-types";

/**
 * Creates or edits a policy (#610): title, owner, the Organizational Controls it implements, readers and review cadence.
 * `policy` set means an edit. A deactivated current owner stays selectable, shown as deactivated, so the form can save other fields.
 */
export function PolicyForm({ policy, choices, onDone, onCancel }: { policy?: PolicyListRow; choices: PolicyChoices; onDone: (id: string) => void; onCancel?: () => void }) {
  const [title, setTitle] = useState(policy?.title ?? "");
  const [ownerId, setOwnerId] = useState(policy?.owner.id ?? "");
  const [controlIds, setControlIds] = useState<string[]>(policy?.controls.map((c) => c.id) ?? []);
  const [audience, setAudience] = useState<"ALL_USERS" | "ROLES">(policy?.audience ?? "ALL_USERS");
  const [roles, setRoles] = useState<UserRole[]>(policy?.audienceRoles ?? []);
  const [cadence, setCadence] = useState(String(policy?.cadenceMonths ?? DEFAULT_CADENCE_MONTHS));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  // The Controls already linked stay listed even if they are no longer Organizational, so saving does not drop them silently.
  const controlChoices = [...choices.controls, ...(policy?.controls.filter((c) => !choices.controls.some((x) => x.id === c.id)) ?? [])];
  const ownerChoices = policy && !choices.users.some((u) => u.id === policy.owner.id) ? [...choices.users, { id: policy.owner.id, name: `${policy.owner.name} (deactivated)` }] : choices.users;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const body = {
        title,
        ownerId,
        controlIds,
        readers: audience === "ALL_USERS" ? { audience } : { audience, roles },
        cadenceMonths: cadence.trim() === "" ? Number.NaN : Number(cadence),
      };
      const response = await fetch(policy ? `/api/organization/policies/${policy.id}` : "/api/organization/policies", {
        method: policy ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "The policy could not be saved");
        return;
      }
      onDone(payload.id ?? policy?.id ?? "");
    } catch {
      setError("The policy could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="pl-form" onSubmit={submit} aria-label={policy ? "Edit policy" : "New policy"}>
      <label>
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required />
      </label>
      <label>
        Owner
        <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} required>
          <option value="">Choose an owner</option>
          {ownerChoices.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Organizational Controls it implements</legend>
        {controlChoices.length === 0 && <span className="muted">There are no Organizational Controls.</span>}
        {controlChoices.map((control) => (
          <label key={control.id} className="pl-check">
            <input type="checkbox" checked={controlIds.includes(control.id)} onChange={() => setControlIds(toggle(controlIds, control.id))} />
            {control.code} {control.title}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Readers</legend>
        <label className="pl-check">
          <input type="radio" name="pl-audience" checked={audience === "ALL_USERS"} onChange={() => setAudience("ALL_USERS")} />
          All active Users
        </label>
        <label className="pl-check">
          <input type="radio" name="pl-audience" checked={audience === "ROLES"} onChange={() => setAudience("ROLES")} />
          Chosen roles
        </label>
        {audience === "ROLES" &&
          POLICY_ROLES.map((role) => (
            <label key={role} className="pl-check">
              <input type="checkbox" checked={roles.includes(role)} onChange={() => setRoles(toggle(roles, role))} />
              {POLICY_ROLE_LABEL[role]}
            </label>
          ))}
      </fieldset>
      <label>
        Review cadence (months)
        <input type="number" min={1} step={1} value={cadence} onChange={(event) => setCadence(event.target.value)} required />
      </label>
      {error && (
        <p className="pl-err" role="alert">
          {error}
        </p>
      )}
      <div className="pl-actions">
        <button type="submit" className="hc-btn primary" disabled={saving}>
          {saving ? "Saving…" : policy ? "Save policy" : "Create policy"}
        </button>
        {onCancel && (
          <button type="button" className="hc-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
