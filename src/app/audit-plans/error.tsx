"use client";

import "@/app/home/home.css";
import "./audit-planning.css";

/** Shown when the Audit Plan page can't be loaded (#640); "Try again" asks Next.js to render it again. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="hc ap">
      <div role="alert" className="ap-note bad">
        <b>Could not load the Audit Plan.</b> Nothing was changed.{" "}
        <button type="button" className="hc-btn" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </div>
  );
}
