"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Links, replaces or unlinks the Draft version that answers a Regulatory Change (#631). */
export function VersionLink({ changeId, options, linkedId }: { changeId: string; options: { id: string; label: string }[]; linkedId: string | null }) {
  const router = useRouter();
  const [picked, setPicked] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const choices = options.filter((option) => option.id !== linkedId);

  async function send(method: "PUT" | "DELETE") {
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/regulatory-changes/${changeId}/version`, {
        method,
        ...(method === "PUT" && { headers: { "content-type": "application/json" }, body: JSON.stringify({ frameworkId: picked }) }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error ?? "The link could not be saved");
        return;
      }
      setPicked("");
      router.refresh();
    } catch {
      setError("The link could not be saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send("PUT");
      }}
      aria-label="Link the revised version"
      className="flex flex-wrap items-end gap-3 text-sm"
    >
      {choices.length === 0 ? (
        linkedId === null && <p className="text-rg-muted">There is no Draft Framework that supersedes this one to link.</p>
      ) : (
        <>
          <label className="flex flex-col gap-1 font-semibold text-rg-ink">
            {linkedId ? "Replace with" : "Draft version"}
            <select
              className="rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface p-2 text-sm text-rg-ink"
              value={picked}
              onChange={(event) => setPicked(event.target.value)}
              required
            >
              <option value="">Choose a Draft</option>
              {choices.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="primary" disabled={saving || picked === ""}>
            Link
          </Button>
        </>
      )}
      {linkedId && (
        <Button type="button" variant="secondary" disabled={saving} onClick={() => send("DELETE")}>
          Unlink
        </Button>
      )}
      {error && (
        <p role="alert" className="w-full text-rg-danger">
          {error}
        </p>
      )}
    </form>
  );
}
