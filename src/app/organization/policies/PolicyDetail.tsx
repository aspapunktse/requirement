"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { PolicyView } from "@/lib/organization-policies";
import type { PolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { Acknowledge, OwnerAcknowledgementList } from "./Acknowledge";
import { DecisionForm } from "./DecisionForm";
import { DraftCopy } from "./DraftCopy";
import { DraftForm } from "./DraftForm";
import { PolicyForm } from "./PolicyForm";
import { PolicyHistory } from "./PolicyHistory";
import { ReviewPanel } from "./ReviewPanel";
import { SubmitDraft } from "./SubmitDraft";
import { VersionDetails } from "./VersionDetails";
import type { PolicyChoices } from "./policy-types";

const day = (iso: string) => formatDay(`${iso}T00:00:00.000Z`);

/** The one sentence at the top of the panel: what, if anything, the reader should do next. */
function nextStep(policy: PolicyView, acknowledgements?: PolicyAcknowledgements | null): string | null {
  if (acknowledgements?.mine?.open) return `Read version ${acknowledgements.mine.label} and acknowledge it.`;
  if (policy.submitted?.canDecide) return `Version ${policy.submitted.label ?? ""} waits for your decision.`.replace("  ", " ");
  if (policy.review?.canComplete) return policy.review.state === "OVERDUE" ? "The review is overdue: complete it below." : "The review is open: complete it below.";
  return null;
}

/**
 * The selected policy as a panel beside the register (#613, design A). Sections, each shown only to those it is for: the current
 * version with the reader's acknowledgement, the owner's review, a version waiting for approval, the draft, every approved version,
 * who has acknowledged, the history, and the edit form. Everything refreshes the server data through `router.refresh()`.
 */
export function PolicyDetail({ policy, choices, acknowledgements }: { policy: PolicyView; choices: PolicyChoices | null; acknowledgements?: PolicyAcknowledgements | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const refresh = () => router.refresh();
  const step = nextStep(policy, acknowledgements);

  return (
    <div className="pl-panel">
      <div className="pl-head">
        <h3>{policy.title}</h3>
        <div className="pl-chips">
          {policy.currentLabel && <StatusChip tone="success">Version {policy.currentLabel}</StatusChip>}
          {policy.awaitingApproval && <StatusChip tone="accent">Awaiting approval</StatusChip>}
          {policy.hasDraft && <StatusChip tone="neutral">Draft</StatusChip>}
          {policy.review?.state === "OVERDUE" && <StatusChip tone="danger">Review overdue</StatusChip>}
          {policy.review?.state === "DUE" && <StatusChip tone="warn">Review due {policy.review.nextOn ? day(policy.review.nextOn) : ""}</StatusChip>}
        </div>
      </div>

      <dl className="pl-kv">
        <dt>Owner</dt>
        <dd>
          {policy.owner.name} {policy.owner.deactivated && <span className="pl-tag">deactivated</span>}
        </dd>
        <dt>Readers</dt>
        <dd>{policy.readersLabel}</dd>
        <dt>Review every</dt>
        <dd>{policy.cadenceMonths} months</dd>
        {policy.review?.nextOn && (
          <>
            <dt>Next review</dt>
            <dd>{day(policy.review.nextOn)}</dd>
          </>
        )}
        <dt>Controls</dt>
        <dd>
          {policy.controls.map((control, index) => (
            <span key={control.id}>
              {index > 0 && ", "}
              <Link href={`/controls/${encodeURIComponent(control.code)}`} title={control.title}>
                {control.code}
              </Link>
            </span>
          ))}
        </dd>
      </dl>

      {step && (
        <p className="pl-note warn" role="status">
          <b>Next step</b> · {step}
        </p>
      )}
      {policy.owner.deactivated && <p className="pl-note bad">The owner is deactivated, so a Compliance Manager or an Admin completes the review. Name a new owner under Edit the policy.</p>}

      {policy.current ? (
        <section className="pl-sec" aria-labelledby="pl-current-h">
          <h4 id="pl-current-h">Current version</h4>
          <VersionDetails policyId={policy.id} version={policy.current} />
          {acknowledgements?.mine && <Acknowledge policyId={policy.id} mine={acknowledgements.mine} onDone={refresh} />}
        </section>
      ) : (
        <p className="muted">No version is in force yet.</p>
      )}

      {policy.review && (
        <section className="pl-sec" aria-labelledby="pl-review-h">
          <h4 id="pl-review-h">Owner review</h4>
          <ReviewPanel policyId={policy.id} review={policy.review} onDone={refresh} />
        </section>
      )}

      {policy.canEditDraft && policy.submitted && (
        <section className="pl-sec" aria-labelledby="pl-submitted-h">
          <h4 id="pl-submitted-h">Waiting for approval</h4>
          <VersionDetails policyId={policy.id} version={policy.submitted} />
          {policy.submitted.canDecide ? (
            <DecisionForm policyId={policy.id} versionId={policy.submitted.id} onDone={refresh} />
          ) : (
            <p className="muted">An Admin other than the one who submitted this version approves it or sends it back. It can&apos;t be edited meanwhile.</p>
          )}
        </section>
      )}

      {policy.canEditDraft && !(policy.submitted && !policy.draft) && (
        <section className="pl-sec" aria-labelledby="pl-draft-h">
          <h4 id="pl-draft-h">Draft version</h4>
          {!policy.draft && <p className="muted">There is no draft. Start one with the link to the new version of the document.</p>}
          {policy.draft?.returnReason && (
            <p className="pl-note bad" role="status">
              Sent back by an Admin: {policy.draft.returnReason}
            </p>
          )}
          {/* Keyed on the saved text, not updatedAt: attaching or removing the copy also bumps updatedAt, and a remount then would drop unsaved edits. */}
          <DraftForm key={policy.draft ? `${policy.draft.id}|${policy.draft.documentUrl}|${policy.draft.summary ?? ""}` : "none"} policyId={policy.id} draft={policy.draft} onDone={refresh} />
          {policy.draft && (
            <>
              <DraftCopy policyId={policy.id} versionId={policy.draft.id} copy={policy.draft.copy} onDone={refresh} />
              <SubmitDraft policyId={policy.id} draft={policy.draft} onDone={refresh} />
              <p className="muted">Started by {policy.draft.authorName}. A draft stays editable until it is submitted for approval.</p>
            </>
          )}
        </section>
      )}

      {policy.canEditDraft && policy.approved.length > 0 && (
        <section className="pl-sec" aria-labelledby="pl-versions-h">
          <h4 id="pl-versions-h">Versions</h4>
          {policy.approved.map((version) => (
            <details key={version.id} open={version.status === "SCHEDULED"}>
              <summary>
                {version.label} · {version.publishedOn} · {version.status === "CURRENT" ? "current" : version.status === "SCHEDULED" ? "not yet in force" : "replaced"}
              </summary>
              <VersionDetails policyId={policy.id} version={version} />
            </details>
          ))}
        </section>
      )}

      {policy.current && acknowledgements?.owner && (
        <section className="pl-sec" aria-labelledby="pl-ack-h">
          <h4 id="pl-ack-h">Acknowledgements</h4>
          <OwnerAcknowledgementList owner={acknowledgements.owner} />
        </section>
      )}

      {policy.canEditDraft && (
        <section className="pl-sec" aria-labelledby="pl-history-h">
          <h4 id="pl-history-h">History</h4>
          <PolicyHistory entries={policy.history} />
        </section>
      )}

      {policy.canEdit && choices && (
        <section className="pl-sec" aria-labelledby="pl-edit-h">
          <h4 id="pl-edit-h">Edit the policy</h4>
          {editing ? (
            <PolicyForm
              policy={policy}
              choices={choices}
              onCancel={() => setEditing(false)}
              onDone={() => {
                setEditing(false);
                refresh();
              }}
            />
          ) : (
            <div className="pl-actions">
              <button type="button" className="hc-btn" onClick={() => setEditing(true)}>
                Edit policy
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
