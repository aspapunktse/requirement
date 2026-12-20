"use client";

import { useState } from "react";

/**
 * Downloads the processing register as CSV (#648). The file holds only what `GET /api/processing-activities/export` returns for the
 * acting User. Fetched rather than linked, so a refusal or a failure shows here instead of as a raw error page.
 */
export function ExportPanel() {
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  async function download() {
    setState("loading");
    try {
      const response = await fetch("/api/processing-activities/export");
      if (!response.ok) {
        setState("failed");
        return;
      }
      const filename = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "processing-register.csv";
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="pa-export">
      <p>
        One row per activity you can read: purpose, owner, people, retention, recipients, the Systems you can see, Information Types, Vendors,
        transfers, where it stands, and the screening and DPIA outcomes and dates of the current cycle.
      </p>
      <button type="button" className="hc-btn primary" onClick={download} disabled={state === "loading"}>
        {state === "loading" ? "Preparing the file…" : "Download the register as CSV"}
      </button>
      {state === "failed" && (
        <p role="alert" className="pa-err">
          The register could not be exported.{" "}
          <button type="button" className="hc-btn" onClick={download}>
            Try again
          </button>
        </p>
      )}
    </div>
  );
}
