"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * One write from a panel of the Business Service register (#652): sends JSON, shows the server's own refusal text, and refreshes the
 * page's server data when it worked. `send` resolves to whether it worked, so a form can clear itself only then.
 */
export function useSend(fallback: string) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(url: string, method: "POST" | "PATCH", body?: unknown): Promise<boolean> {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(url, { method, headers: { "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(answer.error ?? fallback);
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError(fallback);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { send, error, busy, setError };
}

/** An empty box is not zero: it is sent as a missing number and refused. */
export const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
