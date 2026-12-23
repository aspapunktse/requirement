"use client";

import { useState } from "react";
import { useSend } from "@/app/systems/business-services/use-send";
import { allowedOutcomes, DECISION_REASON_MAX, PROHIBITED_REJECT_ONLY_TEXT, type DecisionOutcomeValue, type RiskTierValue } from "@/lib/ai-use-case-rules";

/** Records the AI Review Group's decision (#655). Approving and rejecting are each their own button. A decision can't be undone. */
export function DecisionForm(props: { useCaseId: string; cycle: number; riskTier: RiskTierValue }) {
  // Keyed by use case and cycle, so the fields start empty on another use case or when it is back for review.
  return <DecisionFormFields key={`${props.useCaseId}:${props.cycle}`} {...props} />;
}

function DecisionFormFields({ useCaseId, cycle, riskTier }: { useCaseId: string; cycle: number; riskTier: RiskTierValue }) {
  const allowed = allowedOutcomes(riskTier);
  const [reason, setReason] = useState("");
  const { send, error, busy } = useSend("The decision could not be saved");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const outcome = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value as DecisionOutcomeValue | undefined;
    if (!outcome || !allowed.includes(outcome)) return;
    await send(`/api/ai-use-cases/${useCaseId}/decisions`, "POST", { outcome, reason, cycle });
  }

  return (
    <form onSubmit={submit} aria-label="Record the review decision" className="ai-form">
      <label>
        Reason
        <textarea required maxLength={DECISION_REASON_MAX} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <p className="ai-muted">A decision can&apos;t be edited or deleted afterwards. Everyone who can see the use case sees it and the reason.</p>
      {!allowed.includes("APPROVED") && <p className="ai-note">{PROHIBITED_REJECT_ONLY_TEXT}.</p>}
      {error && (
        <p role="alert" className="ai-err">
          {error}
        </p>
      )}
      <div className="ai-actions">
        <button type="submit" className="hc-btn primary" value="APPROVED" disabled={busy || !allowed.includes("APPROVED")}>
          Approve
        </button>
        <button type="submit" className="hc-btn bad" value="REJECTED" disabled={busy}>
          Reject
        </button>
        {busy && (
          <span role="status" className="ai-muted">
            Saving…
          </span>
        )}
      </div>
    </form>
  );
}
