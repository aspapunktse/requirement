"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PolicyView } from "@/lib/organization-policies";
import { DraftForm } from "./DraftForm";
import { PolicyForm } from "./PolicyForm";
import type { PolicyChoices } from "./policy-types";

/** One policy (#610): its details, an edit form for Admins and Compliance Managers, the draft for those who can edit it, and its history. */
export function PolicyDetail({ policy, choices }: { policy: PolicyView; choices: PolicyChoices | null }) {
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

      {policy.canEditDraft && (
        <section className="hc-card" aria-labelledby="pl-draft-h">
          <div className="hc-card-h">
            <h2 id="pl-draft-h">Draft version</h2>
          </div>
          <div className="pl-body">
            {!policy.draft && <p className="muted">There is no draft. Start one with the link to the new version of the document.</p>}
            <DraftForm key={policy.draft?.updatedAt ?? "none"} policyId={policy.id} draft={policy.draft} onDone={() => router.refresh()} />
            {policy.draft && <p className="muted">Started by {policy.draft.authorName}. A draft stays editable until it is submitted for approval.</p>}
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
