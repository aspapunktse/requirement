"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

/**
 * An Internal Auditor's button to create the Corrective Action of an existing Nonconformity (#586). Only
 * rendered where the server says it can be created; the server checks the role and the Check-up again.
 */
export function CreateCorrectiveActionControl({ checkUpId }: { checkUpId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/check-ups/${checkUpId}/corrective-action`, { method: "POST" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? "Failed to create the Corrective Action");
        return;
      }
      router.push(`/corrective-actions/${result.correctiveAction.id}`);
    } catch {
      setError("Failed to create the Corrective Action: the request didn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="primary" disabled={busy} onClick={() => void create()}>
        Create Corrective Action
      </Button>
      {error && (
        <p role="alert" className="text-sm text-rg-danger">
          {error}
        </p>
      )}
    </div>
  );
}
