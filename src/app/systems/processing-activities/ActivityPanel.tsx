import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { DecisionView, ProcessingActivityView } from "@/lib/processing-activities";
import { OUTCOME_LABELS, SAFEGUARD_LABELS, STATE_LABELS, STATE_TONES, STEP_LABELS, type DecisionStepValue } from "@/lib/processing-activity-rules";
import { DecisionForm } from "./DecisionForm";

const none = <span className="hc-empty">None</span>;
const when = (iso: string) => new Date(iso).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });

function Record({ decision, step }: { decision: DecisionView | undefined; step: DecisionStepValue }) {
  if (!decision) return <p className="hc-empty">{step === "SCREENING" ? "Not screened yet." : "No DPIA decision yet."}</p>;
  return (
    <div className="pa-rec">
      <b>{OUTCOME_LABELS[decision.outcome]}</b>
      <span>{decision.reason}</span>
      {decision.assessmentUrl && (
        <a href={decision.assessmentUrl} rel="noopener noreferrer" target="_blank">
          Assessment document
        </a>
      )}
      <small>
        {decision.deciderName ?? "A removed user"} · {formatDay(decision.decidedAt)}
      </small>
    </div>
  );
}

/**
 * One Processing Activity for the reader (#648, design proposals A and C): where it stands, their step (the decision form, or why
 * they can't decide), the screening and DPIA records of the current cycle, who may decide, the record itself, the Systems it runs on
 * and the history for editors. The decision form and the rules behind it are slice 2's; this lays them out.
 */
export function ActivityPanel({ activity, fullPage = false }: { activity: ProcessingActivityView; fullPage?: boolean }) {
  const current = activity.decisions.filter((decision) => decision.current);
  const earlier = activity.decisions.filter((decision) => !decision.current);
  const { decide } = activity;
  return (
    <div className="pa-panel" data-testid="activity-panel">
      <div className="pa-head">
        <h3>{activity.name}</h3>
        <StatusChip tone={STATE_TONES[activity.state]}>{STATE_LABELS[activity.state]}</StatusChip>
        <div className="pa-actions">
          {activity.canEdit && (
            <Link className="hc-btn" href={`/systems/processing-activities/${activity.id}/edit`}>
              Edit
            </Link>
          )}
          {!fullPage && (
            <Link className="hc-btn" href={`/systems/processing-activities/${activity.id}`}>
              Open the full record
            </Link>
          )}
        </div>
      </div>

      <section className="pa-sec" aria-label="Your step">
        <h4>Your step</h4>
        {decide.canDecide && decide.nextStep ? (
          <DecisionForm activityId={activity.id} step={decide.nextStep} cycle={activity.decisionCycle} />
        ) : decide.nextStep === null ? (
          <p className="pa-note">Nothing is open: this cycle is complete. A material change to the activity puts it back to screening.</p>
        ) : (
          <p className="pa-note">{decide.blockedReason}</p>
        )}
      </section>

      <section className="pa-sec" aria-label="Screening">
        <h4>Screening</h4>
        <Record decision={current.find((decision) => decision.step === "SCREENING")} step="SCREENING" />
      </section>
      {activity.state !== "NO_DPIA_NEEDED" && (
        <section className="pa-sec" aria-label="DPIA">
          <h4>DPIA</h4>
          <Record decision={current.find((decision) => decision.step === "DPIA")} step="DPIA" />
        </section>
      )}

      <details open>
        <summary>The activity</summary>
        <dl className="pa-kv">
          <dt>Purpose</dt>
          <dd>{activity.purpose}</dd>
          <dt>Owner</dt>
          <dd>{activity.owner.deactivated ? `${activity.owner.name} (deactivated)` : activity.owner.name}</dd>
          <dt>People</dt>
          <dd>{activity.categoriesOfPeople}</dd>
          <dt>Retention</dt>
          <dd>{activity.retention}</dd>
          <dt>Recipients</dt>
          <dd>{activity.recipients || none}</dd>
          <dt>Information Types</dt>
          <dd>{activity.informationTypes.length === 0 ? none : activity.informationTypes.map((type) => type.name).join(", ")}</dd>
          <dt>Vendors</dt>
          <dd>{activity.vendors.length === 0 ? none : activity.vendors.map((vendor) => (vendor.retired ? `${vendor.name} (retired)` : vendor.name)).join(", ")}</dd>
          <dt>Transfers</dt>
          <dd>
            {activity.transfers.length === 0 ? (
              none
            ) : (
              <ul className="pa-list">
                {activity.transfers.map((transfer) => (
                  <li key={transfer.id}>
                    {transfer.country}: {SAFEGUARD_LABELS[transfer.safeguard]}
                    {transfer.vendorName ? `, ${transfer.vendorName}` : ""}
                    {transfer.note ? ` (${transfer.note})` : ""}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </dl>
      </details>

      <details>
        <summary>Where it shows</summary>
        {activity.systems.length === 0 && activity.hiddenSystemCount === 0 ? (
          none
        ) : (
          <ul className="pa-list">
            {activity.systems.map((system) => (
              <li key={system.id}>
                <Link href={`/systems/${system.id}/processing`}>{system.name}</Link>
              </li>
            ))}
            {activity.hiddenSystemCount > 0 && <li className="hc-empty">{activity.hiddenSystemCount} more you can&apos;t see</li>}
          </ul>
        )}
        <p className="pa-note" style={{ marginTop: 10 }}>
          A decision is a reference. It changes no review gate, ATO or Control Assessment.
        </p>
      </details>

      {earlier.length > 0 && (
        <details>
          <summary>Earlier cycles ({earlier.length})</summary>
          <ul className="pa-list">
            {earlier.map((decision) => (
              <li key={decision.id} className="pa-rec earlier">
                <b>
                  {STEP_LABELS[decision.step]}: {OUTCOME_LABELS[decision.outcome]}
                </b>
                <span>{decision.reason}</span>
                {decision.assessmentUrl && (
                  <a href={decision.assessmentUrl} rel="noopener noreferrer" target="_blank">
                    Assessment document
                  </a>
                )}
                <small>
                  Before a material change · {decision.deciderName ?? "A removed user"} · {formatDay(decision.decidedAt)}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}

      {activity.history && (
        <details>
          <summary>History ({activity.history.length})</summary>
          <ul className="pa-history">
            {activity.history.map((entry) => (
              <li key={entry.id}>
                {when(entry.createdAt)} · {entry.actorName ?? "A removed user"}: {entry.detail}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
