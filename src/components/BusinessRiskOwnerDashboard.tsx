"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { frameworkLabel } from "@/lib/framework-label";
import { formatCompliancePercentage } from "@/lib/requirement-status-rules";
import { RISK_SOURCES, RISK_SOURCE_LABELS, type RiskSourceValue } from "@/lib/risk-source";
import { RiskAppetiteRollup } from "@/components/RiskAppetiteRollup";
import { onboardingStatusTone, riskStatusTone } from "@/lib/status-tones";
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

/**
 * The Business Risk Owner's three views: a compliance-% breakdown (Requirements
 * Met ÷ applicable, per Framework, #90; the base Framework when no Framework
 * filter is set), a System Portfolio grouped by onboarding status (see #62),
 * and a Risk queue — all
 * scoped to the acting user's assigned Business Unit(s)/Framework(s)
 * server-side, and all filterable together by an explicit Business Unit
 * and/or Framework picked from the assigned portfolio (the
 * `businessUnits`/`frameworks` props — passed down from the server
 * component, since this app has no general "who am I" client endpoint
 * outside the dev-only acting-user stub). See #55.
 */
export function BusinessRiskOwnerDashboard({
  businessUnits,
  frameworks,
}: {
  businessUnits: CatalogItem[];
  frameworks: CatalogItem[];
}) {
  const [businessUnitId, setBusinessUnitId] = useState("");
  const [frameworkId, setFrameworkId] = useState("");
  const [source, setSource] = useState<RiskSourceValue | "">("");
  const [risks, setRisks] = useState<Risk[] | null>(null);
  const [compliance, setCompliance] = useState<Compliance | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSystem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useMemo(() => buildQuery(businessUnitId, frameworkId), [businessUnitId, frameworkId]);

  // The Risk queue alone also filters by Risk Source (#322); compliance and the portfolio have no source.
  const riskQuery = useMemo(() => {
    if (!source) return query;
    return `${query ? `${query}&` : "?"}source=${source}`;
  }, [query, source]);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    Promise.all([
      fetch(`/api/business-risk-owner/risks${riskQuery}`),
      fetch(`/api/business-risk-owner/compliance${query}`),
      fetch(`/api/business-risk-owner/portfolio${query}`),
    ]).then(async ([risksRes, complianceRes, portfolioRes]) => {
      if (cancelled) return;
      if (!risksRes.ok || !complianceRes.ok || !portfolioRes.ok) {
        const failed = [risksRes, complianceRes, portfolioRes].find((res) => !res.ok);
        const body = await failed!.json();
        setError(body.error ?? "Failed to load Business Risk Owner data");
        setRisks([]);
        setCompliance(null);
        setPortfolio([]);
        return;
      }
      const risksBody = await risksRes.json();
      const complianceBody = await complianceRes.json();
      const portfolioBody = await portfolioRes.json();
      setRisks(risksBody.risks ?? []);
      setCompliance(complianceBody.compliance ?? null);
      setPortfolio(portfolioBody.portfolio ?? []);
    });

    return () => {
      cancelled = true;
    };
  }, [query, riskQuery]);

  const portfolioByStatus = useMemo(() => {
    if (!portfolio) return null;
    const groups = new Map<string, PortfolioSystem[]>();
    for (const system of portfolio) {
      const group = groups.get(system.status) ?? [];
      group.push(system);
      groups.set(system.status, group);
    }
    return PORTFOLIO_STATUS_ORDER.map((status) => ({ status, systems: groups.get(status) ?? [] })).filter(
      (group) => group.systems.length > 0,
    );
  }, [portfolio]);

  return (
    <div className="flex flex-col gap-6">
      {error && <p className="text-sm text-rg-danger">{error}</p>}

      <div className="flex gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Business Unit
          <select
            aria-label="Filter by Business Unit"
            className="rounded border border-rg-control p-2"
            value={businessUnitId}
            onChange={(event) => setBusinessUnitId(event.target.value)}
          >
            <option value="">All assigned</option>
            {businessUnits.map((bu) => (
              <option key={bu.id} value={bu.id}>
                {bu.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Framework
          <select
            aria-label="Filter by Framework"
            className="rounded border border-rg-control p-2"
            value={frameworkId}
            onChange={(event) => setFrameworkId(event.target.value)}
          >
            <option value="">All assigned</option>
            {frameworks.map((framework) => (
              <option key={framework.id} value={framework.id}>
                {frameworkLabel(framework)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section>
        <h2 className="mb-2 text-lg">Compliance</h2>
        {compliance === null ? (
          <p className="text-sm text-rg-muted">Loading…</p>
        ) : (
          <>
            {compliance.framework && (
              <p className="mb-1 text-sm text-rg-muted">
                {frameworkLabel(compliance.framework)}
                {!frameworkId && compliance.framework.isBase
                  ? " (base Framework: the headline figure when no Framework is selected)"
                  : ""}
              </p>
            )}
            <p className="text-2xl">
              {formatCompliancePercentage(compliance.percentage)}{" "}
              <span className="text-sm font-normal text-rg-muted">
                ({compliance.met}/{compliance.applicable} applicable Requirements met, pooled across Systems)
              </span>
            </p>
            <ul className="mt-3 flex flex-col gap-2">
              {compliance.bySystem.map((s) => (
                <li
                  key={s.systemId}
                  className="flex items-center justify-between rounded border border-rg-line p-2 text-sm"
                >
                  <span>{s.systemName}</span>
                  <span className="text-rg-muted">
                    {formatCompliancePercentage(s.percentage)} ({s.met}/{s.applicable})
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-lg">System Portfolio</h2>
        {compliance?.framework && (
          <p className="mb-2 text-xs text-rg-muted">
            Percentages are the share of applicable {frameworkLabel(compliance.framework)} Requirements met
            {!frameworkId && compliance.framework.isBase ? " (the base Framework, as no Framework is selected)" : ""}.
          </p>
        )}
        {portfolioByStatus === null ? (
          <p className="text-sm text-rg-muted">Loading…</p>
        ) : portfolioByStatus.length === 0 ? (
          <p className="text-sm text-rg-muted">No Systems are currently associated with this Business Unit.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {portfolioByStatus.map((group) => (
              <div key={group.status}>
                <h3 className="mb-2 text-sm text-rg-muted">
                  {statusText(group.status)} ({group.systems.length})
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {group.systems.map((system) => (
                    <Link
                      key={system.id}
                      href={`/systems/${system.id}`}
                      className="flex flex-col gap-1 rounded border border-rg-line p-2 text-sm hover:border-rg-muted"
                    >
                      <StatusChip tone={onboardingStatusTone(system.status)}>{statusText(system.status)}</StatusChip>
                      <span className="font-medium">{system.name}</span>
                      {system.vendor && <span className="text-xs text-rg-muted">{system.vendor}</span>}
                      <span className="text-xs text-rg-muted">
                        {formatCompliancePercentage(system.compliancePercentage)} Requirements met ·{" "}
                        {system.openRiskCount} open Risk{system.openRiskCount === 1 ? "" : "s"}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <RiskAppetiteRollup businessUnitId={businessUnitId} />

      <section>
        <h2 className="mb-2 text-lg">Risks</h2>
        <label className="mb-2 flex flex-col gap-1 text-sm">
          Risk Source
          <select
            aria-label="Filter Risks by Risk Source"
            className="rounded border border-rg-control p-2"
            value={source}
            onChange={(event) => setSource(event.target.value as RiskSourceValue | "")}
          >
            <option value="">All sources</option>
            {RISK_SOURCES.map((candidate) => (
              <option key={candidate} value={candidate}>
                {RISK_SOURCE_LABELS[candidate]}
              </option>
            ))}
          </select>
        </label>
        {risks === null ? (
          <p className="text-sm text-rg-muted">Loading…</p>
        ) : risks.length === 0 ? (
          <p className="text-sm text-rg-muted">No Risks in scope.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {risks.map((risk) => (
              <li key={risk.id} className="rounded border border-rg-line p-3">
                <div className="mb-1 flex items-center gap-2 font-medium">
                  <span>{risk.title}</span>
                  <StatusChip tone={riskStatusTone(risk.status as Parameters<typeof riskStatusTone>[0])}>
                    {risk.status}
                  </StatusChip>
                </div>
                <p className="text-xs text-rg-muted">System: {risk.system.name}</p>
                <p className="text-sm text-rg-muted">{risk.description}</p>
                <p className="text-xs text-rg-muted">
                  Severity: {risk.severity} · Likelihood: {risk.likelihood}
                </p>
                <p className="text-xs text-rg-muted">Source: {RISK_SOURCE_LABELS[risk.source]}</p>
                {risk.controlAssessment && (
                  <p className="text-xs text-rg-muted">
                    Originated from {risk.controlAssessment.control.code} —{" "}
                    {risk.controlAssessment.control.title}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
