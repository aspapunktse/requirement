"use client";

import type { PlanDetail } from "@/lib/audit-plan-rules";
import type { WorkpaperView } from "@/lib/workpaper-rules";
import { WorkpaperPanel } from "@/app/internal-audits/[id]/WorkpaperPanel";
import { Chip } from "./PlanRegister";
import { WORKPAPER_CHIP, workpaperOf } from "./plan-view";

type Role = "INTERNAL_AUDITOR" | "ADMIN";

const LANES: { label: string; color: string; has: (w: WorkpaperView | undefined) => boolean }[] = [
  { label: "Waiting for a second Internal Auditor", color: "var(--rg-accent)", has: (w) => w?.status === "SUBMITTED" },
  { label: "Draft or returned", color: "var(--rg-gold)", has: (w) => w?.status === "DRAFT" || w?.status === "RETURNED" },
  { label: "Signed off", color: "var(--rg-success)", has: (w) => w?.status === "SIGNED_OFF" },
  { label: "Not started", color: "var(--rg-line)", has: (w) => !w },
];

/** The Workpapers tab (#640): the plan's audits by where their Workpaper stands, and the selected one open beside it. Private to Internal Auditors. */
export function PlanWorkpapers({ plan, role, userId, workpapers, sel, setSel }: { plan: PlanDetail; role: Role; userId: string; workpapers: WorkpaperView[]; sel: string | null; setSel: (id: string) => void }) {
  if (role !== "INTERNAL_AUDITOR") {
    return (
      <div className="ap-pane">
        <div className="ap-lock">
          <b>Workpapers are private to Internal Auditors.</b>
          Sample rationale, evidence references and sign-offs are not shown to Admins, Compliance Managers or anyone else. A signed-off Workpaper can leave only in an export pack.
        </div>
      </div>
    );
  }
  const withAudit = plan.entries.filter((entry) => entry.inPlan && entry.internalAudit);
  const entry = withAudit.find((candidate) => candidate.id === sel) ?? null;
  const workpaper = entry ? workpaperOf(workpapers, entry) : undefined;
  return (
    <div className="ap-pane">
      <div className="ap-cols" style={{ marginTop: 0 }}>
        <section className="hc-card" style={{ minWidth: 0 }} aria-labelledby="ap-wl-h">
          <div className="hc-card-h">
            <h2 id="ap-wl-h">Workpapers</h2>
            <p>
              {workpapers.length} for {plan.year}
            </p>
          </div>
          <div style={{ marginTop: 8 }}>
            {withAudit.length === 0 && <p className="hc-empty" style={{ padding: "6px 18px 14px" }}>No Internal Audit is linked to an entry of this plan yet, so there is no Workpaper to prepare.</p>}
            {withAudit.length > 0 &&
              LANES.map((lane) => {
                const rows = withAudit.filter((candidate) => lane.has(workpaperOf(workpapers, candidate)));
                return (
                  <div key={lane.label}>
                    <p className="hc-lane-h">
                      <i style={{ background: lane.color }} />
                      {lane.label}
                      <small>{rows.length}</small>
                    </p>
                    {rows.length === 0 ? (
                      <p className="ap-muted" style={{ padding: "6px 18px" }}>
                        None.
                      </p>
                    ) : (
                      <ul className="ap-rl">
                        {rows.map((row) => {
                          const w = workpaperOf(workpapers, row);
                          return (
                            <li key={row.id} tabIndex={0} aria-current={entry?.id === row.id} onClick={() => setSel(row.id)} onKeyDown={(event) => event.key === "Enter" && setSel(row.id)}>
                              <div>
                                <div className="t">{row.name}</div>
                                <div className="s">{w ? `Prepared by ${w.preparedByName}` : `${row.internalAudit!.title} · no Workpaper yet`}</div>
                              </div>
                              <div>{w && <Chip {...WORKPAPER_CHIP[w.status]} />}</div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
        <section className="hc-card ap-sticky" style={{ minWidth: 0 }} aria-labelledby="ap-wp-h">
          <div className="hc-card-h">
            <h2 id="ap-wp-h">{entry ? entry.name : "Workpaper"}</h2>
            <p>private to Internal Auditors</p>
          </div>
          <div className="hc-card-b">
            {entry ? (
              <WorkpaperPanel
                key={`${entry.internalAudit!.id}:${workpaper?.id ?? "none"}:${workpaper?.status ?? ""}:${workpaper?.updatedAt ?? ""}`}
                embedded
                internalAuditId={entry.internalAudit!.id}
                auditStatus={entry.internalAudit!.status as "DRAFT" | "LAUNCHED" | "CLOSED"}
                workpaper={workpaper ?? null}
                userId={userId}
              />
            ) : (
              <p className="hc-empty">Pick an area with an Internal Audit to see its Workpaper.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
