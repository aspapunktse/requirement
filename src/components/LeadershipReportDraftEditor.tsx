"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { MAX_COMMENTARY_LENGTH } from "@/lib/leadership-report-rules";

/** The reporting date of a draft (#642). The server checks it is inside the month and not in the future. */
export function ReportingDateForm({ reportId, reportingDate, month }: { reportId: string; reportingDate: string; month: string }) {
  const router = useRouter();
  const [value, setValue] = useState(reportingDate);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/leadership-reports/${reportId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reportingDate: value }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) setError(body.error ?? "Could not change the reporting date");
      else router.refresh();
    } catch {
      setError("Could not change the reporting date");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor="reporting-date">Reporting date</label>
      <input id="reporting-date" type="date" min={`${month}-01`} className="rounded border border-rg-control p-1" value={value} onChange={(event) => setValue(event.target.value)} required />
      <Button type="submit" disabled={busy || value === reportingDate}>
        {busy ? "Saving…" : "Change"}
      </Button>
      {error && (
        <span role="alert" className="text-rg-danger">
          {error}
        </span>
      )}
    </form>
  );
}

/** The commentary on one measure of a draft (#642). */
export function CommentaryForm({ reportId, measureKey, label, commentary }: { reportId: string; measureKey: string; label: string; commentary: string | null }) {
  const router = useRouter();
  const [text, setText] = useState(commentary ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/leadership-reports/${reportId}/measures/${measureKey}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ commentary: text }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) setError(body.error ?? "Could not save the commentary");
      else router.refresh();
    } catch {
      setError("Could not save the commentary");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-2">
      <textarea aria-label={`Commentary on ${label}`} className="rounded border border-rg-control p-2 text-sm" rows={3} maxLength={MAX_COMMENTARY_LENGTH} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={busy || text.trim() === (commentary ?? "")}>
          {busy ? "Saving…" : "Save commentary"}
        </Button>
        {error && (
          <span role="alert" className="text-sm text-rg-danger">
            {error}
          </span>
        )}
      </div>
    </form>
  );
}
