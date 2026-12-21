import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readAiUseCaseFor } from "@/lib/ai-use-cases";
import { NO_AI_GROUP_TEXT, REVIEW_STATUS_LABELS, RISK_TIER_LABELS } from "@/lib/ai-use-case-rules";
import { buttonClassName } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import { TIER_TONES } from "../UseCaseList";

/** One AI Use Case (#654): the record and, for an editor, its history. One whose System the acting User can't see is a 404. */
export default async function AiUseCasePage({ params }: PageProps<"/systems/ai-use-cases/[id]">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const useCase = await readAiUseCaseFor(user, (await params).id);
  if (!useCase) notFound();

  return (
    <div className="mx-auto max-w-4xl p-6">
      <p className="mb-2 text-sm">
        <Link href="/systems/ai-use-cases">AI use cases</Link>
      </p>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl">{useCase.name}</h1>
        {useCase.canEdit && (
          <Link className={buttonClassName("secondary")} href={`/systems/ai-use-cases/${useCase.id}/edit`}>
            Edit
          </Link>
        )}
      </div>
      <dl className="grid max-w-3xl grid-cols-[12rem_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-rg-muted">System</dt>
        <dd>
          <Link href={`/systems/${useCase.system.id}`}>{useCase.system.name}</Link>
        </dd>
        <dt className="text-rg-muted">Owner</dt>
        <dd>
          {useCase.owner.name}
          {useCase.owner.deactivated ? " (deactivated)" : ""}
        </dd>
        <dt className="text-rg-muted">EU AI Act risk tier</dt>
        <dd>
          <StatusChip tone={TIER_TONES[useCase.riskTier]}>{RISK_TIER_LABELS[useCase.riskTier]}</StatusChip>
        </dd>
        <dt className="text-rg-muted">Review</dt>
        <dd>
          {REVIEW_STATUS_LABELS[useCase.reviewStatus]}
          {!useCase.groupSet && <span className="block text-rg-muted">{NO_AI_GROUP_TEXT}</span>}
        </dd>
        <dt className="text-rg-muted">Intended use</dt>
        <dd className="whitespace-pre-wrap">{useCase.intendedUse}</dd>
        <dt className="text-rg-muted">Model reference</dt>
        <dd>{useCase.modelReference}</dd>
        <dt className="text-rg-muted">Data categories</dt>
        <dd>{useCase.dataCategories.length > 0 ? useCase.dataCategories.join(", ") : "None"}</dd>
        <dt className="text-rg-muted">Information Types</dt>
        <dd>{useCase.informationTypes.length > 0 ? useCase.informationTypes.map((type) => type.name).join(", ") : "None"}</dd>
        <dt className="text-rg-muted">Human oversight</dt>
        <dd className="whitespace-pre-wrap">{useCase.humanOversight}</dd>
        <dt className="text-rg-muted">Last changed</dt>
        <dd>{formatDay(useCase.updatedAt)}</dd>
      </dl>
      <p className="mt-4 text-sm text-rg-muted">An AI use case doesn&apos;t change the System&apos;s Control Assessments, score or ATO.</p>
      {useCase.history && (
        <section className="mt-6" aria-labelledby="ai-history-h">
          <h2 id="ai-history-h" className="mb-2 text-lg">
            History
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {useCase.history.map((entry) => (
              <li key={entry.id}>
                <small className="text-rg-muted">{entry.createdAt.slice(0, 16).replace("T", " ")}</small> {entry.actorName ?? "Someone"}: {entry.detail}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
