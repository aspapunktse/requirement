"use client";

import Link from "next/link";
import { useState } from "react";
import type { SystemRoleRow } from "@/lib/business-service-register";
import { ROLE_LABELS } from "@/lib/business-service-rules";
import { SystemRecoveryRoles } from "./SystemRecoveryRoles";

/**
 * The "From the System" tab of the register (design proposal A, #652): pick a System to see the Business Services that need it and
 * its recovery role in each, and a map of every System that some service needs. Only Systems and services the reader may see appear.
 */
export function SystemView({ systems, rows }: { systems: { id: string; name: string }[]; rows: SystemRoleRow[] }) {
  const [systemId, setSystemId] = useState("");
  return (
    <div className="bc-stack">
      <section className="hc-card" aria-labelledby="bc-system-h">
        <div className="hc-card-h">
          <h2 id="bc-system-h">From the System</h2>
          <p>Which services need it</p>
        </div>
        <div className="hc-card-b bc-sec">
          <label className="bc-pick">
            System
            <select value={systemId} onChange={(event) => setSystemId(event.target.value)}>
              <option value="">Pick a System</option>
              {systems.map((system) => (
                <option key={system.id} value={system.id}>
                  {system.name}
                </option>
              ))}
            </select>
          </label>
          {systemId ? <SystemRecoveryRoles key={systemId} systemId={systemId} /> : <p className="hc-empty">Pick a System to see which Business Services depend on it.</p>}
        </div>
      </section>

      <section className="hc-card" aria-labelledby="bc-map-h">
        <div className="hc-card-h">
          <h2 id="bc-map-h">Where each System is needed</h2>
          <p>{rows.length} {rows.length === 1 ? "System" : "Systems"}</p>
        </div>
        <div className="hc-card-b">
          {rows.length === 0 ? (
            <p className="hc-empty">No System you can see is a dependency of a Business Service yet.</p>
          ) : (
            <div className="bc-table-wrap">
              <table className="bc-table">
                <thead>
                  <tr>
                    <th>System</th>
                    <th>Needed by</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.system.id}>
                      <td>
                        <Link href={`/systems/${row.system.id}`}>{row.system.name}</Link>
                      </td>
                      <td>
                        {row.services.map((service, index) => (
                          <span key={service.id}>
                            {index > 0 ? ", " : ""}
                            <Link href={`/systems/business-services/${service.id}`}>{service.name}</Link> <small>({ROLE_LABELS[service.role].toLowerCase()})</small>
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
