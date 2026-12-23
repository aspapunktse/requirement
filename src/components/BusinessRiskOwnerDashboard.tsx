"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import "@/app/home/home.css";
import "@/app/business-risk-owner/business-risk-owner.css";
import { Ring } from "@/components/HomeGraphics";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { frameworkLabel } from "@/lib/framework-label";
import { formatCompliancePercentage } from "@/lib/requirement-status-rules";
import { RISK_SOURCES, RISK_SOURCE_LABELS, type RiskSourceValue } from "@/lib/risk-source";
import { RiskAppetiteRollup } from "@/components/RiskAppetiteRollup";
import { onboardingStatusTone, riskSeverityTone, riskStatusTone } from "@/lib/status-tones";
import { ONBOARDING_STATUS_LABEL } from "@/lib/internal-audit-system-filter";
import type { OnboardingStatus } from "@prisma/client";

type CatalogItem = { id: string; name: string; version?: string };

type PortfolioSystem = {
  id: string;
  name: string;
  vendor: string | null;
  status: string;
  /** Met ÷ applicable Requirements of the filtered Framework (else the base Framework). */
  compliancePercentage: number | null;
  requirementsMet: number;
  requirementsApplicable: number;
  openRiskCount: number;
};

/** Display order for grouping the System Portfolio by onboarding status. */
const PORTFOLIO_STATUS_ORDER = ["DRAFT", "IN_REVIEW", "APPROVED", "REJECTED", "ONBOARDED", "NOT_SELECTED"];

/** The lifecycle label of a status (Approved shows as ATO); an unknown value is shown as it is. */
const statusText = (status: string) => ONBOARDING_STATUS_LABEL[status as OnboardingStatus] ?? status;

/** An enum value as a word: "OPEN" is "Open". */
const word = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");

type Risk = {
  id: string;
  title: string;
  description: string;
  severity: string;
  likelihood: string;
  status: string;
  source: RiskSourceValue;
  system: { id: string; name: string };
  controlAssessment: { control: { code: string; title: string } } | null;
};

type SystemCompliance = {
  systemId: string;
  systemName: string;
  met: number;
  applicable: number;
  percentage: number | null;
};

type Compliance = {
  /** The Framework the figures are for: the filtered one, else the base Framework. */
  framework: { id: string; name: string; version: string; isBase: boolean } | null;
  met: number;
  applicable: number;
  percentage: number | null;
  bySystem: SystemCompliance[];
};

function buildQuery(businessUnitId: string, frameworkId: string) {
  const params = new URLSearchParams();
  if (businessUnitId) params.set("businessUnitId", businessUnitId);
  if (frameworkId) params.set("frameworkId", frameworkId);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

type Figures = { compliance: Compliance; otherFrameworks: Compliance[]; portfolio: PortfolioSystem[]; risks: Risk[] };
type Result = { key: string; figures?: Figures; error?: string };

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error);
  return (await response.json()) as T;
}

/**
 * Every figure comes from the `/api/business-risk-owner/*` routes, which scope it to the reader. "Per Framework" asks the
 * compliance route once per assigned Framework, so compliance is never worked out a second way.
 */
async function loadFigures(businessUnitId: string, frameworkId: string, frameworks: CatalogItem[]): Promise<Figures> {
  const query = buildQuery(businessUnitId, frameworkId);
  const complianceUrl = (id: string) => `/api/business-risk-owner/compliance${buildQuery(businessUnitId, id)}`;
  const [{ compliance }, { portfolio }, { risks }, others] = await Promise.all([
    getJson<{ compliance: Compliance }>(complianceUrl(frameworkId)),
    getJson<{ portfolio?: PortfolioSystem[] }>(`/api/business-risk-owner/portfolio${query}`),
    getJson<{ risks?: Risk[] }>(`/api/business-risk-owner/risks${query}`),
    Promise.all(frameworkId ? [] : frameworks.map((f) => getJson<{ compliance: Compliance }>(complianceUrl(f.id)))),
  ]);
  return {
    compliance,
    otherFrameworks: others.map((o) => o.compliance).filter((o) => o.framework && o.framework.id !== compliance.framework?.id),
    portfolio: portfolio ?? [],
    risks: risks ?? [],
  };
}

