"use client";

import { useState } from "react";
import type { CoverageView } from "./coverage-types";
import type { Mutate } from "./RequirementDrawer";
import { formatDate } from "./coverage-logic";

/**
 * The OSCAL Mapping Collection of the Framework (#472): where its sign-off stands, the Framework Owner's "Sign off" action, and
 * the download. Only the Framework's owner can sign off (`POST /api/frameworks/[id]/mapping-sign-off`); a refusal is shown and
 * nothing changes. Only reviewed mappings are in the download, so mappings added or changed since the last sign-off show as
 * "changed since sign-off" until it is given again.
 */
export function MappingCollectionCard({ view, mutate, pending }: { view: CoverageView; mutate: Mutate; pending: boolean }) {
  const { framework, mappingSignOff: signOff } = view;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unreviewed = signOff.total - signOff.reviewed;

  async function sign() {
    setBusy(true);
    setError(null);
    const failure = await mutate({ path: `/api/frameworks/${framework.id}/mapping-sign-off`, method: "POST" }, "Mapping Collection signed off");
    setBusy(false);
    if (failure) setError(failure);
  }

  const headline =
    signOff.status === "none"
      ? "Not signed off"
      : signOff.status === "current"
        ? `Signed off${signOff.by ? ` by ${signOff.by}` : ""}${signOff.at ? ` on ${formatDate(signOff.at)}` : ""}`
        : `Changed since sign-off${signOff.by && signOff.at ? ` (signed off by ${signOff.by} on ${formatDate(signOff.at)})` : ""}`;

  return (
    <section className="hc-card cv-signoff" aria-label="OSCAL Mapping Collection">
      <h2>OSCAL Mapping Collection</h2>
      <p className="cv-muted">
        The Control Mappings of this Framework as an OSCAL mapping from the Control Library to the Framework&rsquo;s catalog. Each mapping&rsquo;s relationship is the default of its Coverage
        (Full superset of, Partial intersects with) unless a person chose another. Only mappings the Framework Owner has signed off are exported.
        {!signOff.canSignOff && " Only the Framework Owner can sign off, on a Published Framework."}
      </p>
      <p role="status" className="cv-first-count">
        {headline}: {signOff.reviewed} of {signOff.total} {signOff.total === 1 ? "mapping" : "mappings"} reviewed
        {unreviewed > 0 && signOff.total > 0 ? `, ${unreviewed} not` : ""}
      </p>
      <div className="cv-signoff-actions">
        {signOff.canSignOff && (
          <button type="button" className="hc-btn primary sm" disabled={busy || pending || signOff.total === 0 || signOff.status === "current"} onClick={() => void sign()}>
            {busy ? "Signing off…" : signOff.status === "none" ? "Sign off mappings" : "Sign off again"}
          </button>
        )}
        {framework.status === "PUBLISHED" && signOff.reviewed > 0 && (
          <a href={`/api/frameworks/${framework.id}/oscal-mapping-collection`} className="hc-btn sm" download>
            Download OSCAL Mapping Collection
          </a>
        )}
      </div>
      {error && (
        <p role="alert" className="cv-owner-err">
          {error}
        </p>
      )}
    </section>
  );
}
