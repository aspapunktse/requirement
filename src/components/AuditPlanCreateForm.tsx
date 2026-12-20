"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** The form that starts the Audit Plan of a year (#638, restyled in #640): a year and how many audits the plan holds. Lives inside the `.ap` page. */
export function AuditPlanCreateForm({ defaultYear }: { defaultYear: number }) {
  const router = useRouter();
  const [year, setYear] = useState(String(defaultYear));
  const [capacity, setCapacity] = useState("8");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/audit-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: Number(year), capacity: Number(capacity) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "Could not create the Audit Plan");
        return;
      }
      router.push(`/audit-plans/${body.plan.id}`);
    } catch {
      setError("Could not create the Audit Plan");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="ap-fm" style={{ maxWidth: 360 }}>
      <label>
        Year
        <input type="number" min={2000} max={2100} value={year} onChange={(event) => setYear(event.target.value)} required />
      </label>
      <label>
        Audits the plan holds
        <input type="number" min={1} max={200} value={capacity} onChange={(event) => setCapacity(event.target.value)} required />
      </label>
      {error && (
        <p role="alert" className="ap-err">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="hc-btn primary" disabled={busy}>
          {busy ? "Creating…" : "Create draft"}
        </button>
      </div>
    </form>
  );
}
