"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type BoundaryReleaseRow = {
  id: string;
  number: number;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  sha256: string;
  systemCount: number;
};

const day = (iso: string) => iso.slice(0, 10);

/**
 * The Boundary's releases (#470), newest first: number, date, who made it, how many counted Systems it holds, the start of the zip's
 * SHA-256 and, for the roles that may download (`canDownload`), a download link. For the Boundary Owner, a Compliance Manager or an Admin (`canMake`) also "Make Boundary release", which
 * first cuts a new OSCAL Release of every counted System, so the Boundary captures one point in time. Releases are never edited or deleted.
 */
export function BoundaryReleases({
  boundaryId,
  releases,
  canMake,
  canDownload = canMake,
  number,
}: {
  boundaryId: string;
  releases: BoundaryReleaseRow[];
  canMake: boolean;
  canDownload?: boolean;
  number?: number;
}) {
  const router = useRouter();
  const [making, setMaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setMaking(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/compliance-boundaries/${boundaryId}/oscal-releases`,
        { method: "POST" },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(
          typeof body?.error === "string"
            ? body.error
            : "Failed to make the Boundary release",
        );
        return;
      }
      router.refresh();
    } catch {
      setError("Failed to make the Boundary release");
    } finally {
      setMaking(false);
    }
  }

  return (
    <section className="hc-card" id="releases" aria-labelledby="cb-releases-h">
      <div className="hc-card-h">
        <h2 id="cb-releases-h">
          {number !== undefined && (
            <span className="cb-no" aria-hidden="true">
              {number}
            </span>
          )}
          Boundary releases
        </h2>
        {canMake && (
          <button
            type="button"
            className="hc-btn"
            disabled={making}
            onClick={make}
          >
            {making ? "Making Boundary release…" : "Make Boundary release"}
          </button>
        )}
      </div>
      <div className="hc-card-b cb">
        <p className="cb-prose">
          A Boundary release keeps the whole Boundary as it was on one day,
          unchanged: a new OSCAL Release of every counted System, the shared
          Component Definitions, the Statement of Applicability (CSV and print
          form) and a hash of every file. Releases are kept for good.
        </p>
        {!canDownload && releases.length > 0 && (
          <p className="cb-prose">
            Only the Boundary Owner, a Compliance Manager or an Admin can
            download a Boundary release.
          </p>
        )}
        {error && (
          <p role="alert" className="cb-error">
            {error}
          </p>
        )}
        {releases.length === 0 ? (
          <p className="cb-empty">No Boundary release has been made yet.</p>
        ) : (
          <table className="cb-st-table">
            <thead>
              <tr>
                <th>Release</th>
                <th>Date</th>
                <th>By</th>
                <th>Systems</th>
                <th>SHA-256</th>
                <th>
                  <span className="sr-only">Download</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {releases.map((release) => (
                <tr key={release.id}>
                  <td>Release {release.number}</td>
                  <td>{day(release.createdAt)}</td>
                  <td>{release.createdBy?.name ?? "Unknown"}</td>
                  <td>{release.systemCount}</td>
                  <td>
                    <code title={release.sha256}>
                      {release.sha256.slice(0, 12)}
                    </code>
                  </td>
                  <td>
                    {canDownload && (
                      <a
                        href={`/api/compliance-boundaries/${boundaryId}/oscal-releases/${release.number}`}
                        download
                        aria-label={`Download Boundary release ${release.number}`}
                      >
                        Download
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
