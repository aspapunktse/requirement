"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

export type ScopeOption = { value: string; label: string };

/** The minimal form that starts a Leadership Report draft (#642): one scope (a Business Unit or a Compliance Boundary) and a month. */
export function LeadershipReportCreateForm({ businessUnits, boundaries, defaultMonth }: { businessUnits: ScopeOption[]; boundaries: ScopeOption[]; defaultMonth: string }) {
  const router = useRouter();
  const [scope, setScope] = useState("");
  const [month, setMonth] = useState(defaultMonth);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const [kind, id] = scope.split(":");
    setBusy(true);
    try {
      const response = await fetch("/api/leadership-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [kind === "bu" ? "businessUnitId" : "boundaryId"]: id, month }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error ?? "Could not create the Leadership Report");
        return;
      }
      router.push(`/leadership-reports/${body.report.id}`);
    } catch {
      setError("Could not create the Leadership Report");
    } finally {
      setBusy(false);
    }
  }

  if (businessUnits.length === 0 && boundaries.length === 0) {
    return <p className="text-sm text-rg-muted">You have no Business Unit or Compliance Boundary to report on.</p>;
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 border-t border-rg-line pt-4">
      <h2 className="text-base">Start a Leadership Report</h2>
      <select aria-label="Scope" className="rounded border border-rg-control p-2 text-sm" value={scope} onChange={(event) => setScope(event.target.value)} required>
        <option value="">Choose a Business Unit or Compliance Boundary</option>
        {businessUnits.length > 0 && (
          <optgroup label="Business Units">
            {businessUnits.map((option) => (
              <option key={option.value} value={`bu:${option.value}`}>
                {option.label}
              </option>
            ))}
          </optgroup>
        )}
        {boundaries.length > 0 && (
          <optgroup label="Compliance Boundaries">
            {boundaries.map((option) => (
              <option key={option.value} value={`boundary:${option.value}`}>
                {option.label}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <input aria-label="Reporting month" type="month" className="rounded border border-rg-control p-2 text-sm" value={month} onChange={(event) => setMonth(event.target.value)} required />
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
