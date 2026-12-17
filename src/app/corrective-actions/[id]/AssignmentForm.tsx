"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm";

/**
 * The Internal Auditor's controls on a Corrective Action (#587): who it is assigned to and its remediation due date. Both are saved
 * together with PATCH /api/corrective-actions/[id]; the server decides eligibility and refuses a past date, and its message is shown.
 * `assignees` are the eligible Users for the action's target; a current assignee who is no longer eligible is kept as the selected
 * value, marked, until the auditor picks someone else.
 */
export function AssignmentForm({
  actionId,
  assignees,
  current,
  dueDate,
}: {
  actionId: string;
  assignees: { id: string; name: string }[];
  current: { id: string; name: string; eligible: boolean } | null;
  dueDate: string | null;
}) {
  const router = useRouter();
  const [assigneeId, setAssigneeId] = useState(current?.id ?? "");
  const [due, setDue] = useState(dueDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const staleCurrent = current && !current.eligible ? current : null;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    // Send only what changed: resending the current assignee would have the server re-check an assignee who is no longer eligible.
    const body: { assigneeId?: string | null; dueDate?: string | null } = {};
    if (assigneeId !== (current?.id ?? "")) body.assigneeId = assigneeId === "" ? null : assigneeId;
    if (due !== (dueDate ?? "")) body.dueDate = due === "" ? null : due;
    if (Object.keys(body).length === 0) {
      setError("Nothing to save");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/corrective-actions/${actionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(typeof body.error === "string" ? body.error : "Failed to save");
        return;
      }
      router.refresh();
    } catch {
      setError("Failed to save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label="Assignment" onSubmit={(event) => void save(event)} className="mb-6 flex flex-wrap items-end gap-3 text-sm">
      <label className="flex flex-col gap-1">
        Assignee
        <select className={FIELD} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
          <option value="">Unassigned</option>
          {staleCurrent && <option value={staleCurrent.id}>{staleCurrent.name} (no longer eligible)</option>}
          {assignees.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        Due date
        <input type="date" className={FIELD} value={due} onChange={(event) => setDue(event.target.value)} />
      </label>
      <Button type="submit" variant="primary" disabled={busy}>
        Save
      </Button>
      {error && (
        <p role="alert" className="basis-full text-rg-danger">
          {error}
        </p>
      )}
    </form>
  );
}
