import Link from "next/link";
import { getActingUser } from "@/lib/acting-user";
import { loadRegulatoryChanges } from "@/lib/regulatory-changes";
import { STATUS_LABELS } from "@/lib/regulatory-change-rules";
import { buttonClassName } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";

/** The Regulatory Changes the acting User may read (#630): minimal; #632 replaces it. */
export default async function RegulatoryChangesPage() {
  const user = await getActingUser();
  if (!user) return <p className="p-6 text-rg-muted">Pick a user to act as first.</p>;
  const { items, canCreate } = await loadRegulatoryChanges(user);

  return (
    <div className="mx-auto max-w-5xl p-6">
      <p className="mb-2 text-sm">
        <Link href="/frameworks">Frameworks</Link>
      </p>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl">Regulatory changes</h1>
        {canCreate && (
          <Link className={buttonClassName("primary")} href="/frameworks/regulatory-changes/new">
            Record a change
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-rg-muted">No Regulatory Changes to show.</p>
      ) : (
        <table aria-label="Regulatory changes" className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-rg-line text-rg-muted">
              <th className="py-2 pr-3">Change</th>
              <th className="py-2 pr-3">Framework</th>
              <th className="py-2 pr-3">Owner</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Action deadline</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-rg-line">
                <td className="py-2 pr-3">
                  <Link href={`/frameworks/regulatory-changes/${item.id}`}>{item.title}</Link>
                </td>
                <td className="py-2 pr-3">{item.frameworkLabel}</td>
                <td className="py-2 pr-3">{item.ownerName}</td>
                <td className="py-2 pr-3">
                  {STATUS_LABELS[item.status]}
                  {item.closed && " (closed)"} {item.overdue && <StatusChip tone="danger">Overdue</StatusChip>}
                </td>
                <td className="py-2">{formatDay(item.actionDeadline)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
