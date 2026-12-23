import Link from "next/link";
import { Ring } from "@/components/HomeGraphics";
import { NO_AI_GROUP_TEXT, RISK_TIERS, RISK_TIER_LABELS } from "@/lib/ai-use-case-rules";
import { laneCounts, registerHref, tierCounts, type RegisterView } from "@/lib/ai-use-case-register-rules";
import type { AiRegisterData } from "@/lib/ai-use-case-register";
import "@/app/home/home.css";
import "./ai-use-cases.css";

/** The page frame of the register (#656): the hero with its approved ring and tier counts, and the switch between the views. */
export function RegisterShell({ view, data, children }: { view: RegisterView; data: AiRegisterData; children: React.ReactNode }) {
  const total = data.items.length;
  const lanes = laneCounts(data.items);
  const tiers = tierCounts(data.items);
  const waiting = data.items.filter((item) => item.canDecide).length;
  const part = (count: number) => (total ? count / total : 0);
  const tabs: { key: RegisterView; label: string; count?: number }[] = [
    { key: "register", label: "Register", count: total },
    { key: "system", label: "From the System", count: data.systems.length },
    { key: "group", label: "AI Review Group", count: waiting || undefined },
  ];
  return (
    <div className="hc ai" data-page-id="AI_USE_CASES">
      <section className="hc-hero" aria-labelledby="ai-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">Systems · AI use cases</span>
          </div>
          <h1 id="ai-title">{view === "system" ? "AI use cases on your Systems" : "AI use case register"}</h1>
          <p className="hc-lede">
            Every AI use case is recorded against a System, given an EU AI Act risk tier and decided by one Review Group. The decision
            never changes or blocks a System&apos;s ATO.
          </p>
          <p className="ai-muted">{data.groupSet ? `Decided by: ${data.groupName}.${data.isGroupMember ? " You are a member." : ""}` : NO_AI_GROUP_TEXT}</p>
        </div>
        <div className="hc-move ai-move">
          <Ring
            segments={[[part(lanes.approved), "var(--rg-success)"], [part(lanes.pending + lanes.back), "var(--rg-gold)"], [part(lanes.rejected), "var(--rg-danger)"]]}
            size={84}
            stroke={10}
            center={`${lanes.approved}/${total}`}
            sub="approved"
            label={`${lanes.approved} of ${total} AI use cases approved`}
          />
          <ul aria-label="Use cases per risk tier">
            {RISK_TIERS.map((tier) => (
              <li key={tier}>
                <Link href={registerHref({ tier })}>
                  <i className={`ai-dot tier-${tier}`} />
                  <b>{tiers[tier]}</b> {RISK_TIER_LABELS[tier]}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <nav className="hc-tabs ai-tabs" aria-label="AI use case views">
        {tabs.map((tab) => (
          <Link key={tab.key} href={registerHref({ view: tab.key })} aria-current={tab.key === view ? "page" : undefined}>
            {tab.label} {tab.count !== undefined && <span className="n">{tab.count}</span>}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
