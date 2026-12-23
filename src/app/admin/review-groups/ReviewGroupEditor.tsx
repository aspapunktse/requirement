"use client";

import { useState } from "react";
import { initials } from "@/app/admin/AdminParts";
import { frameworkLabel } from "@/lib/framework-label";
import { ReviewGroupEmptyWarning } from "@/components/ReviewGroupEmptyWarning";

export type ReviewGroupDetail = {
  id: string;
  name: string;
  description: string | null;
  members: { id: string; name: string; email: string }[];
  frameworks: { id: string; name: string; version: string }[];
};
/** A User who may be a member (never an Internal Auditor: the page filters those out). */
export type MemberCandidate = { id: string; name: string; email: string };
/** A non-base Framework, with the Review Group it is tied to now, if any. */
export type TieCandidate = { id: string; name: string; version: string; reviewGroupId: string | null };

async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    return (await response.json()).error ?? fallback;
  } catch {
    return fallback;
  }
}

const JSON_HEADERS = { "Content-Type": "application/json" };

/**
 * One Review Group's editor, shown in a dialog on the register: rename it, add and remove members, tie and untie Frameworks,
 * delete it. The server returns the whole group after each member or name change, so the editor shows what came back.
 * `onChange` hands the register the same change as a function of its own copy of the group.
 */
