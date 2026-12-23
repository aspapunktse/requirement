import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import { STATUS_LABEL } from "@/app/systems/systems-types";
import { NO_AI_GROUP_TEXT, RISK_TIERS, RISK_TIER_LABELS } from "@/lib/ai-use-case-rules";
import { laneOf, registerHref, tierCounts } from "@/lib/ai-use-case-register-rules";
import type { AiSystemRow } from "@/lib/ai-use-case-register";
import type { UseCaseListItem } from "@/lib/ai-use-cases";
import { onboardingStatusTone } from "@/lib/status-tones";
import { StateChip, TierChip } from "./chips";

const ofSystem = (items: UseCaseListItem[], systemId: string) => items.filter((item) => item.systemId === systemId);
const plural = (count: number) => `${count} ${count === 1 ? "use case" : "use cases"}`;

function TierMix({ items }: { items: UseCaseListItem[] }) {
  if (items.length === 0) return null;
  const counts = tierCounts(items);
  const present = RISK_TIERS.filter((tier) => counts[tier] > 0);
  return (
    <span className="ai-mix">
      <span className="ai-mix-bar" aria-hidden="true">
        {present.map((tier) => (
          <i key={tier} className={`tier-${tier}`} style={{ flexGrow: counts[tier] }} />
        ))}
      </span>
      <small>{present.map((tier) => `${counts[tier]} ${RISK_TIER_LABELS[tier]}`).join(", ")}</small>
    </span>
  );
}

/** One System: its ATO beside its use cases as cards, and the selected one below (`detail`). Design proposal C. */
export function SystemPane({
  system,
  items,
  selected,
  hrefFor,
  detail,
}: {
  system: AiSystemRow;
  items: UseCaseListItem[];
  selected: string | null;
  hrefFor: (useCaseId: string) => string;
  detail: React.ReactNode;
}) {
  const own = ofSystem(items, system.id);
  return (
    <div className="ai-stack">
      <section className="hc-card" aria-labelledby="ai-system-h">
        <div className="hc-card-h">
          <h2 id="ai-system-h">
            <Link href={`/systems/${system.id}`}>{system.name}</Link>
          </h2>
          <p>Owner {system.ownerName}</p>
        </div>
        <div className="hc-card-b ai-sec">
          <div className="ai-ato">
            <span>
              System status <StatusChip tone={onboardingStatusTone(system.status)}>{STATUS_LABEL[system.status]}</StatusChip>
            </span>
            <p>AI use cases are shown on the System, but their decisions don&apos;t change or block its ATO.</p>
          </div>
          <div className="ai-head">
            <span className="ai-muted">{plural(own.length)} on this System. Each is decided on its own.</span>
            {system.canRegister && (
              <Link href={`/systems/ai-use-cases/new?system=${encodeURIComponent(system.id)}`} className="hc-btn primary">
                Register a use case on this System
              </Link>
            )}
          </div>
          {own.length === 0 ? (
            <p className="hc-empty">No AI use cases on this System yet.</p>
          ) : (
            <ul className="ai-cards">
              {own.map((item) => (
                <li key={item.id}>
                  <Link href={hrefFor(item.id)} scroll={false} aria-current={item.id === selected ? "true" : undefined} className={item.reviewStatus === "REJECTED" ? "rejected" : undefined}>
                    <b>{item.name}</b>
                    <span className="ai-head">
                      <TierChip tier={item.riskTier} />
                      <StateChip lane={laneOf(item)} />
                    </span>
                    <span className="ai-clamp">{item.intendedUse}</span>
                    <small>
                      {item.ownerName} · {item.modelReference}
                    </small>
                    {item.canDecide && <small className="you">You can decide</small>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section className="hc-card" aria-label="Selected AI use case">
        <div className="hc-card-b">{detail}</div>
      </section>
    </div>
  );
}

/** The System view (#656, design proposal C): the Systems the viewer can see, their own first, and the picked one. */
export function SystemView({
  systems,
  items,
  systemId,
  selected,
  groupSet,
  detail,
}: {
  systems: AiSystemRow[];
  items: UseCaseListItem[];
  systemId: string | null;
  selected: string | null;
  groupSet: boolean;
  detail: React.ReactNode;
}) {
  const system = systems.find((entry) => entry.id === systemId);
  return (
    <div className="ai-stack">
      {!groupSet && <p className="ai-note">{NO_AI_GROUP_TEXT}</p>}
      <div className="ai-split">
        <section className="hc-card" aria-labelledby="ai-systems-h">
          <div className="hc-card-h">
            <h2 id="ai-systems-h">Systems</h2>
            <p>{systems.length}</p>
          </div>
          {systems.length === 0 ? (
            <p className="ai-empty">There are no Systems you can see.</p>
          ) : (
            <ul className="ai-rows ai-systems">
              {systems.map((entry) => {
                const own = ofSystem(items, entry.id);
                const waiting = own.filter((item) => item.reviewStatus === "PENDING_REVIEW").length;
                return (
                  <li key={entry.id}>
                    <Link href={registerHref({ view: "system", system: entry.id })} scroll={false} aria-current={entry.id === systemId ? "true" : undefined}>
                      <span className="ai-head">
                        <b>{entry.name}</b>
                        <StatusChip tone={onboardingStatusTone(entry.status)}>{STATUS_LABEL[entry.status]}</StatusChip>
                      </span>
                      <small>
                        Owner {entry.ownerName} · {plural(own.length)}
                        {waiting > 0 ? `, ${waiting} waiting` : ""}
                      </small>
                      <TierMix items={own} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        {system ? (
          <SystemPane system={system} items={items} selected={selected} hrefFor={(id) => registerHref({ view: "system", system: system.id, selected: id })} detail={detail} />
        ) : (
          <p className="hc-empty">Pick a System to see its AI use cases.</p>
        )}
      </div>
    </div>
  );
}
