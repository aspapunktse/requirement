import Link from "next/link";
import { formatDay } from "@/app/systems/[id]/system-page-logic";
import type { VendorContractRow } from "@/lib/vendor-contracts";

/** Contract dates and notice deadlines of the linked Systems the viewer can see (#567). */
export function VendorContracts({ rows }: { rows: VendorContractRow[] }) {
  const unknown = <span className="muted">Unknown</span>;
  return (
    <section className="hc-card" aria-labelledby="vd-contracts-h">
      <div className="hc-card-h">
        <h2 id="vd-contracts-h">Contracts</h2>
      </div>
      <div className="vd-body">
        {rows.length === 0 ? (
          <p className="muted">No Systems to show contract dates for.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>System</th>
                <th>Renewal date</th>
                <th>Notice period</th>
                <th>Notice deadline</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.systemId}>
                  <td>
                    <Link href={`/systems/${row.systemId}`}>{row.systemName}</Link>
                  </td>
                  <td>{row.renewalDate ? formatDay(row.renewalDate) : unknown}</td>
                  <td>{row.noticePeriodMonths === null ? unknown : `${row.noticePeriodMonths} ${row.noticePeriodMonths === 1 ? "month" : "months"}`}</td>
                  <td>{row.noticeDeadline ? formatDay(row.noticeDeadline) : unknown}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
