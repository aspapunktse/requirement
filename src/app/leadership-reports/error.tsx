"use client";

import "@/app/home/home.css";
import "./leadership-reports.css";

/** Shown when a Leadership Reports page can't be loaded (#644); "Try again" asks Next.js to render it again. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="hc lr">
      <div role="alert" className="lr-note bad">
        <b>Could not load the Leadership Reports.</b> Nothing was changed.{" "}
        <button type="button" className="hc-btn" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </div>
  );
}
