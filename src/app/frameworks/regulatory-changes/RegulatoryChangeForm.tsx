"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { SUMMARY_MAX, TITLE_MAX } from "@/lib/regulatory-change-rules";

export type FrameworkChoice = { id: string; label: string; owners: { id: string; name: string }[] };
export type RegulatoryChangeFormValues = {
  id: string;
  frameworkId: string;
  sourceUrl: string;
  title: string;
  summary: string;
  publicationDate: string;
  effectiveDate: string;
  ownerId: string;
  actionDeadline: string;
};

const FIELD = "rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink";
const LABEL = "flex flex-col gap-1 font-semibold text-rg-ink";

/** Records or changes a Regulatory Change (#630): minimal. `change` set means an edit (PATCH; the Framework is fixed). */
export function RegulatoryChangeForm({ change, frameworks, currentUserId }: { change?: RegulatoryChangeFormValues; frameworks: FrameworkChoice[]; currentUserId: string }) {
  const router = useRouter();
  const [frameworkId, setFrameworkId] = useState(change?.frameworkId ?? "");
  const [sourceUrl, setSourceUrl] = useState(change?.sourceUrl ?? "");
  const [title, setTitle] = useState(change?.title ?? "");
  const [summary, setSummary] = useState(change?.summary ?? "");
  const [publicationDate, setPublicationDate] = useState(change?.publicationDate ?? "");
  const [effectiveDate, setEffectiveDate] = useState(change?.effectiveDate ?? "");
  const [ownerId, setOwnerId] = useState(change?.ownerId ?? "");
  const [actionDeadline, setActionDeadline] = useState(change?.actionDeadline ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const owners = frameworks.find((entry) => entry.id === frameworkId)?.owners ?? [];

  // A new Framework may not allow the chosen owner: keep them only if it does, else default to the acting User when they qualify.
  const changeFramework = (next: string) => {
    setFrameworkId(next);
    const allowed = frameworks.find((entry) => entry.id === next)?.owners ?? [];
    setOwnerId(allowed.some((user) => user.id === ownerId) ? ownerId : allowed.some((user) => user.id === currentUserId) ? currentUserId : "");
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const fields = { sourceUrl, title, summary, publicationDate, effectiveDate, ownerId, actionDeadline };
      const response = await fetch(change ? `/api/regulatory-changes/${change.id}` : "/api/regulatory-changes", {
        method: change ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(change ? fields : { frameworkId, ...fields }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "The Regulatory Change could not be saved");
        return;
      }
      router.push(`/frameworks/regulatory-changes/${body.change.id}`);
      router.refresh();
    } catch {
      setError("The Regulatory Change could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={change ? "Edit Regulatory Change" : "New Regulatory Change"} className="flex max-w-3xl flex-col gap-4 rounded-2xl border border-rg-line bg-rg-surface p-5">
      <label className={LABEL}>
        Framework
        <select className={FIELD} value={frameworkId} onChange={(event) => changeFramework(event.target.value)} disabled={change !== undefined} required>
          <option value="">Choose a Framework</option>
          {frameworks.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        Title
        <input className={FIELD} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={TITLE_MAX} required />
      </label>
      <label className={LABEL}>
        Source link
        <input className={FIELD} type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} required />
      </label>
      <label className={LABEL}>
        Summary
        <textarea className={FIELD} value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={SUMMARY_MAX} rows={4} required />
      </label>
      <label className={LABEL}>
        Publication date
        <input className={FIELD} type="date" value={publicationDate} onChange={(event) => setPublicationDate(event.target.value)} required />
      </label>
      <label className={LABEL}>
        Effective date
        <input className={FIELD} type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} required />
      </label>
      <label className={LABEL}>
        Owner
        <select className={FIELD} value={ownerId} onChange={(event) => setOwnerId(event.target.value)} required>
          <option value="">Choose an owner</option>
          {owners.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        Action deadline
        <input className={FIELD} type="date" value={actionDeadline} onChange={(event) => setActionDeadline(event.target.value)} required />
      </label>
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : change ? "Save changes" : "Record change"}
        </Button>
      </div>
    </form>
  );
}
