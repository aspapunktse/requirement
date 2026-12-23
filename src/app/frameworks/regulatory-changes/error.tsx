"use client";

import { Button } from "@/components/ui/Button";

/** Shown when a Regulatory Change page can't be loaded (#630); "Try again" asks Next.js to render it again. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-4xl p-6">
      <p className="mb-3 text-rg-danger">Could not load the Regulatory Changes. Nothing was changed.</p>
      <Button onClick={() => reset()}>Try again</Button>
    </div>
  );
}
