import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readRegulatoryChangeFor } from "@/lib/regulatory-changes";
import { STATUS_LABELS } from "@/lib/regulatory-change-rules";
import { buttonClassName } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import { DecisionForm } from "../DecisionForm";

/** One Regulatory Change (#630): the record, the decision and the history. One the acting User may not read is a 404. */
export default async function RegulatoryChangePage({ params }: PageProps<"/frameworks/regulatory-changes/[id]">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const change = await readRegulatoryChangeFor(user, (await params).id);
  if (!change) notFound();

  return (
    <div className="mx-auto max-w-4xl p-6">
      <p className="mb-2 text-sm">
        <Link href="/frameworks/regulatory-changes">Regulatory changes</Link>
      </p>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl">{change.title}</h1>
        {change.canEdit && (
          <Link className={buttonClassName("secondary")} href={`/frameworks/regulatory-changes/${change.id}/edit`}>
            Edit
          </Link>
        )}
      </div>
      <dl className="grid max-w-3xl grid-cols-[12rem_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-rg-muted">Framework</dt>
        <dd>{change.framework.label}</dd>
        <dt className="text-rg-muted">Status</dt>
        <dd>
          {STATUS_LABELS[change.status]}
          {change.closedAt && `, closed ${formatDay(change.closedAt)}`} {change.overdue && <StatusChip tone="danger">Overdue</StatusChip>}
        </dd>
        <dt className="text-rg-muted">Owner</dt>
        <dd>
          {change.owner.name}
          {change.owner.deactivated ? " (deactivated)" : ""}
        </dd>
        <dt className="text-rg-muted">Action deadline</dt>
        <dd>{formatDay(change.actionDeadline)}</dd>
        <dt className="text-rg-muted">Publication date</dt>
        <dd>{formatDay(change.publicationDate)}</dd>
        <dt className="text-rg-muted">Effective date</dt>
        <dd>{formatDay(change.effectiveDate)}</dd>
        <dt className="text-rg-muted">Source</dt>
        <dd className="break-all">
          <a href={change.sourceUrl} target="_blank" rel="noreferrer noopener">
            {change.sourceUrl}
          </a>
        </dd>
        <dt className="text-rg-muted">Summary</dt>
        <dd className="whitespace-pre-wrap">{change.summary}</dd>
        {change.decision && (
          <>
            <dt className="text-rg-muted">Decision</dt>
            <dd className="whitespace-pre-wrap">
              {STATUS_LABELS[change.status]}, by {change.decision.decidedByName} on {formatDay(change.decision.decidedAt)}: {change.decision.reason}
            </dd>
          </>
        )}
      </dl>
      {change.canDecide && (
        <div className="mt-6">
          <DecisionForm key={change.id} changeId={change.id} />
        </div>
      )}
      <section className="mt-6" aria-labelledby="rc-history-h">
        <h2 id="rc-history-h" className="mb-2 text-lg">
          History
        </h2>
        <ul className="flex flex-col gap-1 text-sm">
          {change.history.map((entry) => (
            <li key={entry.id}>
              <small className="text-rg-muted">{entry.createdAt.slice(0, 16).replace("T", " ")}</small> {entry.actorName ?? "Someone"}: {entry.detail}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
