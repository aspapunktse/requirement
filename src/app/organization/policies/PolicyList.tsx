"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PolicyListRow } from "@/lib/organization-policies";
import { PolicyForm } from "./PolicyForm";
import type { PolicyChoices } from "./policy-types";

/** The policies the viewer may read (#610), with "Add a policy" for an Admin or a Compliance Manager. */
export function PolicyList({ policies, choices }: { policies: PolicyListRow[]; choices: PolicyChoices | null }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <div className="hc pl">
      <section className="hc-hero" aria-labelledby="pl-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Organization</span>
          </div>
          <h1 id="pl-title">Policies</h1>
          <p className="hc-lede">An Organization Policy is a governing document the Organization keeps, owned by one person and implemented through Organizational Controls.</p>
        </div>
      </section>
      <section className="hc-card" aria-labelledby="pl-register-h">
        <div className="hc-card-h">
          <h2 id="pl-register-h">Register</h2>
          {choices && !adding && (
            <button type="button" className="hc-btn primary" onClick={() => setAdding(true)}>
              Add a policy
            </button>
          )}
        </div>
        <div className="pl-body">
          {choices && adding && (
            <PolicyForm
              choices={choices}
              onCancel={() => setAdding(false)}
              onDone={(id) => {
                setAdding(false);
                router.push(`/organization/policies/${id}`);
              }}
            />
          )}
          {policies.length === 0 ? (
            <p className="muted">No policies yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Policy</th>
                  <th>Owner</th>
                  <th>Controls</th>
                  <th>Version</th>
                  <th>Readers</th>
                  <th>Review every</th>
                </tr>
              </thead>
              <tbody>
                {policies.map((policy) => (
                  <tr key={policy.id}>
                    <td>
                      <Link href={`/organization/policies/${policy.id}`}>{policy.title}</Link> {policy.hasDraft && <span className="pl-tag">Draft</span>}{" "}
                      {policy.awaitingApproval && <span className="pl-tag">Awaiting approval</span>}
                    </td>
                    <td>
                      {policy.owner.name} {policy.owner.deactivated && <span className="pl-tag">deactivated</span>}
                    </td>
                    <td>{policy.controls.map((control) => control.code).join(", ")}</td>
                    <td>{policy.currentLabel ?? "—"}</td>
                    <td>{policy.readersLabel}</td>
                    <td>{policy.cadenceMonths} months</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
