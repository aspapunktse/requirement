import { ENTRY_KIND_LABEL } from "@/lib/audit-plan-rules";
import { formatDay } from "@/lib/format";
import type { AuditPack } from "@/lib/audit-pack-rules";

/**
 * The export pack as a document (#640), for the print dialog ("Save as PDF"), the way a Leadership Report is (#644): a cover, the approved
 * plan's ranked areas with their score, then each selected signed-off Workpaper. Plain black on white, A4 (`audit-planning.css`). It holds
 * only what the pack holds: the frozen plan and the signed revision of each Workpaper.
 */
export function PrintAuditPack({ pack, organizationName }: { pack: AuditPack; organizationName?: string | null }) {
  const { plan } = pack;
  return (
    <article className="ap-doc" aria-label="Audit pack">
      <h1>
        Audit Plan {plan.year}, revision {plan.revision}
      </h1>
      <p className="ap-doc-note">Pack for an external auditor: the approved plan and the signed-off Workpapers selected for it.</p>
      <dl>
        {organizationName && (
          <>
            <dt>Organization</dt>
            <dd>{organizationName}</dd>
          </>
        )}
        {pack.recipient && (
          <>
            <dt>For</dt>
            <dd>{pack.recipient}</dd>
          </>
        )}
        {pack.purpose && (
          <>
            <dt>Purpose</dt>
            <dd>{pack.purpose}</dd>
          </>
        )}
        <dt>Plan approved</dt>
        <dd>
          {plan.approvedAt ? formatDay(plan.approvedAt) : "—"}
          {plan.approvedByName ? ` by ${plan.approvedByName}` : ""}
        </dd>
        <dt>Audits in the plan</dt>
        <dd>{plan.capacity}</dd>
        <dt>Built</dt>
        <dd>
          {formatDay(pack.builtAt)} by {pack.builtByName}
        </dd>
      </dl>

      <h2>The plan, ranked</h2>
      <p className="ap-doc-note">Scores and ranks are those frozen at approval. Score = criticality × 8 + open Nonconformities (up to 5) × 6 + months since the last Internal Audit (up to 24) × 1.25.</p>
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Area</th>
            <th>Criticality</th>
            <th>Open Nonconformities</th>
            <th>Months since audit</th>
            <th>Score</th>
            <th>In plan</th>
            <th>Quarter</th>
            <th>Internal Audit</th>
          </tr>
        </thead>
        <tbody>
          {plan.entries.map((entry) => (
            <tr key={`${entry.rank}-${entry.name}`}>
              <td>{entry.rank}</td>
              <td>
                {entry.name}
                <br />
                <span className="ap-doc-note">{ENTRY_KIND_LABEL[entry.kind]}</span>
                {entry.override && (
                  <div className="ap-doc-note">
                    Overridden from score rank {entry.scoreRank}: {entry.override.reason}
                  </div>
                )}
              </td>
              <td>{entry.parts.criticality}</td>
              <td>{entry.parts.openNonconformities}</td>
              <td>{entry.parts.monthsSinceAudit ?? "never audited"}</td>
              <td>{entry.parts.score}</td>
              <td>{entry.inPlan ? "Yes" : "Below the line"}</td>
              <td>{entry.plannedQuarter === null ? "—" : `Q${entry.plannedQuarter}`}</td>
              <td>{entry.audit ? `${entry.audit.title} (${entry.audit.status.toLowerCase()})` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Signed-off Workpapers ({pack.workpapers.length})</h2>
      {pack.workpapers.length === 0 && <p>No Workpaper was selected for this pack.</p>}
      {pack.workpapers.map((workpaper) => (
        <section key={workpaper.id} className="ap-doc-wp">
          <h3>
            {workpaper.entryName ?? workpaper.auditTitle} <span className="ap-doc-note">· {workpaper.auditTitle}</span>
          </h3>
          <p className="ap-doc-note">
            Prepared by {workpaper.preparedByName}. Signed off by {workpaper.signedOffByName ?? "—"}
            {workpaper.signedOffAt ? ` on ${formatDay(workpaper.signedOffAt)}` : ""}.
          </p>
          <p>
            <b>Scope:</b> {workpaper.scope}
          </p>
          <p>
            <b>Population:</b> {workpaper.population || "none"} · <b>Sample size:</b> {workpaper.sampleSize ?? "none"}
          </p>
          <p>
            <b>Sample rationale:</b> {workpaper.sampleRationale}
          </p>
          <p>
            <b>Conclusion:</b> {workpaper.conclusion || "none"}
          </p>
          <p>
            <b>Evidence references:</b>
          </p>
          {workpaper.evidenceReferences.length === 0 ? (
            <p>none</p>
          ) : (
            <ul>
              {workpaper.evidenceReferences.map((reference, index) => (
                <li key={index}>
                  {reference.url}
                  {reference.note ? ` (${reference.note})` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  );
}
