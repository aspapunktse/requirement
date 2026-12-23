import Link from "next/link";
import { registerHref, type View } from "@/lib/regulatory-change-register-rules";
import "@/app/home/home.css";
import "./regulatory-changes.css";

/** The page frame of the Regulatory Change views (#632): the hero and the switch between the views on offer. */
export function RegisterShell({
  view,
  openCount,
  total,
  canOpenFrameworkView,
  children,
}: {
  view: View;
  openCount: number;
  total: number;
  canOpenFrameworkView: boolean;
  children: React.ReactNode;
}) {
  const tabs: { key: View; label: string; count?: number }[] = [
    { key: "register", label: "Register", count: total },
    { key: "open", label: "Open per Framework and owner", count: openCount },
    ...(canOpenFrameworkView ? [{ key: "frameworks" as const, label: "Framework Owner view" }] : []),
  ];
  return (
    <div className="hc rc" data-page-id="REGULATORY_CHANGES">
      <section className="hc-hero" aria-labelledby="rc-title">
        <div>
          <div className="hc-who">
            <span className="hc-eyebrow">
              <Link href="/frameworks">Frameworks</Link> · Regulatory Changes
            </span>
          </div>
          <h1 id="rc-title">{view === "frameworks" ? "Changes by Framework" : "Change register"}</h1>
          <p className="hc-lede">
            {view === "frameworks"
              ? "Start from the Framework: its version, the Draft that supersedes it and what differs, with the changes against it."
              : "Changes to a standard or law you already have loaded: decide whether each applies, and see what it would reach before the revised version is published."}
          </p>
        </div>
      </section>
      <nav className="hc-tabs rc-tabs" aria-label="Regulatory change views">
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
