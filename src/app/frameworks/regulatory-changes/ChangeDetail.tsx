import Link from "next/link";
import { formatDay } from "@/lib/format";
import type { RegulatoryChangeImpactView } from "@/lib/regulatory-change-impact";
import { STATUS_LABELS } from "@/lib/regulatory-change-rules";
import type { RegulatoryChangeView } from "@/lib/regulatory-changes";
import { DecisionForm } from "./DecisionForm";
import { ImpactPreview, impactTotals } from "./ImpactPreview";
import { StateChip, dueText } from "./StateChip";
import { VersionLink } from "./VersionLink";

/**
 * One Regulatory Change (#632): decision, closure, impact preview, facts and history. The register's panel, the Framework Owner view
 * and the change's own page all show this. A linked Draft the viewer can't see stays a marker here too: nothing about it is told.
 */
export function ChangeDetail({
  change,
  preview,
  canStartDraft,
  headed = true,
  expanded = false,
}: {
  change: RegulatoryChangeView;
  preview: RegulatoryChangeImpactView | null;
  /** The viewer may use the New Framework form. */
  canStartDraft: boolean;
  /** Show the title; the change's own page has it as its heading already. */
  headed?: boolean;
  /** Open the facts and history too. */
  expanded?: boolean;
}) {
  return (
    <div className="rc-detail-body">
      <div className="rc-head">
        {headed && <h3>{change.title}</h3>}
        <StateChip change={change} />
        {change.canEdit && (
          <Link className="hc-btn" href={`/frameworks/regulatory-changes/${change.id}/edit`}>
            Edit
          </Link>
        )}
      </div>

      <section className="rc-sec" aria-label="Applicability">
        <h4>Applicability</h4>
        <Decision change={change} />
      </section>

      <section className="rc-sec" aria-label="Closure">
        <h4>Closure</h4>
        <Closure change={change} canStartDraft={canStartDraft} />
      </section>

      <details open={expanded || change.status !== "AWAITING_DECISION"}>
        <summary>
          Impact preview
          {preview?.state === "ready" && (
            <small>
              {impactTotals(preview).differences} differences · {impactTotals(preview).affected} affected
            </small>
          )}
        </summary>
        {preview?.state === "ready" ? (
          <ImpactPreview preview={preview} />
        ) : (
          <p className="rc-muted">
            {change.linkedVersion === null ? "No revised version is linked, so there is nothing to compare." : "You can't see the versions to compare."}
          </p>
        )}
      </details>

      <details open={expanded}>
        <summary>The change</summary>
        <dl className="rc-kv">
          <dt>Framework</dt>
          <dd>{change.framework.label}</dd>
          <dt>Official source</dt>
          <dd>
            <a href={change.sourceUrl} target="_blank" rel="noreferrer noopener">
              {change.sourceUrl}
            </a>
          </dd>
          <dt>Publication date</dt>
          <dd>{formatDay(change.publicationDate)}</dd>
          <dt>Effective date</dt>
          <dd>{formatDay(change.effectiveDate)}</dd>
          <dt>Response owner</dt>
          <dd>
            {change.owner.name}
            {change.owner.deactivated ? " (deactivated)" : ""}
          </dd>
          <dt>Action deadline</dt>
          <dd>
            {formatDay(change.actionDeadline)}
            {change.closedAt && <span className="rc-muted"> · {dueText(change)}</span>}
          </dd>
          <dt>Summary</dt>
          <dd className="rc-pre">{change.summary}</dd>
        </dl>
      </details>

      <details open={expanded}>
        <summary>History</summary>
        <ul className="rc-history">
          {change.history.map((entry) => (
            <li key={entry.id}>
              <b>{entry.detail}</b> · {entry.actorName ?? "Someone"}
              <small>{entry.createdAt.slice(0, 16).replace("T", " ")}</small>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Decision({ change }: { change: RegulatoryChangeView }) {
  if (change.decision) {
    return (
      <div className={`rc-note ${change.status === "APPLIES" ? "ok" : ""}`}>
        <b>{STATUS_LABELS[change.status]}</b> · decided by {change.decision.decidedByName} on {formatDay(change.decision.decidedAt)}
        <p className="rc-pre">{change.decision.reason}</p>
      </div>
    );
  }
  if (change.canDecide) return <DecisionForm key={change.id} changeId={change.id} />;
  return <p className="rc-note">Waiting for a Compliance Manager or the Framework Owner to decide.</p>;
}

function Closure({ change, canStartDraft }: { change: RegulatoryChangeView; canStartDraft: boolean }) {
  const linked = change.linkedVersion;
  const coverage = linked?.visible ? <Link href={`/frameworks/${linked.id}/coverage`}>{linked.label}</Link> : null;

  if (change.status === "AWAITING_DECISION") {
    return (
      <p className="rc-note">
        Not decided yet. Not applicable closes the change at once; Applies keeps it open until the revised version of {change.framework.label} is published.
      </p>
    );
  }
  if (change.status === "NOT_APPLICABLE") {
    return (
      <p className="rc-note ok">
        Closed{change.closedAt ? ` on ${formatDay(change.closedAt)}` : ""} as Not applicable. Nothing is published.
      </p>
    );
  }
  if (change.closedAt) {
    return (
      <p className="rc-note ok">
        {coverage ? <>Closed by publication of {coverage}</> : "Closed on publication"} on {formatDay(change.closedAt)}.
      </p>
    );
  }
  return (
    <>
      {change.overdue && (
        <p className="rc-note bad">
          <b>Overdue.</b> The deadline was {formatDay(change.actionDeadline)}; it stays open until the version is published.
        </p>
      )}
      <p className="rc-note warn">
        {linked === null ? (
          "No version is linked."
        ) : !linked.visible ? (
          "A Draft version you can't see is linked."
        ) : (
          <>
            Linked: {coverage}
            {!linked.published && " (Draft). Publishing it closes this change."}
          </>
        )}
      </p>
      {change.canLink && <VersionLink key={change.id} changeId={change.id} options={change.linkableVersions} linkedId={linked?.visible ? linked.id : null} />}
      {change.canLink && linked === null && change.linkableVersions.length === 0 && canStartDraft && (
        <p>
          <Link className="hc-btn" href="/frameworks/new">
            New Framework
          </Link>
        </p>
      )}
    </>
  );
}