export function ReviewGroupEditor({
  initialGroup,
  users,
  frameworks,
  systemsByFramework,
  headingId,
  onChange,
  onDeleted,
  onClose,
}: {
  initialGroup: ReviewGroupDetail;
  users: MemberCandidate[];
  frameworks: TieCandidate[];
  /** Systems in scope per Framework id; shown beside each tied Framework. */
  systemsByFramework?: Record<string, number>;
  headingId?: string;
  onChange?: (update: (group: ReviewGroupDetail) => ReviewGroupDetail) => void;
  onDeleted?: () => void;
  onClose?: () => void;
}) {
  const [group, setGroup] = useState(initialGroup);
  const [name, setName] = useState(initialGroup.name);
  const [description, setDescription] = useState(initialGroup.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [userToAdd, setUserToAdd] = useState("");
  const [frameworkToTie, setFrameworkToTie] = useState("");

  function apply(update: (current: ReviewGroupDetail) => ReviewGroupDetail) {
    setGroup(update);
    onChange?.(update);
  }

  const memberIds = new Set(group.members.map((member) => member.id));
  const addableUsers = users.filter((user) => !memberIds.has(user.id));
  const tiedIds = new Set(group.frameworks.map((framework) => framework.id));
  const tieableFrameworks = frameworks.filter(
    (framework) => !tiedIds.has(framework.id) && (framework.reviewGroupId === null || framework.reviewGroupId === group.id),
  );

  /** Sends a request; on a refusal or a network failure shows the error and returns null. */
  async function call(request: () => Promise<Response>, fallback: string): Promise<Response | null> {
    setError(null);
    try {
      const response = await request();
      if (!response.ok) {
        setError(await errorMessage(response, fallback));
        return null;
      }
      return response;
    } catch {
      setError(`${fallback}: the server could not be reached`);
      return null;
    }
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const response = await call(
      () =>
        fetch(`/api/review-groups/${group.id}`, {
          method: "PATCH",
          headers: JSON_HEADERS,
          body: JSON.stringify({ name, description }),
        }),
      "Failed to save the Review Group",
    );
    if (!response) return;
    const saved = (await response.json()).reviewGroup as ReviewGroupDetail;
    apply(() => saved);
    setName(saved.name);
    setDescription(saved.description ?? "");
  }

  // The member routes return the updated group, so the screen takes it from there.
  async function handleAddMember(event: React.FormEvent) {
    event.preventDefault();
    if (!userToAdd) return;
    const response = await call(
      () =>
        fetch(`/api/review-groups/${group.id}/members`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ userId: userToAdd }),
        }),
      "Failed to add the member",
    );
    if (!response) return;
    const next = (await response.json()).reviewGroup as ReviewGroupDetail;
    apply(() => next);
    setUserToAdd("");
  }

  async function handleRemoveMember(userId: string) {
    const response = await call(
      () => fetch(`/api/review-groups/${group.id}/members/${userId}`, { method: "DELETE" }),
      "Failed to remove the member",
    );
    if (!response) return;
    const next = (await response.json()).reviewGroup as ReviewGroupDetail;
    apply(() => next);
  }

  // The Framework routes don't return the group, so the tied list is updated locally once the server has accepted.
  async function handleTie(event: React.FormEvent) {
    event.preventDefault();
    const framework = frameworks.find((candidate) => candidate.id === frameworkToTie);
    if (!framework) return;
    const response = await call(
      () =>
        fetch(`/api/frameworks/${framework.id}/review-group`, {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify({ reviewGroupId: group.id }),
        }),
      "Failed to tie the Framework",
    );
    if (!response) return;
    apply((current) => ({
      ...current,
      frameworks: [...current.frameworks, { id: framework.id, name: framework.name, version: framework.version }],
    }));
    setFrameworkToTie("");
  }

  async function handleUntie(frameworkId: string) {
    const response = await call(
      () => fetch(`/api/frameworks/${frameworkId}/review-group`, { method: "DELETE" }),
      "Failed to untie the Framework",
    );
    if (response) {
      apply((current) => ({ ...current, frameworks: current.frameworks.filter((f) => f.id !== frameworkId) }));
    }
  }

  async function handleDelete() {
    const response = await call(
      () => fetch(`/api/review-groups/${group.id}`, { method: "DELETE" }),
      "Failed to delete the Review Group",
    );
    if (response) onDeleted?.();
  }

  return (
    <div className="in">
      <h2 id={headingId}>{group.name}</h2>
      {error && (
        <p role="alert" className="ferr">
          {error}
        </p>
      )}

      {group.frameworks.length > 0 && group.members.length === 0 && <ReviewGroupEmptyWarning />}

      <form onSubmit={handleSave} className="sec">
        <label className="field">
          Name
          <input className="inp" value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="field">
          Description
          <textarea className="inp" placeholder="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <div>
          <button type="submit" className="hc-btn primary sm">
            Save
          </button>
        </div>
      </form>

      <section aria-labelledby="review-group-members" className="sec">
        <h3 id="review-group-members">Members</h3>
        {group.members.length === 0 ? (
          <p className="hint">No members yet.</p>
        ) : (
          <ul>
            {group.members.map((member) => (
              <li key={member.id} className="li">
                <span>
                  <span className="av" aria-hidden="true">
                    {initials(member.name)}
                  </span>{" "}
                  <span>{member.name}</span> <span className="hint">({member.email})</span>
                </span>
                <button type="button" className="hc-btn sm" onClick={() => handleRemoveMember(member.id)} aria-label={`Remove ${member.name}`}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={handleAddMember} className="addrow">
          <select aria-label="User to add" className="inp" value={userToAdd} onChange={(event) => setUserToAdd(event.target.value)}>
            <option value="">Add a member…</option>
            {addableUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} ({user.email})
              </option>
            ))}
          </select>
          <button type="submit" className="hc-btn sm" disabled={!userToAdd}>
            Add member
          </button>
        </form>
        <p className="hint">An Internal Auditor can&apos;t be a member, so none is offered.</p>
      </section>

      <section aria-labelledby="review-group-frameworks" className="sec">
        <h3 id="review-group-frameworks">Tied Frameworks</h3>
        {group.frameworks.length === 0 ? (
          <p className="hint">Not tied to any Framework.</p>
        ) : (
          <ul>
            {group.frameworks.map((framework) => {
              const systems = systemsByFramework?.[framework.id];
              return (
                <li key={framework.id} className="li">
                  <span>
                    <span>{frameworkLabel(framework)}</span>
                    {systems !== undefined && (
                      <span className="hint">
                        {" "}
                        {systems} {systems === 1 ? "System" : "Systems"} in scope
                      </span>
                    )}
                  </span>
                  <button type="button" className="hc-btn sm" onClick={() => handleUntie(framework.id)} aria-label={`Untie ${frameworkLabel(framework)}`}>
                    Untie
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form onSubmit={handleTie} className="addrow">
          <select aria-label="Framework to tie" className="inp" value={frameworkToTie} onChange={(event) => setFrameworkToTie(event.target.value)}>
            <option value="">Tie a Framework…</option>
            {tieableFrameworks.map((framework) => (
              <option key={framework.id} value={framework.id}>
                {frameworkLabel(framework)}
              </option>
            ))}
          </select>
          <button type="submit" className="hc-btn sm" disabled={!frameworkToTie}>
            Tie Framework
          </button>
        </form>
        <p className="hint">A Framework has at most one group, and the base Framework can&apos;t be tied; only Frameworks with no group are offered.</p>
      </section>

      <section className="sec">
        <h3>Delete</h3>
        <p className="hint">A Review Group can only be deleted once it is not tied to any Framework.</p>
        <div className="foot">
          {onClose && (
            <button type="button" className="hc-btn" onClick={onClose}>
              Close
            </button>
          )}
          <button type="button" className="hc-btn danger" onClick={handleDelete}>
            Delete Review Group
          </button>
        </div>
      </section>
    </div>
  );
}
