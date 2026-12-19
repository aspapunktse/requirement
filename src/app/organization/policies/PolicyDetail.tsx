"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PolicyView } from "@/lib/organization-policies";
import type { PolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { Acknowledge, OwnerAcknowledgementList } from "./Acknowledge";
import { DecisionForm } from "./DecisionForm";
import { DraftCopy } from "./DraftCopy";
import { DraftForm } from "./DraftForm";
import { PolicyForm } from "./PolicyForm";
import { SubmitDraft } from "./SubmitDraft";
import { VersionDetails } from "./VersionDetails";
import type { PolicyChoices } from "./policy-types";

/**
 * One policy (#610, #611): its details, an edit form for Admins and Compliance Managers, the current version for every reader and,
 * for readers an Acknowledge button on it (#612) and for those who can edit the draft, who has acknowledged it, the draft (with its retained copy and the submit button), the version waiting for an Admin's
 * decision (with the decision form for an Admin who didn't submit it), the approved versions and the history.
 */
export function PolicyDetail({ policy, choices, acknowledgements }: { policy: PolicyView; choices: PolicyChoices | null; acknowledgements?: PolicyAcknowledgements | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  return (
    <div className="hc pl">
      <p className="pl-body">
        <Link href="/organization/policies">← Policies</Link>
      </p>
      <section className="hc-card" aria-labelledby="pl-detail-h">
        <div className="hc-card-h">
          <h2 id="pl-detail-h">{policy.title}</h2>
          {policy.canEdit && choices && !editing && (
            <button type="button" className="hc-btn" onClick={() => setEditing(true)}>
              Edit policy
            </button>
          )}
        </div>
        <div className="pl-body">
          {editing && choices ? (
            <PolicyForm
              policy={policy}
              choices={choices}
              onCancel={() => setEditing(false)}
              onDone={() => {
                setEditing(false);
                router.refresh();
              }}
            />
          ) : (
            <dl className="pl-about">
              <div>
                <dt>Owner</dt>
                <dd>
                  {policy.owner.name} {policy.owner.deactivated && <span className="pl-tag">deactivated</span>}
                </dd>
              </div>
              <div>
                <dt>Readers</dt>
                <dd>{policy.readersLabel}</dd>
              </div>
              <div>
                <dt>Review every</dt>
                <dd>{policy.cadenceMonths} months</dd>
              </div>
              <div>
                <dt>Organizational Controls</dt>
                <dd>
                  <ul className="pl-list">
                    {policy.controls.map((control) => (
                      <li key={control.id}>
                        <Link href={`/controls/${encodeURIComponent(control.code)}`}>{control.code}</Link> {control.title}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {policy.current && (
        <section className="hc-card" aria-labelledby="pl-current-h">
          <div className="hc-card-h">
            <h2 id="pl-current-h">Current version</h2>
          </div>
          <div className="pl-body">
            <VersionDetails policyId={policy.id} version={policy.current} />
            {acknowledgements?.mine && <Acknowledge policyId={policy.id} mine={acknowledgements.mine} onDone={() => router.refresh()} />}
          </div>
        </section>
      )}

      {policy.current && acknowledgements?.owner && (
        <section className="hc-card" aria-labelledby="pl-ack-h">
          <div className="hc-card-h">
            <h2 id="pl-ack-h">Acknowledgements</h2>
          </div>
          <OwnerAcknowledgementList owner={acknowledgements.owner} />
        </section>
      )}

      {policy.canEditDraft && policy.submitted && (
        <section className="hc-card" aria-labelledby="pl-submitted-h">
          <div className="hc-card-h">
            <h2 id="pl-submitted-h">Waiting for approval</h2>
          </div>
          <div className="pl-body">
            <VersionDetails policyId={policy.id} version={policy.submitted} />
            {policy.submitted.canDecide ? (
              <DecisionForm policyId={policy.id} versionId={policy.submitted.id} onDone={() => router.refresh()} />
            ) : (
              <p className="muted">An Admin other than the one who submitted this version approves it or sends it back. It can&apos;t be edited meanwhile.</p>
            )}
          </div>
        </section>
      )}

      {policy.canEditDraft && !(policy.submitted && !policy.draft) && (
        <section className="hc-card" aria-labelledby="pl-draft-h">
          <div className="hc-card-h">
            <h2 id="pl-draft-h">Draft version</h2>
          </div>
          <div className="pl-body">
            {!policy.draft && <p className="muted">There is no draft. Start one with the link to the new version of the document.</p>}
            {policy.draft?.returnReason && (
              <p className="pl-returned" role="status">
                Sent back by an Admin: {policy.draft.returnReason}
              </p>
            )}
            {/* Keyed on the saved text, not updatedAt: attaching or removing the copy also bumps updatedAt, and a remount then would drop unsaved edits. */}
            <DraftForm key={policy.draft ? `${policy.draft.id}|${policy.draft.documentUrl}|${policy.draft.summary ?? ""}` : "none"} policyId={policy.id} draft={policy.draft} onDone={() => router.refresh()} />
            {policy.draft && (
              <>
                <DraftCopy policyId={policy.id} versionId={policy.draft.id} copy={policy.draft.copy} onDone={() => router.refresh()} />
                <SubmitDraft policyId={policy.id} draft={policy.draft} onDone={() => router.refresh()} />
                <p className="muted">Started by {policy.draft.authorName}. A draft stays editable until it is submitted for approval.</p>
              </>
            )}
          </div>
        </section>
      )}

      {policy.canEditDraft && policy.approved.length > 0 && (
        <section className="hc-card" aria-labelledby="pl-versions-h">
          <div className="hc-card-h">
            <h2 id="pl-versions-h">Approved versions</h2>
          </div>
          <div className="pl-body">
            {policy.approved.map((version) => (
              <details key={version.id} open={version.status === "SCHEDULED"}>
                <summary>
                  {version.label} · {version.publishedOn} · {version.status === "CURRENT" ? "current" : version.status === "SCHEDULED" ? "not yet in force" : "replaced"}
                </summary>
                <VersionDetails policyId={policy.id} version={version} />
              </details>
            ))}
          </div>
        </section>
      )}

      {policy.canEditDraft && (
        <section className="hc-card" aria-labelledby="pl-history-h">
          <div className="hc-card-h">
            <h2 id="pl-history-h">History</h2>
          </div>
          <div className="pl-body">
            <ul className="pl-list">
              {policy.history.map((entry) => (
                <li key={entry.id}>
                  <span className="muted">{entry.createdAt.slice(0, 10)}</span> {entry.actorName}: <span className="pl-wide">{entry.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
