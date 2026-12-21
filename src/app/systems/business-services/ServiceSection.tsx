import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { BusinessServiceView } from "@/lib/business-services";
import { IMPACT_LABELS, NO_PRIMARY_TEXT, ROLE_LABELS, TIER_LABELS } from "@/lib/business-service-rules";
import { dependencyGaps, hoursText, minutesText } from "@/lib/business-service-register-rules";

/**
 * The Service section of a Business Service (#650, laid out to design proposal A in #652): targets, the impact assessment, what it
 * depends on with a flag where a dependency is slower than the service needs, and, for an editor, the history. Changing the record
 * or its dependencies goes through the existing edit form. Systems the reader can't see are counted, never named.
 */
export function ServiceSection({ service }: { service: BusinessServiceView }) {
  const total = service.systems.length + service.hiddenSystemCount + service.vendors.length;
  const rows = [
    ...service.systems.map((entry) => ({ key: `s${entry.systemId}`, name: entry.name, href: `/systems/${entry.systemId}`, kind: entry.primary ? "System, primary" : "System", entry })),
    ...service.vendors.map((entry) => ({ key: `v${entry.vendorId}`, name: entry.name, href: null, kind: entry.retired ? "Vendor, retired" : "Vendor", entry })),
  ];
  const gapText = (entry: (typeof rows)[number]["entry"]) => {
    const gap = dependencyGaps(service, entry);
    return [gap.time && `recovery time ${hoursText(entry.recoveryTimeHours)} is over ${hoursText(service.recoveryTimeHours)}`, gap.point && `recovery point ${minutesText(entry.recoveryPointMinutes)} is over ${minutesText(service.recoveryPointMinutes)}`].filter(Boolean).join("; ");
  };
  const gapped = rows.filter((row) => gapText(row.entry) !== "");

  return (
    <section className="bc-sec" aria-label="Service">
      <p>{service.summary}</p>
      <div className="bc-tgt">
        <div>
          <span>Recovery time target</span>
          <b>{hoursText(service.recoveryTimeHours)}</b>
        </div>
        <div>
          <span>Recovery point target</span>
          <b>{minutesText(service.recoveryPointMinutes)}</b>
        </div>
        <div>
          <span>Longest tolerable outage</span>
          <b>{hoursText(service.maxOutageHours)}</b>
        </div>
      </div>

      <h4>Impact assessment</h4>
      <dl className="bc-kv">
        <dt>Owner</dt>
        <dd>
          {service.owner.name}
          {service.owner.deactivated ? " (deactivated)" : ""}
        </dd>
        <dt>Tier</dt>
        <dd>{TIER_LABELS[service.tier]}</dd>
        {(["financial", "legal", "safety", "reputation"] as const).map((dimension) => (
          <ImpactRow key={dimension} label={dimension[0].toUpperCase() + dimension.slice(1)} level={service.impact[dimension]} />
        ))}
        <dt>Assessed</dt>
        <dd>
          {formatDay(service.impact.assessedAt)}
          {service.impact.assessedByName ? ` by ${service.impact.assessedByName}` : ""}
        </dd>
      </dl>
      <p className="bc-note">{service.impact.note}</p>

      <h4>Depends on</h4>
      {!service.hasPrimary && total > 0 && (
        <p role="status" className="bc-note bad">
          {NO_PRIMARY_TEXT}
        </p>
      )}
      {total === 0 ? (
        <p className="hc-empty">No dependencies yet.</p>
      ) : (
        <div className="bc-table-wrap">
          <table className="bc-table">
            <thead>
              <tr>
                <th>Depends on</th>
                <th>Recovery role</th>
                <th>Recovery time</th>
                <th>Recovery point</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>
                    {row.href ? <Link href={row.href}>{row.name}</Link> : row.name}
                    <small>{row.kind}</small>
                  </td>
                  <td>{ROLE_LABELS[row.entry.role]}</td>
                  <td className={row.entry.recoveryTimeHours > service.recoveryTimeHours ? "bad" : ""}>{hoursText(row.entry.recoveryTimeHours)}</td>
                  <td className={row.entry.recoveryPointMinutes > service.recoveryPointMinutes ? "bad" : ""}>{minutesText(row.entry.recoveryPointMinutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {service.hiddenSystemCount > 0 && (
        <p className="bc-note">
          {service.hiddenSystemCount} more {service.hiddenSystemCount === 1 ? "System" : "Systems"} you can&apos;t see.
        </p>
      )}
      {gapped.length > 0 && (
        <div className="bc-note warn" role="status">
          <b>{gapped.length === 1 ? "A dependency" : `${gapped.length} dependencies`} recover slower than the service needs.</b>
          <ul>
            {gapped.map((row) => (
              <li key={row.key}>
                {row.name}: {gapText(row.entry)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="bc-note">Recovery dependencies are separate from Control Inheritance: nothing here passes a Control on to another System.</p>

      {service.history && (
        <>
          <h4>History</h4>
          <ul className="bc-tasks">
            {service.history.map((entry) => (
              <li key={entry.id}>
                <small className="muted">{entry.createdAt.slice(0, 16).replace("T", " ")}</small> {entry.actorName ?? "Someone"}: {entry.detail}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ImpactRow({ label, level }: { label: string; level: BusinessServiceView["impact"]["financial"] }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <StatusChip tone={level === "CRITICAL" || level === "HIGH" ? "danger" : level === "MODERATE" ? "warn" : "neutral"}>{IMPACT_LABELS[level]}</StatusChip>
      </dd>
    </>
  );
}
