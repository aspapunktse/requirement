import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { buttonClassName } from "@/components/ui/Button";
import { readProcessingActivityFor } from "@/lib/processing-activities";
import { SAFEGUARD_LABELS } from "@/lib/processing-activity-rules";

const when = (iso: string) => new Date(iso).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });

/** One Processing Activity (#646). One the acting User may not read is a 404, as if it didn't exist. */
export default async function ProcessingActivityPage({ params }: PageProps<"/systems/processing-activities/[id]">) {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const activity = await readProcessingActivityFor(user, (await params).id);
  if (!activity) notFound();

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex flex-col gap-0.5 border-t border-rg-line py-3 first:border-t-0">
      <dt className="text-sm font-semibold text-rg-muted">{label}</dt>
      <dd className="text-rg-ink">{value}</dd>
    </div>
  );
  const none = <span className="text-rg-muted">None</span>;

  return (
    <div className="mx-auto max-w-3xl p-6">
      <p className="mb-2 text-sm">
        <Link href="/systems/processing-activities">Processing Activities</Link>
      </p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl">{activity.name}</h1>
        {activity.canEdit && (
          <Link href={`/systems/processing-activities/${activity.id}/edit`} className={buttonClassName("secondary")}>
            Edit
          </Link>
        )}
      </div>
      <dl className="rounded-2xl border border-rg-line bg-rg-surface px-5 py-2">
        {row("Purpose", activity.purpose)}
        {row("Owner", activity.owner.deactivated ? `${activity.owner.name} (deactivated)` : activity.owner.name)}
        {row("Categories of people", activity.categoriesOfPeople)}
        {row("Retention", activity.retention)}
        {row("Recipients", activity.recipients || none)}
        {row(
          "Systems",
          activity.systems.length === 0 && activity.hiddenSystemCount === 0 ? (
            none
          ) : (
            <>
              {activity.systems.map((system, index) => (
                <span key={system.id}>
                  {index > 0 && ", "}
                  <Link href={`/systems/${system.id}`}>{system.name}</Link>
                </span>
              ))}
              {activity.hiddenSystemCount > 0 && (
                <span className="text-rg-muted">
                  {activity.systems.length > 0 ? " and " : ""}
                  {activity.hiddenSystemCount} more you can&apos;t see
                </span>
              )}
            </>
          ),
        )}
        {row("Information Types", activity.informationTypes.length === 0 ? none : activity.informationTypes.map((type) => type.name).join(", "))}
        {row("Vendors", activity.vendors.length === 0 ? none : activity.vendors.map((vendor) => (vendor.retired ? `${vendor.name} (retired)` : vendor.name)).join(", "))}
        {row(
          "Transfers outside the EU/EEA",
          activity.transfers.length === 0 ? (
            none
          ) : (
            <ul>
              {activity.transfers.map((transfer) => (
                <li key={transfer.id}>
                  {transfer.country}: {SAFEGUARD_LABELS[transfer.safeguard]}
                  {transfer.vendorName ? `, ${transfer.vendorName}` : ""}
                  {transfer.note ? ` (${transfer.note})` : ""}
                </li>
              ))}
            </ul>
          ),
        )}
      </dl>
      {activity.history && (
        <section className="mt-5" aria-labelledby="history">
          <h2 id="history" className="mb-2 text-lg font-semibold">
            History
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {activity.history.map((entry) => (
              <li key={entry.id}>
                {when(entry.createdAt)} · {entry.actorName ?? "A removed user"}: {entry.detail}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
