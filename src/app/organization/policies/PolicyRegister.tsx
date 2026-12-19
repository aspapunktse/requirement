"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Ring } from "@/components/HomeGraphics";
import type { PaletteItem } from "@/components/JumpPalette";
import { usePagePalette } from "@/components/PaletteProvider";
import { StatusChip } from "@/components/ui/StatusChip";
import { formatDay } from "@/lib/format";
import type { PolicyListRow, PolicyView } from "@/lib/organization-policies";
import type { PolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { PolicyDetail } from "./PolicyDetail";
import { PolicyForm } from "./PolicyForm";
import { POLICY_LANES, policyLane, type PolicyLane } from "./policy-lanes";
import type { PolicyChoices } from "./policy-types";

export const policyHref = (id: string) => `/organization/policies?selected=${encodeURIComponent(id)}`;
const day = (iso: string) => formatDay(`${iso}T00:00:00.000Z`);

function sideOf(policy: PolicyListRow) {
  const review = policy.review;
  return (
    <span className="pl-side">
      {policy.awaitingApproval && <StatusChip tone="accent">Awaiting approval</StatusChip>}
      {review?.state === "OVERDUE" && <StatusChip tone="danger">Review overdue</StatusChip>}
      {review?.state === "DUE" && <StatusChip tone="warn">Review due {review.nextOn ? day(review.nextOn) : ""}</StatusChip>}
      {policy.acknowledgements && policy.acknowledgements.outstanding > 0 && <span className="pl-left">{policy.acknowledgements.outstanding} to acknowledge</span>}
      {!policy.acknowledgements && policy.mineOpen && <span className="pl-left">To acknowledge</span>}
    </span>
  );
}

/**
 * The Organization Policies register (#613, design proposal A) in the Home look: a hero with a ring, stat cards that filter four of
 * the lanes (click to filter, click again to clear), the lanes of rows and the selected policy beside them. Readers get the lanes
 * that apply to them: what they have to acknowledge, and the rest. `selected` is the page's `?selected=` policy, loaded with the
 * acknowledgements in the same snapshot.
 */
export function PolicyRegister({
  policies,
  choices,
  selected,
  acknowledgements,
  selectedId,
  isStaff,
}: {
  policies: PolicyListRow[];
  choices: PolicyChoices | null;
  selected: PolicyView | null;
  acknowledgements: PolicyAcknowledgements | null;
  selectedId: string | null;
  isStaff: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<PolicyLane | null>(null);
  const [adding, setAdding] = useState(false);

  const rows = useMemo(() => policies.map((policy) => ({ policy, lane: policyLane(policy) })), [policies]);
  const counts = useMemo(() => {
    const count: Record<PolicyLane, number> = { WAITING: 0, OVERDUE: 0, SOON: 0, ACK: 0, REST: 0 };
    for (const row of rows) count[row.lane] += 1;
    return count;
  }, [rows]);
  const paletteItems: PaletteItem[] = useMemo(
    () => policies.map((policy) => ({ group: "Policies", icon: "control" as const, label: policy.title, meta: policy.currentLabel ? `Version ${policy.currentLabel}` : "No version in force", href: policyHref(policy.id) })),
    [policies],
  );
  usePagePalette({ items: paletteItems, placeholder: "Jump to a policy…" });

  const lanes = POLICY_LANES.filter((lane) => (isStaff ? true : lane.key === "ACK" || lane.key === "REST"));
  const statLanes = lanes.filter((lane) => lane.filter);
  const shownLanes = lanes.filter((lane) => filter === null || lane.key === filter);
  const toggle = (next: PolicyLane) => setFilter((current) => (current === next ? null : next));
  const total = Math.max(1, policies.length);
  const filterTitle = POLICY_LANES.find((lane) => lane.key === filter)?.title;

  return (
    <div className="hc pl" data-page-id="POLICIES">
      <section className="hc-hero" aria-labelledby="pl-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Organization</span>
          </div>
          <h1 id="pl-title">Policies</h1>
          <p className="hc-lede">
            An Organization Policy is a governing document the Organization keeps, owned by one person and implemented through Organizational Controls.
            {isStaff ? " Here is what waits for an approval, what is due for the owner's review and what readers still have to acknowledge." : " Open one to read the current version and acknowledge it."}
          </p>
        </div>
        {isStaff && (
          <div className="hc-move">
            <Ring
              segments={[
                [counts.REST / total, "var(--rg-success)"],
                [(counts.ACK + counts.SOON + counts.WAITING) / total, "var(--rg-gold)"],
                [counts.OVERDUE / total, "var(--rg-danger)"],
              ]}
              size={92}
              stroke={11}
              center={`${counts.REST}`}
              sub="in order"
              label={`${counts.REST} policies in order, ${counts.WAITING} waiting for approval, ${counts.OVERDUE} with the review overdue`}
            />
            <ul aria-label="Policies by lane" className="pl-legend">
              {POLICY_LANES.map((lane) => (
                <li key={lane.key}>
                  <i style={{ background: lane.color }} aria-hidden="true" />
                  <b>{counts[lane.key]}</b> {lane.title}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {policies.length === 0 && !choices ? (
        <section className="hc-card" aria-label="No policies">
          <div className="hc-done">
            <h3>No policies yet</h3>
            <p>An Admin or a Compliance Manager adds the Organization&apos;s policies.</p>
          </div>
        </section>
      ) : (
        <>
          <section className="hc-stats" aria-label="Filter the register">
            {statLanes.map((lane) => (
              <button key={lane.key} type="button" className={`hc-card hc-stat ${lane.tone ?? ""}`} aria-pressed={filter === lane.key} onClick={() => toggle(lane.key)}>
                <span className="k">
                  {lane.title}
                  <em aria-hidden="true">{filter === lane.key ? "On ✕" : "Filter →"}</em>
                </span>
                <span className="v">{counts[lane.key]}</span>
                <span className="k" style={{ fontWeight: 500 }}>
                  {lane.note}
                </span>
              </button>
            ))}
          </section>

          <div className="pl-main">
            <section className="hc-card" aria-labelledby="pl-register-h">
              <div className="hc-card-h">
                <h2 id="pl-register-h">Register</h2>
                <p>{filterTitle ? `Filtered: ${filterTitle}` : isStaff ? "What needs attention first" : "What you have to acknowledge first"}</p>
                {choices && !adding && (
                  <button type="button" className="hc-btn primary" onClick={() => setAdding(true)}>
                    Add a policy
                  </button>
                )}
              </div>
              {choices && adding && (
                <div className="pl-add">
                  <PolicyForm
                    choices={choices}
                    onCancel={() => setAdding(false)}
                    onDone={(id) => {
                      setAdding(false);
                      router.push(policyHref(id));
                    }}
                  />
                </div>
              )}
              <div className="pl-lanes">
                {shownLanes.map((lane) => {
                  const laneRows = rows.filter((row) => row.lane === lane.key);
                  return (
                    <section key={lane.key} aria-label={lane.title}>
                      <h3 className="hc-lane-h">
                        <i style={{ background: lane.color }} aria-hidden="true" />
                        {lane.title}
                        <small>{laneRows.length}</small>
                      </h3>
                      {laneRows.length === 0 ? (
                        <p className="pl-none">Nothing here.</p>
                      ) : (
                        <ul className="pl-rows">
                          {laneRows.map(({ policy }) => (
                            <li key={policy.id}>
                              <Link className="pl-row" href={policyHref(policy.id)} scroll={false} aria-current={policy.id === selectedId ? "true" : undefined}>
                                <span>
                                  <b>{policy.title}</b>
                                  <small>
                                    {policy.currentLabel ? `Version ${policy.currentLabel}` : "No version in force"} · {policy.owner.name}
                                    {policy.owner.deactivated ? " (deactivated)" : ""} · {policy.controls.map((control) => control.code).join(", ")}
                                  </small>
                                </span>
                                {sideOf(policy)}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            </section>

            <section className="hc-card pl-detail" aria-labelledby="pl-detail-h">
              <div className="hc-card-h">
                <h2 id="pl-detail-h">Policy</h2>
                <p>{selected ? selected.title : ""}</p>
              </div>
              <div className="hc-card-b">
                {selected ? (
                  <PolicyDetail key={`${selected.id}:${selected.updatedAt}:${selected.current?.id ?? ""}`} policy={selected} choices={selected.canEdit ? choices : null} acknowledgements={acknowledgements} />
                ) : (
                  <p className="hc-empty">Pick a policy from the register.</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
