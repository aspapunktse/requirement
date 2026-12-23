"use client";

import { Button } from "@/components/ui/Button";

export default function CheckUpError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-rg-danger">
        Failed to load the Check-up
      </p>
      <Button variant="outline" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
