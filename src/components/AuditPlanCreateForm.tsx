"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

/** The minimal form that starts the Audit Plan of a year (#638): a year and how many audits the plan holds. */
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
    <form onSubmit={submit} className="flex max-w-sm flex-col gap-2 border-t border-rg-line pt-4">
      <h2 className="text-base">Start an Audit Plan</h2>
      <label className="flex flex-col gap-1 text-sm">
        Year
        <input type="number" min={2000} max={2100} className="rounded border border-rg-control p-2" value={year} onChange={(event) => setYear(event.target.value)} required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Audits the plan holds
        <input type="number" min={1} max={200} className="rounded border border-rg-control p-2" value={capacity} onChange={(event) => setCapacity(event.target.value)} required />
      </label>
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Creating…" : "Create draft"}
      </Button>
    </form>
  );
}
