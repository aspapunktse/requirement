import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { readBusinessServiceFor } from "@/lib/business-services";
import { readRecoveryFor } from "@/lib/business-service-recovery";
import { ExercisesSection } from "./ExercisesSection";
import { RecoveryPlanSection } from "./RecoveryPlanSection";
import { IMPACT_LABELS, NO_PRIMARY_TEXT, ROLE_LABELS, TIER_LABELS } from "@/lib/business-service-rules";
import { buttonClassName } from "@/components/ui/Button";

/** One Business Service (#650): the record, its dependencies and, for an editor, its history. One the acting User may not read is a 404. */
export default async function BusinessServicePage({ params }: PageProps<"/systems/business-services/[id]">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const service = await readBusinessServiceFor(user, (await params).id);
  if (!service) notFound();
  const recovery = await readRecoveryFor(user, service.id);
  if (!recovery) notFound();

  return (
    <div className="mx-auto max-w-4xl p-6">
      <p className="mb-2 text-sm">
        <Link href="/systems/business-services">Business Services</Link>
      </p>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="text-2xl">{service.name}</h1>
        {service.canEdit && (
          <Link href={`/systems/business-services/${service.id}/edit`} className={buttonClassName("secondary")}>
            Edit
          </Link>
        )}
      </div>
      <p className="mb-4 text-rg-muted">{service.summary}</p>
      <dl className="mb-6 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-rg-muted">Owner</dt>
        <dd>
          {service.owner.name}
          {service.owner.deactivated ? " (deactivated)" : ""}
        </dd>
        <dt className="text-rg-muted">Tier</dt>
        <dd>{TIER_LABELS[service.tier]}</dd>
        <dt className="text-rg-muted">Recovery time target</dt>
        <dd>{service.recoveryTimeHours} hours</dd>
        <dt className="text-rg-muted">Recovery point target</dt>
        <dd>{service.recoveryPointMinutes} minutes</dd>
        <dt className="text-rg-muted">Longest tolerable outage</dt>
        <dd>{service.maxOutageHours} hours</dd>
      </dl>

      <h2 className="mb-2 text-lg">Impact assessment</h2>
      <dl className="mb-2 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-rg-muted">Financial</dt>
        <dd>{IMPACT_LABELS[service.impact.financial]}</dd>
        <dt className="text-rg-muted">Legal</dt>
        <dd>{IMPACT_LABELS[service.impact.legal]}</dd>
        <dt className="text-rg-muted">Safety</dt>
        <dd>{IMPACT_LABELS[service.impact.safety]}</dd>
        <dt className="text-rg-muted">Reputation</dt>
        <dd>{IMPACT_LABELS[service.impact.reputation]}</dd>
      </dl>
      <p className="mb-1 text-sm">{service.impact.note}</p>
      <p className="mb-6 text-xs text-rg-muted">
        Assessed {service.impact.assessedAt.slice(0, 10)}
        {service.impact.assessedByName ? ` by ${service.impact.assessedByName}` : ""}
      </p>

      <h2 className="mb-2 text-lg">Depends on</h2>
      <p className="mb-2 text-sm text-rg-muted">Recovery dependencies are separate from Control Inheritance: nothing here passes a Control on to another System.</p>
      {!service.hasPrimary && service.systems.length + service.hiddenSystemCount + service.vendors.length > 0 && (
        <p role="status" className="mb-2 text-sm text-rg-danger">
          {NO_PRIMARY_TEXT}
        </p>
      )}
      {service.systems.length + service.hiddenSystemCount + service.vendors.length === 0 ? (
        <p className="mb-6 text-sm text-rg-muted">No dependencies yet.</p>
      ) : (
        <table className="mb-2 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-rg-line text-rg-muted">
              <th className="py-2 pr-3">Depends on</th>
              <th className="py-2 pr-3">Recovery role</th>
              <th className="py-2 pr-3">Recovery time</th>
              <th className="py-2">Recovery point</th>
            </tr>
          </thead>
          <tbody>
            {service.systems.map((entry) => (
              <tr key={entry.systemId} className="border-b border-rg-line">
                <td className="py-2 pr-3">
                  <Link href={`/systems/${entry.systemId}`}>{entry.name}</Link> <span className="text-rg-muted">System{entry.primary ? ", primary" : ""}</span>
                </td>
                <td className="py-2 pr-3">{ROLE_LABELS[entry.role]}</td>
                <td className="py-2 pr-3">{entry.recoveryTimeHours} h</td>
                <td className="py-2">{entry.recoveryPointMinutes} min</td>
              </tr>
            ))}
            {service.vendors.map((entry) => (
              <tr key={entry.vendorId} className="border-b border-rg-line">
                <td className="py-2 pr-3">
                  {entry.name} <span className="text-rg-muted">Vendor{entry.retired ? ", retired" : ""}</span>
                </td>
                <td className="py-2 pr-3">{ROLE_LABELS[entry.role]}</td>
                <td className="py-2 pr-3">{entry.recoveryTimeHours} h</td>
                <td className="py-2">{entry.recoveryPointMinutes} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {service.hiddenSystemCount > 0 && (
        <p className="mb-6 text-sm text-rg-muted">
          {service.hiddenSystemCount} more {service.hiddenSystemCount === 1 ? "System" : "Systems"} you can&apos;t see.
        </p>
      )}

      <RecoveryPlanSection serviceId={service.id} versions={recovery.planVersions} canEdit={recovery.canEditPlan} />
      <ExercisesSection serviceId={service.id} exercises={recovery.exercises} canRecord={recovery.canRecord} hasPrimary={recovery.hasPrimary} dependencies={recovery.formDependencies} />

      {service.history && (
        <>
          <h2 className="mb-2 mt-6 text-lg">History</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {service.history.map((entry) => (
              <li key={entry.id}>
                <span className="text-rg-muted">{entry.createdAt.slice(0, 16).replace("T", " ")}</span> {entry.actorName ?? "Someone"}: {entry.detail}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
