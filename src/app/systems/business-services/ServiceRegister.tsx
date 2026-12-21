"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { BusinessServiceView } from "@/lib/business-services";
import type { RecoveryView } from "@/lib/business-service-recovery";
import type { RegisterItem, RegisterTask, SystemRoleRow } from "@/lib/business-service-register";
import { hoursText, minutesText, REGISTER_FILTERS, TEST_STATE_LABELS, TEST_STATE_TONES, type RegisterFilter } from "@/lib/business-service-register-rules";
import { TIER_LABELS } from "@/lib/business-service-rules";
import { ServicePanel, type PanelSection } from "./ServicePanel";
import { SystemView } from "./SystemView";
import { TasksView } from "./TasksView";
import "@/app/home/home.css";
import "./continuity.css";

type Tab = "register" | "system" | "tasks";
const STAT_TONES = { bad: "danger", warn: "warn", ok: "ok" } as const;

/**
 * The Business Service register (#652, design proposal A) in the Home look: stat cards that filter the table (click to filter, click
 * again to clear), the table of services, and the one in `?selected=` open beside it (Service, Plan, Exercises). The other tabs show
 * a System's services and the acting User's tasks. Pages stay under Systems, with no main-navigation item.
 */
export function ServiceRegister({
  items,
  tasks,
  systemRows,
  systems,
  selected,
  recovery,
  initialSection,
  handed,
}: {
  items: RegisterItem[];
  tasks: RegisterTask[];
  systemRows: SystemRoleRow[];
  systems: { id: string; name: string }[];
  selected: BusinessServiceView | null;
  recovery: RecoveryView | null;
  initialSection: PanelSection;
  /** A save just handed a service over, so it left this reader's list. */
  handed: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("register");
  const [filter, setFilter] = useState<RegisterFilter | null>(null);

  const counts = useMemo(() => {
    const count = Object.fromEntries(REGISTER_FILTERS.map((entry) => [entry.key, 0])) as Record<RegisterFilter, number>;
    for (const item of items) for (const entry of REGISTER_FILTERS) if (entry.states.includes(item.state)) count[entry.key] += 1;
    return count;
  }, [items]);
  const active = REGISTER_FILTERS.find((entry) => entry.key === filter) ?? null;
  const shown = active ? items.filter((item) => active.states.includes(item.state)) : items;
  const toggle = (key: RegisterFilter) => setFilter((current) => (current === key ? null : key));
  const selectedItem = items.find((item) => item.id === selected?.id) ?? null;

  function openTask(task: RegisterTask) {
    setTab("register");
    router.push(`/systems/business-services?selected=${task.serviceId}&section=${task.section}`);
  }

  return (
    <div className="hc bc" data-page-id="BUSINESS_SERVICE_REGISTER">
      <section className="hc-hero" aria-labelledby="bc-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Systems · Business continuity</span>
          </div>
          <h1 id="bc-title">Business Service register</h1>
          <p className="hc-lede">
            What the Organization delivers, who owns it, which Systems and Vendors it needs to recover, and whether its recovery plan has been
            tested. Recovery dependencies are not Control Inheritance: nothing here changes a Control Assessment, a score, a review gate or an ATO.
          </p>
        </div>
      </section>

      {handed && (
        <p role="status" className="bc-note">
          The service is saved. It is no longer in your list: you are no longer its owner.
        </p>
      )}

      <div className="hc-tabs bc-tabs" role="tablist" aria-label="Business continuity views">
        <button type="button" role="tab" aria-selected={tab === "register"} onClick={() => setTab("register")}>
          Register <span className="n">{items.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === "system"} onClick={() => setTab("system")}>
          From the System
        </button>
        <button type="button" role="tab" aria-selected={tab === "tasks"} onClick={() => setTab("tasks")}>
          My tasks <span className="n">{tasks.length}</span>
        </button>
      </div>

      {tab === "system" && <SystemView systems={systems} rows={systemRows} />}
      {tab === "tasks" && <TasksView tasks={tasks} onOpen={openTask} />}
      {tab === "register" && (
        <div className="bc-stack" role="tabpanel">
          <section className="hc-stats" aria-label="Filter the register">
            {REGISTER_FILTERS.map((entry) => (
              <button key={entry.key} type="button" className={`hc-card hc-stat ${entry.tone ? STAT_TONES[entry.tone] : ""}`} aria-pressed={filter === entry.key} onClick={() => toggle(entry.key)}>
                <span className="k">
                  {entry.title}
                  <em aria-hidden="true">{filter === entry.key ? "On ✕" : "Filter →"}</em>
                </span>
                <span className="v">{counts[entry.key]}</span>
                <span className="k" style={{ fontWeight: 500 }}>
                  {entry.note}
                </span>
              </button>
            ))}
          </section>

          <div className="bc-main">
            <section className="hc-card" aria-labelledby="bc-register-h">
              <div className="hc-card-h">
                <h2 id="bc-register-h">Register</h2>
                <p>{active ? `Filtered: ${active.title}` : `${items.length} ${items.length === 1 ? "service" : "services"}`}</p>
                <Link href="/systems/business-services/new" className="hc-btn primary">
                  New Business Service
                </Link>
              </div>
              {items.length === 0 ? (
                <p className="hc-empty" style={{ padding: "0 18px 12px" }}>
                  There are no Business Services you can see.
                </p>
              ) : shown.length === 0 ? (
                <p className="bc-none">Nothing matches this filter.</p>
              ) : (
                <div className="bc-table-wrap">
                  <table className="bc-table">
                    <thead>
                      <tr>
                        <th>Service</th>
                        <th>Tier</th>
                        <th>RTO / RPO</th>
                        <th>Plan</th>
                        <th>Testing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((item) => (
                        <tr key={item.id} aria-current={item.id === selected?.id ? "true" : undefined}>
                          <td>
                            <Link href={`/systems/business-services?selected=${item.id}`} scroll={false}>
                              {item.name}
                            </Link>
                            <small>
                              {item.ownerName} · {item.systemCount + item.hiddenSystemCount + item.vendorCount} dependencies
                              {!item.hasPrimary && item.systemCount + item.hiddenSystemCount + item.vendorCount > 0 ? " · no primary System" : ""}
                            </small>
                          </td>
                          <td>{TIER_LABELS[item.tier]}</td>
                          <td>
                            {hoursText(item.recoveryTimeHours)} / {minutesText(item.recoveryPointMinutes)}
                          </td>
                          <td>{item.currentPlanNumber !== null ? `v${item.currentPlanNumber}` : "No plan"}{item.hasDraftPlan ? <small>draft waiting</small> : null}</td>
                          <td>
                            <StatusChip tone={TEST_STATE_TONES[item.state]}>{TEST_STATE_LABELS[item.state]}</StatusChip>
                            {item.lastSignedOff && <small>Signed off {formatDay(item.lastSignedOff.date)}</small>}
                            {item.openFollowUpRisks > 0 && <small>{item.openFollowUpRisks} open follow-up {item.openFollowUpRisks === 1 ? "Risk" : "Risks"}</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <aside className="hc-card bc-detail" aria-label="Selected Business Service">
              <div className="hc-card-b">
                {selected && recovery && selectedItem ? (
                  <ServicePanel key={`${selected.id}:${initialSection}`} service={selected} recovery={recovery} testState={selectedItem.state} initialSection={initialSection} />
                ) : (
                  <p className="hc-empty">Pick a service in the table to see its targets, plan and exercises.</p>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