function Meter({ label, percentage, detail }: { label: string; percentage: number | null; detail: string }) {
  return (
    <div className="bro-meter">
      <div>
        <span>{label}</span>
        <b>{detail}</b>
      </div>
      <div className="hc-pb-track" aria-hidden="true">
        <div className="hc-pb-fill" style={{ "--w": `${percentage ?? 0}%` } as React.CSSProperties} />
      </div>
    </div>
  );
}

const figureText = (c: { percentage: number | null; met: number; applicable: number }) => `${formatCompliancePercentage(c.percentage)} (${c.met}/${c.applicable})`;

const SOURCE_TABS: (RiskSourceValue | "")[] = ["", ...RISK_SOURCES];

/** The Risks with a tab per Risk Source (#322), filtered from the rows already in scope. */
function Risks({ risks }: { risks: Risk[] }) {
  const [source, setSource] = useState<RiskSourceValue | "">("");
  const shown = risks.filter((risk) => !source || risk.source === source);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (SOURCE_TABS.indexOf(source) + step + SOURCE_TABS.length) % SOURCE_TABS.length;
    setSource(SOURCE_TABS[next]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next].focus();
  }

  return (
    <>
      <div className="hc-tabs" role="tablist" aria-label="Risk Source" onKeyDown={onKeyDown}>
        {SOURCE_TABS.map((tab) => (
          <button key={tab} type="button" role="tab" id={`bro-tab-${tab || "all"}`} aria-controls="bro-risk-panel" aria-selected={source === tab} tabIndex={source === tab ? 0 : -1} onClick={() => setSource(tab)}>
            {tab ? RISK_SOURCE_LABELS[tab] : "All sources"}
            <span className="n">{risks.filter((risk) => !tab || risk.source === tab).length}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id="bro-risk-panel" aria-labelledby={`bro-tab-${source || "all"}`}>
        {shown.length === 0 ? (
          <p className="hc-empty bro-empty">No Risks in scope.</p>
        ) : (
          <ul className="bro-risks">
            {shown.map((risk) => (
              <li key={risk.id}>
                <div className="t">
                  <span>{risk.title}</span>
                  <StatusChip tone={riskStatusTone(risk.status as Parameters<typeof riskStatusTone>[0])}>{word(risk.status)}</StatusChip>
                </div>
                <p className="bro-note">
                  {risk.system.name} · {RISK_SOURCE_LABELS[risk.source]}
                </p>
                <p>{risk.description}</p>
                <div className="t">
                  <StatusChip tone={riskSeverityTone(risk.severity)}>{`Severity ${word(risk.severity)}`}</StatusChip>
                  <StatusChip tone="neutral">{`Likelihood ${word(risk.likelihood)}`}</StatusChip>
                </div>
                {risk.controlAssessment && (
                  <p className="bro-note">
                    Originated from {risk.controlAssessment.control.code} — {risk.controlAssessment.control.title}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/**
 * The Business Risk Owner dashboard (#55, design A of #506): a hero with the headline compliance ring, a scope bar
 * (Business Unit and Framework, limited to the assigned portfolio passed down as `businessUnits`/`frameworks`), compliance
 * per Framework and per System (Requirements Met ÷ applicable, #90; the base Framework is the headline when no Framework
 * is picked), the System portfolio grouped by onboarding status (#62), the Risk appetite roll-up (#636) and the Risks by
 * Risk Source. Read-only; the server scopes every figure.
 */
export function BusinessRiskOwnerDashboard({
  businessUnits,
  frameworks,
  unrestricted = false,
}: {
  businessUnits: CatalogItem[];
  frameworks: CatalogItem[];
  /** An Admin reads every System, whatever is assigned to them. */
  unrestricted?: boolean;
}) {
  const [businessUnitId, setBusinessUnitId] = useState("");
  const [frameworkId, setFrameworkId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${businessUnitId}|${frameworkId}|${attempt}`;

  useEffect(() => {
    let cancelled = false;
    loadFigures(businessUnitId, frameworkId, frameworks)
      .then((figures) => {
        if (!cancelled) setResult({ key, figures });
      })
      .catch((error: Error) => {
        if (!cancelled) setResult({ key, error: error.message || "Failed to load Business Risk Owner data" });
      });
    return () => {
      cancelled = true;
    };
  }, [businessUnitId, frameworkId, frameworks, key]);

  // Figures of another scope are never shown under this one.
  const current = result?.key === key ? result : null;
  const figures = current?.figures;
  const compliance = figures?.compliance;
  const portfolio = figures?.portfolio ?? [];
  const groups = PORTFOLIO_STATUS_ORDER.map((status) => ({ status, systems: portfolio.filter((s) => s.status === status) })).filter((g) => g.systems.length > 0);
  const openRisks = portfolio.reduce((sum, s) => sum + s.openRiskCount, 0);
  const framework = compliance?.framework;
  const baseNote = !frameworkId && framework?.isBase;
  const assigned = [businessUnits, frameworks].flatMap((list) => (list.length ? [list.map((item) => item.name).join(", ")] : []));
  const loading = <p className="hc-empty">Loading…</p>;

  return (
    <div className="hc bro">
      <section className="hc-hero" aria-labelledby="bro-title">
        <div>
          <span className="hc-eyebrow">Business Risk Owner</span>
          <h1 id="bro-title">My Business Risks</h1>
          <p className="hc-lede">
            Compliance percentage (Requirements met, per Framework), System portfolio, and Risks for Systems within your assigned Business Unit(s) and
            Framework(s).
          </p>
          <p className="hc-chips">
            <Link href="/leadership-reports" className="hc-btn">
              Leadership Reports
            </Link>
            <span className="bro-note">The monthly report to leadership for your Business Units.</span>
          </p>
        </div>
        {compliance && (
          <div className="hc-move">
            <Ring
              segments={[[(compliance.percentage ?? 0) / 100, "var(--rg-success)"]]}
              size={92}
              stroke={10}
              center={formatCompliancePercentage(compliance.percentage)}
              sub="met"
              label={`${compliance.met} of ${compliance.applicable} applicable Requirements met`}
            />
            <ul>
              <li>
                <b>{compliance.met}</b> of {compliance.applicable} Requirements met
              </li>
              <li>
                <b>{portfolio.length}</b> {portfolio.length === 1 ? "System" : "Systems"}
              </li>
              <li>
                <b>{openRisks}</b> open {openRisks === 1 ? "Risk" : "Risks"}
              </li>
            </ul>
          </div>
        )}
      </section>

      <section className="hc-card bro-scope" aria-label="Scope">
        <label>
          Business Unit
          <select aria-label="Filter by Business Unit" className="hc-sel" value={businessUnitId} onChange={(event) => setBusinessUnitId(event.target.value)}>
            <option value="">All assigned</option>
            {businessUnits.map((bu) => (
              <option key={bu.id} value={bu.id}>
                {bu.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Framework
          <select aria-label="Filter by Framework" className="hc-sel" value={frameworkId} onChange={(event) => setFrameworkId(event.target.value)}>
            <option value="">All assigned</option>
            {frameworks.map((f) => (
              <option key={f.id} value={f.id}>
                {frameworkLabel(f)}
              </option>
            ))}
          </select>
        </label>
        <p>
          {unrestricted
            ? "As an Admin you see every System."
            : assigned.length > 0
              ? `Limited to your assigned scope: ${assigned.join(" · ")}`
              : "No Business Unit or Framework is assigned to you yet."}
        </p>
      </section>

      {current?.error && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-rg-danger">
            {current.error}
          </p>
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </div>
      )}

      {!current?.error && (
        <div className="bro-cols">
          <section className="hc-card" aria-labelledby="bro-compliance-h">
            <div className="hc-card-h">
              <h2 id="bro-compliance-h">Compliance</h2>
            </div>
            <div className="hc-card-b">
              {!figures || !compliance ? (
                loading
              ) : (
                <>
                  {framework && (
                    <p className="bro-note">
                      {frameworkLabel(framework)}
                      {baseNote ? " (base Framework: the headline figure when no Framework is selected)" : ""}
                    </p>
                  )}
                  <p className="bro-headline">
                    {formatCompliancePercentage(compliance.percentage)}{" "}
                    <span>
                      ({compliance.met}/{compliance.applicable} applicable Requirements met, pooled across Systems)
                    </span>
                  </p>
                  {figures.otherFrameworks.length > 0 && (
                    <>
                      <h3 className="bro-sub">Other assigned Frameworks</h3>
                      <ul aria-label="Compliance per Framework">
                        {figures.otherFrameworks.map((other) => (
                          <li key={other.framework!.id}>
                            <Meter label={frameworkLabel(other.framework!)} percentage={other.percentage} detail={figureText(other)} />
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {compliance.bySystem.length > 0 && (
                    <>
                      <h3 className="bro-sub">By System{framework ? ` · ${frameworkLabel(framework)}` : ""}</h3>
                      <ul aria-label="Compliance per System">
                        {[...compliance.bySystem]
                          .sort((a, b) => (a.percentage ?? Infinity) - (b.percentage ?? Infinity))
                          .map((s) => (
                            <li key={s.systemId}>
                              <Meter label={s.systemName} percentage={s.percentage} detail={figureText(s)} />
                            </li>
                          ))}
                      </ul>
                    </>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="hc-card" aria-labelledby="bro-portfolio-h">
            <div className="hc-card-h">
              <h2 id="bro-portfolio-h">System Portfolio</h2>
            </div>
            {framework && (
              <p className="bro-note bro-empty">
                Percentages are the share of applicable {frameworkLabel(framework)} Requirements met
                {baseNote ? " (the base Framework, as no Framework is selected)" : ""}.
              </p>
            )}
            {!figures ? (
              <div className="bro-empty">{loading}</div>
            ) : groups.length === 0 ? (
              <p className="hc-empty bro-empty">No Systems are currently associated with this Business Unit.</p>
            ) : (
              groups.map((group) => (
                <div key={group.status}>
                  <h3 className="hc-lane-h">
                    {statusText(group.status)} ({group.systems.length})
                  </h3>
                  <div className="bro-systems">
                    {group.systems.map((system) => (
                      <Link key={system.id} href={`/systems/${system.id}`} className="bro-system">
                        <StatusChip tone={onboardingStatusTone(system.status)}>{statusText(system.status)}</StatusChip>
                        <b>{system.name}</b>
                        {system.vendor && <small>{system.vendor}</small>}
                        <small>
                          {formatCompliancePercentage(system.compliancePercentage)} Requirements met · {system.openRiskCount} open Risk
                          {system.openRiskCount === 1 ? "" : "s"}
                        </small>
                      </Link>
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      <RiskAppetiteRollup businessUnitId={businessUnitId} />

      {!current?.error && (
        <section className="hc-card" aria-labelledby="bro-risks-h">
          <div className="hc-card-h">
            <h2 id="bro-risks-h">Risks</h2>
            <p aria-live="polite">{figures ? `${figures.risks.length} in scope` : ""}</p>
          </div>
          {figures ? <Risks risks={figures.risks} /> : <div className="bro-empty">{loading}</div>}
        </section>
      )}
    </div>
  );
}
