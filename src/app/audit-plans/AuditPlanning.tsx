"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ring } from "@/components/HomeGraphics";
import { AuditPlanCreateForm } from "@/components/AuditPlanCreateForm";
import { PLAN_STATUS_LABEL, type PlanDetail, type PlanSummary } from "@/lib/audit-plan-rules";
import type { PackLogRow } from "@/lib/audit-pack-rules";
import type { WorkpaperView } from "@/lib/workpaper-rules";
import { PlanApproval } from "./PlanApproval";
import { PlanExport } from "./PlanExport";
import { PlanRegister } from "./PlanRegister";
import { PlanWorkpapers } from "./PlanWorkpapers";
import type { AuditPlanChoices } from "./plan-actions";
import { progress } from "./plan-view";
import "@/app/home/home.css";
import "./audit-planning.css";

export type PlanTask = { id: string; kind: string; title: string; subtitle?: string; status: string; href: string };
type Role = "INTERNAL_AUDITOR" | "ADMIN";
type Tab = "plan" | "approval" | "wp" | "export" | "tasks";

const TABS: [Tab, string][] = [
  ["plan", "Plan"],
  ["approval", "Approval and progress"],
  ["wp", "Workpapers"],
  ["export", "Export pack"],
  ["tasks", "My tasks"],
];

