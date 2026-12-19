import type { PolicyVersionView } from "@/lib/organization-policies";
import { formatFileSize } from "@/lib/system-document-file";

const STATUS_TEXT = { AWAITING: "Awaiting approval", CURRENT: "Current", SCHEDULED: "Approved, not yet in force", SUPERSEDED: "Replaced" } as const;

/** A submitted or approved version (#611): its number, status, link, retained copy and dates. Read-only: an approved version never changes. */
export function VersionDetails({ policyId, version }: { policyId: string; version: PolicyVersionView }) {
  return (
    <dl className="pl-about">
      <div>
        <dt>Version</dt>
        <dd>
          {version.label ?? "Not numbered yet"} <span className="pl-tag">{STATUS_TEXT[version.status]}</span>
          {version.revision && <span className="muted"> {version.revision === "MAJOR" ? "major revision" : "minor revision"}</span>}
        </dd>
      </div>
      <div>
        <dt>Document</dt>
        <dd>
          <a href={version.documentUrl} target="_blank" rel="noreferrer noopener">
            {version.documentUrl}
          </a>
        </dd>
      </div>
      <div>
        <dt>Retained copy</dt>
        <dd>
          {version.copy ? (
            <>
              <a href={`/api/organization/policies/${policyId}/versions/${version.id}/file`}>{version.copy.fileName}</a> <span className="muted">({formatFileSize(version.copy.size)})</span>
            </>
          ) : (
            "None"
          )}
        </dd>
      </div>
      {version.summary && (
        <div>
          <dt>What changed</dt>
          <dd>{version.summary}</dd>
        </div>
      )}
      {version.submittedByName && (
        <div>
          <dt>Submitted</dt>
          <dd>
            {version.submittedByName}
            {version.submittedAt && <span className="muted"> on {version.submittedAt.slice(0, 10)}</span>}
          </dd>
        </div>
      )}
      {version.approvedByName && (
        <div>
          <dt>Approved</dt>
          <dd>
            {version.approvedByName}
            {version.approvedAt && <span className="muted"> on {version.approvedAt.slice(0, 10)}</span>}
          </dd>
        </div>
      )}
      {version.publishedOn && (
        <div>
          <dt>Published</dt>
          <dd>{version.publishedOn}</dd>
        </div>
      )}
      {version.nextReviewOn && (
        <div>
          <dt>Next review</dt>
          <dd>{version.nextReviewOn}</dd>
        </div>
      )}
    </dl>
  );
}
