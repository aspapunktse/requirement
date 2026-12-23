"use client";

import { Button } from "@/components/ui/Button";

/** Shown when an AI use case page can't be loaded (#656); "Try again" asks Next.js to render it again. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-4xl p-6">
      <p className="mb-3 text-rg-danger">Could not load the AI use cases. Nothing was changed.</p>
      <Button onClick={() => reset()}>Try again</Button>
    </div>
  );
}
