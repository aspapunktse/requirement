"use client";

import Link from "next/link";
import { useCallback } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { SystemServiceItem } from "@/lib/business-service-register";
import { EXERCISE_RESULT_LABELS } from "@/lib/business-service-recovery-rules";
import { hoursText, minutesText } from "@/lib/business-service-register-rules";
import { ROLE_LABELS, TIER_LABELS } from "@/lib/business-service-rules";
import { useRemote } from "@/app/systems/[id]/use-remote";
import "./continuity.css";

const RESULT_TONES = { PASSED: "success", PARTLY_PASSED: "warn", FAILED: "danger" } as const;

/**
 * The Business Services that depend on one System (#652): the System's recovery role and targets in each, and the newest signed-off
 * exercise. It reads `/api/systems/{id}/business-services`, which lists only services the reader may read. Used in the System
 * Profile and in the register's "From the System" tab.
 */
export function SystemRecoveryRoles({ systemId }: { systemId: string }) {
  const read = useCallback(async (): Promise<SystemServiceItem[]> => {
    const response = await fetch(`/api/systems/${systemId}/business-services`);
    if (!response.ok) throw new Error("Failed to load the business continuity part");
    const body = await response.json();
    return body.services ?? [];
  }, [systemId]);
  const { data, failed, reload } = useRemote(read);

  return (
    <div className="bc">
      {failed && (
        <p role="alert" className="bc-note bad">
          The business continuity part could not be loaded.{" "}
          <button type="button" className="hc-btn" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      {data === null ? (
        !failed && (
          <p role="status" className="hc-empty">
            Loading business continuity…
          </p>
        )
      ) : data.length === 0 ? (
        <p className="hc-empty">No Business Service you can read depends on this System.</p>
      ) : (
    <div className="bc-table-wrap">
      <table className="bc-table">
        <thead>
          <tr>
            <th>Business Service</th>
            <th>Recovery role</th>
            <th>Targets</th>
            <th>Last signed-off exercise</th>
          </tr>
        </thead>
        <tbody>
          {data.map((service) => (
            <tr key={service.serviceId}>
              <td>
                <Link href={`/systems/business-services/${service.serviceId}`}>{service.name}</Link>
                <small>
                  {TIER_LABELS[service.tier]} · owner {service.ownerName}
                </small>
              </td>
              <td>{ROLE_LABELS[service.role]}</td>
              <td className={service.recoveryTimeHours > service.serviceRecoveryTimeHours || service.recoveryPointMinutes > service.serviceRecoveryPointMinutes ? "bad" : ""}>
                {hoursText(service.recoveryTimeHours)} / {minutesText(service.recoveryPointMinutes)}
                <small>
                  Service needs {hoursText(service.serviceRecoveryTimeHours)} / {minutesText(service.serviceRecoveryPointMinutes)}
                </small>
              </td>
              <td>
                {service.lastSignedOff ? (
                  <>
                    <StatusChip tone={RESULT_TONES[service.lastSignedOff.result]}>{EXERCISE_RESULT_LABELS[service.lastSignedOff.result]}</StatusChip>
                    <small>{formatDay(service.lastSignedOff.date)}</small>
                  </>
                ) : (
                  "Never signed off"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
      )}
    </div>
  );
}