function Hero({ plan, role, userName }: { plan: PlanDetail; role: Role; userName: string }) {
  const p = progress(plan);
  const step = plan.status === "SUBMITTED" ? 2 : plan.status === "APPROVED" || plan.status === "SUPERSEDED" ? 3 : 1;
  const approved = plan.status === "APPROVED" || plan.status === "SUPERSEDED";
  return (
    <section className="hc-hero ap-np" aria-labelledby="ap-title">
      <div>
        <span className="hc-eyebrow">Internal Audits · Audit Plan</span>
        <h1 id="ap-title">Audit plan register</h1>
        <p className="hc-lede">
          Every System, Compliance Boundary and Organization Control gets a score from its criticality, its open Nonconformities and the months since its last Internal Audit. The plan is the first audits by rank. An Internal Auditor can override a rank with a reason, an Admin approves the plan, and a second Internal Auditor signs off each Workpaper.
        </p>
        <p className="hc-chips">
          <span className="ap-chip cut">
            Acting as {userName}, {role === "ADMIN" ? "Admin" : "Internal Auditor"}
          </span>
        </p>
      </div>
      <div className="hc-move">
        {approved ? (
          <>
            <Ring segments={[[p.n ? p.closed / p.n : 0, "var(--rg-success)"], [p.n ? p.launched / p.n : 0, "var(--rg-gold)"]]} size={84} stroke={10} center={`${p.closed}/${p.n}`} sub="closed" label={`${p.closed} of ${p.n} audits closed`} />
            <ul>
              <li><i style={{ background: "var(--rg-success)" }} /><b>{p.closed}</b>closed</li>
              <li><i style={{ background: "var(--rg-gold)" }} /><b>{p.launched}</b>launched</li>
              <li><i style={{ background: "var(--rg-line)" }} /><b>{p.n - p.closed - p.launched}</b>not launched</li>
            </ul>
          </>
        ) : (
          <>
            <Ring segments={[[step / 3, "var(--rg-accent)"]]} size={84} stroke={10} center={`${step}/3`} sub="plan steps" label={`Step ${step} of 3`} />
            <ul>
              <li><i style={{ background: "var(--rg-accent)" }} />1 Draft and score</li>
              <li><i style={{ background: step >= 2 ? "var(--rg-accent)" : "var(--rg-line)" }} />2 Admin approval</li>
              <li><i style={{ background: "var(--rg-line)" }} />3 Frozen, audits start</li>
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

/**
 * The Audit Plan page (#640, picked design A of #637): the hero, the plan's year and revision, and five tabs on one plan: the ranked
 * register with the selected area beside it, approval and progress, Workpapers, the export pack and My tasks. Mutations go through the
 * routes and refresh the page; every refusal shows the server's message where it was made.
 */
export function AuditPlanning({
  plan,
  plans,
  role,
  userId,
  userName,
  choices,
  workpapers,
  tasks,
  packLog,
  organizationName,
  today,
  defaultYear,
}: {
  plan: PlanDetail | null;
  plans: PlanSummary[];
  role: Role;
  userId: string;
  userName: string;
  choices: AuditPlanChoices;
  workpapers: WorkpaperView[];
  tasks: PlanTask[];
  packLog: PackLogRow[];
  organizationName: string | null;
  today: string;
  defaultYear: number;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(role === "ADMIN" && plan?.status === "SUBMITTED" ? "approval" : "plan");
  const [sel, setSel] = useState<string | null>(plan?.entries[0]?.id ?? null);

  if (!plan) {
    return (
      <div className="hc ap">
        <section className="hc-card" aria-labelledby="ap-empty-h">
          <div className="hc-card-h">
            <h1 id="ap-empty-h" style={{ fontSize: "1.1rem" }}>Audit plan register</h1>
          </div>
          <div className="hc-card-b ap-stack">
            <p className="hc-empty">There is no Audit Plan yet. An Internal Auditor drafts the plan of a year, submits it, and an Admin approves it.</p>
            {role === "INTERNAL_AUDITOR" ? <AuditPlanCreateForm defaultYear={defaultYear} /> : <p className="ap-muted">An Internal Auditor starts the plan of a year.</p>}
          </div>
        </section>
      </div>
    );
  }

  const goWorkpaper = (id: string) => {
    setSel(id);
    setTab("wp");
  };
  return (
    <div className="hc ap">
      <Hero plan={plan} role={role} userName={userName} />
      <section className="hc-card">
        <div className="hc-tabs ap-np" role="tablist" aria-label="Audit planning">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              <span>{label}</span>
              {key === "tasks" && <span className="n">{tasks.length}</span>}
            </button>
          ))}
        </div>
        <div className="ap-pane ap-np" style={{ paddingBottom: 0 }}>
          <div className="ap-row">
            <label className="ap-row ap-muted">
              Year and revision
              <select className="ap-sel" aria-label="Year and revision" value={plan.id} onChange={(event) => router.push(`/audit-plans/${event.target.value}`)}>
                {plans.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.year}, revision {candidate.revision} · {PLAN_STATUS_LABEL[candidate.status]}
                  </option>
                ))}
              </select>
            </label>
            {role === "INTERNAL_AUDITOR" && !plans.some((candidate) => candidate.year === defaultYear) && (
              <details>
                <summary className="hc-btn" style={{ display: "inline-flex" }}>Start the {defaultYear} plan</summary>
                <div style={{ marginTop: 8 }}>
                  <AuditPlanCreateForm defaultYear={defaultYear} />
                </div>
              </details>
            )}
          </div>
        </div>
        <div role="tabpanel">
          {tab === "plan" && <PlanRegister plan={plan} role={role} choices={choices} workpapers={workpapers} today={today} sel={sel} setSel={setSel} openWorkpaper={() => goWorkpaper(sel ?? plan.entries[0]?.id ?? "")} />}
          {tab === "approval" && <PlanApproval plan={plan} role={role} today={today} />}
          {tab === "wp" && <PlanWorkpapers plan={plan} role={role} userId={userId} workpapers={workpapers} sel={sel} setSel={setSel} />}
          {tab === "export" && <PlanExport plan={plan} role={role} workpapers={workpapers} packLog={packLog} organizationName={organizationName} />}
          {tab === "tasks" && (
            <div className="ap-pane">
              {tasks.length === 0 ? (
                <div className="hc-done">
                  <h3>Nothing waits for you</h3>
                  <p>Plan approvals, sign-offs and returned Workpapers show up here.</p>
                </div>
              ) : (
                <ul className="hc-tasks" aria-label="My tasks">
                  {tasks.map((task) => (
                    <li key={task.id} className="hc-task" style={{ gridTemplateColumns: "minmax(0, 1fr) auto auto" }}>
                      <div className="t">
                        <b>{task.title}</b>
                        <small>{task.subtitle}</small>
                      </div>
                      <span className="ap-chip rev">{task.status}</span>
                      <Link className="hc-btn go" href={task.href}>
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
