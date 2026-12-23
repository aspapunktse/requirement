"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { STATUS_LABEL } from "@/app/systems/systems-types";
import { DECISION_OUTCOME_LABELS, NO_AI_GROUP_TEXT } from "@/lib/ai-use-case-rules";
import { laneOf } from "@/lib/ai-use-case-register-rules";
import type { UseCaseDetailData } from "@/lib/ai-use-case-register";
import { formatDay } from "@/lib/format";
import { onboardingStatusTone } from "@/lib/status-tones";
import { AiUseCaseForm } from "./AiUseCaseForm";
import { StateChip, TierChip } from "./chips";
import { DecisionForm } from "./DecisionForm";

/**
 * One AI Use Case (#656): the panel beside the register, below the cards of the System view and the use case's own page
 * (`fullPage`): the review with its decisions, the record, the System's ATO, the change form and, for an editor, the history.
 */
export function UseCaseDetail({ data, fullPage = false }: { data: UseCaseDetailData; fullPage?: boolean }) {
  const { useCase, choices } = data;
  const [saved, setSaved] = useState(false);
  // `latestDecision` is the newest, which may be from an earlier cycle: then it is no longer the decision.
  const latestDecision = useCase.decisions[0] ?? null;
  const lane = laneOf({ reviewStatus: useCase.reviewStatus, reviewCycle: useCase.reviewCycle, latestDecision });
  const pending = useCase.reviewStatus === "PENDING_REVIEW";

  return (
    <div className="ai-detail">
      <div className="ai-head">
        {fullPage ? <h1>{useCase.name}</h1> : <h3>{useCase.name}</h3>}
        <TierChip tier={useCase.riskTier} />
        <StateChip lane={lane} />
      </div>
      <p className="ai-muted">
        <Link href={`/systems/${useCase.system.id}`}>{useCase.system.name}</Link> · owner {useCase.owner.name}
        {useCase.owner.deactivated ? " (deactivated)" : ""} · last changed {formatDay(useCase.updatedAt)}
      </p>
      <div className="ai-head">
        {useCase.canEdit && (
          <Link className="hc-btn" href={`/systems/ai-use-cases/${useCase.id}/edit`}>
            Edit
          </Link>
        )}
        {!fullPage && (
          <Link className="hc-btn" href={`/systems/ai-use-cases/${useCase.id}`}>
            Open the page
          </Link>
        )}
      </div>

      <section className="ai-sec" aria-label="Review">
        <h4>Review</h4>
        {lane === "back" && (
          <p className="ai-note warn">
            <b>Back in review.</b> A change since the last decision put this use case back to pending review. The earlier decision no
            longer stands.
          </p>
        )}
        {pending && !useCase.groupSet && <p className="ai-note">{NO_AI_GROUP_TEXT}</p>}
        {pending && useCase.groupSet && <p className="ai-note">Waiting for the {useCase.groupName}.</p>}
        {useCase.canDecide && <DecisionForm useCaseId={useCase.id} cycle={useCase.reviewCycle} riskTier={useCase.riskTier} />}
        {useCase.blockedReason && useCase.groupSet && (
          <p className="ai-muted" role="status">
            {useCase.blockedReason}
          </p>
        )}
        {useCase.decisions.length > 0 && (
          <ul className="ai-history" aria-label="Decisions">
            {useCase.decisions.map((decision) => (
              <li key={decision.id} className={decision.outcome === "APPROVED" ? "ok" : "bad"}>
                <strong>{DECISION_OUTCOME_LABELS[decision.outcome]}</strong> by {decision.deciderName ?? "Someone"} for {decision.groupName},{" "}
                {formatDay(decision.decidedAt)}
                {decision.cycle !== useCase.reviewCycle && <span className="ai-muted"> (before a later change)</span>}
                <span className="ai-pre">{decision.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details open>
        <summary>
          The use case<small>what is recorded</small>
        </summary>
        <dl className="ai-kv">
          <dt>Intended use</dt>
          <dd className="ai-pre">{useCase.intendedUse}</dd>
          <dt>Model reference</dt>
          <dd>{useCase.modelReference}</dd>
          <dt>Information Types</dt>
          <dd>
            <Tags values={useCase.informationTypes.map((type) => type.name)} />
          </dd>
          <dt>Data categories</dt>
          <dd>
            <Tags values={useCase.dataCategories} />
          </dd>
          <dt>Human oversight</dt>
          <dd className="ai-pre">{useCase.humanOversight}</dd>
        </dl>
      </details>

      <details open={fullPage}>
        <summary>
          On the System<small>{useCase.system.name}</small>
        </summary>
        <div className="ai-ato">
          <span>
            System status <StatusChip tone={onboardingStatusTone(data.systemStatus)}>{STATUS_LABEL[data.systemStatus]}</StatusChip>
          </span>
          <p>AI use cases are shown on the System, but their decisions don&apos;t change or block its ATO.</p>
          <p>
            {data.systemUseCaseCount} {data.systemUseCaseCount === 1 ? "use case" : "use cases"} on this System.
          </p>
        </div>
      </details>

      {useCase.canEdit && choices && (
        <details>
          <summary>
            Change it<small>model, data and tier send it back</small>
          </summary>
          {saved && (
            <p className="ai-note ok" role="status">
              Saved.
            </p>
          )}
          <AiUseCaseForm
            key={`${useCase.id}:${useCase.reviewCycle}:${useCase.updatedAt}`}
            choices={choices}
            currentUserId={data.currentUserId}
            useCase={{
              id: useCase.id,
              name: useCase.name,
              systemId: useCase.system.id,
              ownerId: useCase.owner.id,
              intendedUse: useCase.intendedUse,
              modelReference: useCase.modelReference,
              dataCategories: useCase.dataCategories,
              informationTypes: useCase.informationTypes,
              humanOversight: useCase.humanOversight,
              riskTier: useCase.riskTier,
              reviewStatus: useCase.reviewStatus,
            }}
            onSaved={() => setSaved(true)}
          />
        </details>
      )}

      {useCase.history && (
        <details open={fullPage}>
          <summary>
            History<small>{useCase.history.length} entries, newest first</small>
          </summary>
          <ul className="ai-history">
            {useCase.history.map((entry) => (
              <li key={entry.id}>
                {entry.detail}
                <small>
                  {entry.actorName ?? "Someone"} · {entry.createdAt.slice(0, 16).replace("T", " ")}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Tags({ values }: { values: string[] }) {
  if (values.length === 0) return <>None</>;
  return (
    <ul className="ai-tags">
      {values.map((value) => (
        <li key={value}>{value}</li>
      ))}
    </ul>
  );
}
