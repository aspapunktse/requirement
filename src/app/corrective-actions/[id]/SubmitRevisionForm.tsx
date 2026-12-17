"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const FIELD = "w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm";

type ReferenceRow = { url: string; note: string };

/**
 * The assignee's submission of a revision (#588, proposal A): what was fixed, and at least one evidence reference (a link, with an
 * optional version or note). Only rendered for the current, eligible assignee while the action is Open or Returned; the server checks
 * that again and its refusal is shown. References belong to the revision: they are not added to the target's Evidence.
 */
export function SubmitRevisionForm({ actionId, resubmitting, evidenceOf }: { actionId: string; resubmitting: boolean; evidenceOf: string }) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [references, setReferences] = useState<ReferenceRow[]>([{ url: "", note: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setReference = (index: number, patch: Partial<ReferenceRow>) =>
    setReferences((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const filled = references.filter((row) => row.url.trim() !== "" || row.note.trim() !== "");
    if (description.trim() === "") return setError("Describe what you fixed");
    if (filled.length === 0) return setError("Add at least one evidence reference");
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/corrective-actions/${actionId}/revisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, references: filled.map((row) => ({ url: row.url, note: row.note.trim() === "" ? null : row.note })) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(typeof body.error === "string" ? body.error : "Failed to submit");
        return;
      }
      setDescription("");
      setReferences([{ url: "", note: "" }]);
      router.refresh();
    } catch {
      setError("Failed to submit");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form aria-label="Submit a revision" onSubmit={(event) => void submit(event)} className="mb-6 flex max-w-2xl flex-col gap-3 text-sm">
      <label className="flex flex-col gap-1">
        What did you fix?
        <textarea
          className={FIELD}
          rows={4}
          value={description}
          placeholder="Describe the change you made and how it closes the finding"
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1">
          Evidence references <span className="text-rg-muted">(at least one)</span>
        </legend>
        {references.map((reference, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-2">
            <input
              type="url"
              className={FIELD}
              aria-label={`Reference ${index + 1} URL`}
              placeholder="https://… (link to the evidence)"
              value={reference.url}
              onChange={(event) => setReference(index, { url: event.target.value })}
            />
            <input
              type="text"
              className={FIELD}
              aria-label={`Reference ${index + 1} version or note`}
              placeholder="Version or note (optional)"
              value={reference.note}
              onChange={(event) => setReference(index, { note: event.target.value })}
            />
          </div>
        ))}
        <div>
          <Button type="button" variant="outline" onClick={() => setReferences((rows) => [...rows, { url: "", note: "" }])}>
            + Add another reference
          </Button>
        </div>
        <p className="text-rg-muted">References stay with this revision. They are not added to {evidenceOf} Evidence.</p>
      </fieldset>
      {error && (
        <p role="alert" className="text-rg-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={busy}>
          {resubmitting ? "Resubmit for verification" : "Submit for verification"}
        </Button>
      </div>
    </form>
  );
}
