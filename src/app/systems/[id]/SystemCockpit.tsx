"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import { ChangeOwnerDialog } from "@/components/ChangeOwnerDialog";
import { ChangeBusinessSystemOwnerDialog } from "@/components/ChangeBusinessSystemOwnerDialog";
import { compliancePercentage, formatCompliancePercentage } from "@/lib/requirement-status-rules";
import { joinNames } from "@/lib/framework-suggestions";
import { onboardingStatusTone } from "@/lib/status-tones";
import { ago, initialsOf } from "@/app/home/home-format";
import { Ring } from "@/components/HomeGraphics";
import type { PaletteItem } from "@/components/JumpPalette";
import { usePagePalette } from "@/components/PaletteProvider";
import type { HomeIconKey } from "@/components/home-types";
import { roleLabel } from "@/app/home/role-label";
import "@/app/home/home.css";
import "@/app/systems/systems.css";
import "./system-cockpit.css";
import { CiaBars } from "@/app/systems/CiaBars";
import { SensitivityChip } from "@/components/SensitivityChip";
import { IMPACT_LABEL, IMPACT_RANK, STATUS_LABEL } from "@/app/systems/systems-types";
import { DecisionDialog } from "./DecisionDialog";
import { ReopenNotSelectedDialog } from "./ReopenNotSelectedDialog";
import { RiskGrid } from "./RiskGrid";
import { Stack } from "./Stack";
import { currentTab, serverTab, subscribeToHash, writeHash } from "./system-hash";
import { controlHash, formatDay, lifecycleStages, visibleTabs } from "./system-page-logic";
import { evaluationSteps } from "@/lib/evaluation-stages";
import {
  CONTROL_STATUS_ORDER,
  SOURCE_KEYS,
  SOURCE_COLOR,
  SOURCE_LABEL,
  STATUS_COLOR,
  STATUS_TEXT,
  TAB_LABEL,
  type FrameworkSummary,
  type SystemPageView,
  type TabKey,
} from "./system-page-types";

const DAY_MS = 86_400_000;
/** The Needs attention tile shows this many items before "N more →". */
export const ATTENTION_SHOWN = 6;

const TAB_ICON: Record<TabKey, HomeIconKey> = {
  overview: "grid",
  evaluation: "bolt",
  controls: "control",
  requirements: "layers",
  risks: "risk",
  providers: "building",
  documentation: "layers",
  profile: "system",
  activity: "bolt",
};

const ACTIVITY_COLOR = { ok: "var(--rg-success)", warn: "var(--rg-gold)", danger: "var(--rg-danger)", accent: "var(--rg-accent)" };
const prefersReducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const frameworkParts = (framework: FrameworkSummary) => [
  { value: framework.met, color: "var(--rg-success)", label: "Met" },
  { value: framework.partial, color: "var(--rg-gold)", label: "Partially met" },
  { value: framework.notMet, color: "var(--rg-danger)", label: "Not met" },
];

type NavigationOptions = { scroll?: boolean };

export function SystemCockpit({
  view,
  panels,
  banner,
}: {
  view: SystemPageView;
  panels: Record<Exclude<TabKey, "overview">, ReactNode>;
  /** Shown between the header card and the tabs, e.g. an open Change Review (#334). */
  banner?: ReactNode;
}) {
  const router = useRouter();
  const { system, counts } = view;
  const hashTab = useSyncExternalStore(subscribeToHash, currentTab, serverTab);
  const [frameworkId, setFrameworkId] = useState<string | null>(null);
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [deciding, setDeciding] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [changingOwner, setChangingOwner] = useState(false);
  const [changingBso, setChangingBso] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Bumped after a header action, so the mounted (but hidden) Approval panel is read again.
  const [approvalVersion, setApprovalVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const tabKeys = useMemo(() => visibleTabs(system.evaluation !== null), [system.evaluation]);
  // `#evaluation` on a classic System names a tab it doesn't have: show the Overview.
  const tab = tabKeys.includes(hashTab) ? hashTab : "overview";

  /** Go to a hash: a tab (`#controls`) or a Control's drawer (`#controls/A.5.13`). */
  function goHash(hash: string, options: NavigationOptions = {}) {
    writeHash(hash);
    if (options.scroll) tabsRef.current?.scrollIntoView?.({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }
  const goTab = (key: TabKey, options: NavigationOptions = {}) => goHash(`#${key}`, options);
  /** Switch to the Profile tab, then bring the Suggested Frameworks section into view and focus it (it renders after the switch). */
  function reviewSuggestions() {
    goTab("profile");
    setTimeout(() => {
      const section = document.getElementById("sc-suggest");
      section?.scrollIntoView?.({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      section?.focus({ preventScroll: true });
    }, 0);
  }

  // Coming back to the Overview shows what was changed on another tab: the tiles are read on the server.
  const previousTab = useRef(tab);
  useEffect(() => {
    if (tab === "overview" && previousTab.current !== "overview") router.refresh();
    previousTab.current = tab;
  }, [tab, router]);

  // The sliding indicator sits under the selected tab; it is moved directly, not through state.
  useLayoutEffect(() => {
    const place = () => {
      const selected = tabsRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      const indicator = indicatorRef.current;
      if (!selected || !indicator) return;
      indicator.style.width = `${selected.offsetWidth}px`;
      indicator.style.transform = `translateX(${selected.offsetLeft}px)`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [tab, counts.openRisks]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: globalThis.MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabKeys.indexOf(tab);
    const last = tabKeys.length - 1;
    const target = event.key === "ArrowRight" ? (index + 1) % tabKeys.length : event.key === "ArrowLeft" ? (index + last) % tabKeys.length : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (target < 0) return;
    event.preventDefault();
    goTab(tabKeys[target]);
    document.getElementById(`sc-tab-${tabKeys[target]}`)?.focus();
  }

  async function post(path: "submit" | "onboard", failure: string) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/systems/${system.id}/${path}`, { method: "POST" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setError(body.error ?? failure);
        return;
      }
      setApprovalVersion((version) => version + 1);
      router.refresh();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const paletteItems: PaletteItem[] = useMemo(
    () => [
      ...tabKeys.map((key): PaletteItem => ({
        group: "Tabs",
        icon: TAB_ICON[key],
        label: TAB_LABEL[key],
        meta: key === "controls" ? `${counts.controls}` : key === "requirements" ? `${counts.requirements}` : key === "risks" ? `${counts.openRisks} open` : key === "providers" ? `${counts.providers}` : "",
        href: `#${key}`,
      })),
      ...view.controlList.map((control): PaletteItem => ({ group: "Controls", icon: "control", label: control.title, meta: control.code, href: controlHash(control.code) })),
    ],
    [counts, view.controlList, tabKeys],
  );
  usePagePalette({ items: paletteItems, onSelect: (item) => goHash(item.href, { scroll: true }), placeholder: "Jump to a tab or a Control…" });

  const next = view.nextStep;
  const tabCount: Partial<Record<TabKey, { n: number; hot?: boolean }>> = {
    controls: { n: counts.controls },
    requirements: { n: counts.requirements },
    risks: { n: counts.openRisks, hot: counts.openRisks > 0 },
    providers: { n: counts.providers },
  };

  return (
    <div className="hc sc" data-page-id={`SYSTEM . ${roleLabel(view.role).toUpperCase()}`}>
      <div className="sc-crumbrow">
        <nav aria-label="Breadcrumb" className="sc-crumbs">
          <Link href="/systems">Systems</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page">{system.name}</span>
        </nav>
        <p className="sc-hint">
          <kbd className="hc-kbd">Ctrl K</kbd>{" "}
          to jump to a tab or a Control
        </p>
      </div>

      <CockpitHeader
        view={view}
        error={error}
        onChangeBso={() => setChangingBso(true)}
        onReviewSuggestions={reviewSuggestions}
        onReopen={() => setReopening(true)}
        actions={(
          <CockpitHeaderActions
            system={system}
            next={next}
            canChangeOwner={view.canChangeOwner}
            busy={busy}
            menuRef={menuRef}
            menuOpen={menuOpen}
            post={post}
            goTab={goTab}
            onDecide={setDeciding}
            onToggleMenu={() => setMenuOpen(!menuOpen)}
            onChangeOwner={() => {
              setMenuOpen(false);
              setChangingOwner(true);
            }}
          />
        )}
      />

      {banner}

      <div className="sc-tabs" role="tablist" aria-label="System sections" ref={tabsRef}>
        <span className="ind" ref={indicatorRef} aria-hidden="true" />
        {tabKeys.map((key) => {
          const count = tabCount[key];
          return (
            <button
              key={key}
              id={`sc-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={tab === key}
              aria-controls={`sc-panel-${key}`}
              tabIndex={tab === key ? 0 : -1}
              onClick={() => goTab(key)}
              onKeyDown={onTabKeyDown}
            >
              {TAB_LABEL[key]}
              {count && <span className={`n${count.hot ? " hot" : ""}`}>{count.n}</span>}
            </button>
          );
        })}
      </div>

      <CockpitOverview
        view={view}
        tab={tab}
        frameworkId={frameworkId}
        showAllAttention={showAllAttention}
        goHash={goHash}
        goTab={goTab}
        onSelectFramework={setFrameworkId}
        onToggleAttention={() => setShowAllAttention(!showAllAttention)}
      />

      {(Object.keys(panels) as Exclude<TabKey, "overview">[]).filter((key) => tabKeys.includes(key)).map((key) => (
        <section key={key} id={`sc-panel-${key}`} role="tabpanel" aria-labelledby={`sc-tab-${key}`} hidden={tab !== key} className="sc-panel">
          <div className="sc-section">
            {key === "activity" ? (
              <Fragment key={approvalVersion}>{panels[key]}</Fragment>
            ) : key === "evaluation" ? (
              // Mounted afresh each time the tab is opened, so it reads the System again: the BSO, the classification, Assessments and Risk Analyses are edited on other tabs.
              <Fragment key={tab === "evaluation" ? "open" : "closed"}>{panels[key]}</Fragment>
            ) : (
              panels[key]
            )}
          </div>
        </section>
      ))}

      {deciding && next.kind === "decide" && (
        <DecisionDialog
          systemId={system.id}
          systemName={system.name}
          decision={deciding}
          steps={next.steps}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null);
            setApprovalVersion((version) => version + 1);
            router.refresh();
          }}
        />
      )}

      {reopening && (
        <ReopenNotSelectedDialog
          systemId={system.id}
          systemName={system.name}
          onClose={() => setReopening(false)}
          onDone={() => {
            setReopening(false);
            router.refresh();
          }}
        />
      )}

      {changingBso && (
        <ChangeBusinessSystemOwnerDialog
          system={{
            id: system.id,
            name: system.name,
            ownerId: system.ownerId,
            businessSystemOwnerId: system.businessSystemOwnerId,
            businessSystemOwnerName: system.businessSystemOwnerName,
          }}
          onClose={() => setChangingBso(false)}
          onDone={() => {
            setChangingBso(false);
            setApprovalVersion((version) => version + 1);
            router.refresh();
          }}
        />
      )}

      {changingOwner && (
        <ChangeOwnerDialog
          actor={{ id: view.userId, role: view.role }}
          systems={[{ id: system.id, name: system.name, ownerId: system.ownerId, ownerName: system.ownerName, canChange: view.canChangeOwner }]}
          onClose={() => setChangingOwner(false)}
          onDone={(_result, handedAway) => {
            setChangingOwner(false);
            // A non-Admin who gave the System away may no longer see it: its page would read "not found".
            if (handedAway) router.push("/systems");
            else router.refresh();
          }}
        />
      )}

    </div>
  );
}

function CockpitHeader({
  view,
  error,
  actions,
  onChangeBso,
  onReviewSuggestions,
  onReopen,
}: {
  view: SystemPageView;
  error: string | null;
  actions: ReactNode;
  onChangeBso: () => void;
  onReviewSuggestions: () => void;
  onReopen: () => void;
}) {
  const { system, headline } = view;
  const mine = system.ownerId === view.userId;
  const requirementsMet = compliancePercentage({ MET: headline.met, applicable: headline.applicable });
  // A staged System (#328) shows its evaluation stages here instead of the classic lifecycle; the Risk Analysis is a step of the Evaluation tab only.
  const stages = system.evaluation
    ? evaluationSteps({ stage: system.evaluation.stage, track: system.evaluation.track, riskAnalysisCompleted: false })
        .filter((step) => step.kind !== "ra")
        .map((step) => ({ key: step.key, label: step.label, state: step.state === "done" ? ("past" as const) : step.state, tone: undefined }))
    : lifecycleStages(system.status);

  return (
    <section className="hc-hero sc-hero" aria-labelledby="sc-title">
      <div className="sc-head">
        <span className="sc-mark" aria-hidden="true">
          {initialsOf(system.name).toUpperCase()}
        </span>
        <div className="sc-who">
          <div className="sc-titlerow">
            <h1 id="sc-title">{system.name}</h1>
            <SensitivityChip level={system.sensitivityLevel} label={system.sensitivityLabel ?? undefined} size="lg" />
          </div>
          <div className="sc-meta">
            <StatusChip tone={onboardingStatusTone(system.status)}>{STATUS_LABEL[system.status]}</StatusChip>
            {system.isProvider && <StatusChip tone="accent">Provider</StatusChip>}
            <span className={`owner${mine ? " me" : ""}`}>
              <span className="av" aria-hidden="true">
                {initialsOf(system.ownerName)}
              </span>
              Owned by {system.ownerName}
              {mine && <span className="muted"> (you)</span>}
            </span>
            <span className="bso" data-testid="business-system-owner">
              Business System Owner{" "}
              {system.businessSystemOwnerName ? (
                <b>
                  {system.businessSystemOwnerName}
                  {system.businessSystemOwnerId === view.userId && <span className="muted"> (you)</span>}
                </b>
              ) : (
                <span className="muted">Not set</span>
              )}
              {view.canChangeBusinessSystemOwner && (
                <>
                  {" "}
                  <button type="button" className="sc-link" aria-label="Change Business System Owner" onClick={onChangeBso}>
                    Change
                  </button>
                </>
              )}
            </span>
            {system.facets.length > 0 && (
              <span className="facets" aria-label="Deployment Facets">
                {system.facets.map((facet) => (
                  <span key={facet.id} className="facet">
                    {facet.name}
                  </span>
                ))}
              </span>
            )}
            <CiaBars integrity={system.integrity} availability={system.availability} />
            {system.vendor && <span>Vendor {system.vendor}</span>}
            {view.comparisons.map((comparison) => (
              <span key={comparison.id} className="comparison-candidate" data-testid="candidate-in-comparison">
                Candidate in Comparison <Link href={`/comparisons/${comparison.id}`}>{comparison.name}</Link>
              </span>
            ))}
          </div>
          {system.description && <p className="sc-desc">{system.description}</p>}
        </div>
        {actions}
      </div>
      {error && (
        <p role="alert" className="sc-error">
          {error}
        </p>
      )}
      {system.hasSuggestedFrameworksToReview && (
        <p className="sc-callout warn" role="note" data-testid="suggested-frameworks-notice">
          <span>
            <b>Suggested Frameworks to review.</b> Its Information Types suggest{" "}
            {joinNames(system.suggestedFrameworks.filter((suggestion) => suggestion.state === "open").map((suggestion) => suggestion.name))} for its Framework Scope.
            Nothing is added until its owner decides.{" "}
            <button type="button" className="sc-link" onClick={onReviewSuggestions}>
              Review on the Profile tab
            </button>
          </span>
        </p>
      )}

      <div className="sc-foot">
        <div>
          <ol className="sc-stepper" aria-label="Lifecycle">
            {stages.map((stage) => (
              <li key={stage.key} className={`step ${stage.state}${stage.tone ? ` ${stage.tone}` : ""}`} aria-current={stage.state === "now" || (system.status === "ONBOARDED" && stage.key === "ONBOARDED") ? "step" : undefined}>
                {stage.label}
              </li>
            ))}
          </ol>
          <p className="sc-note">{view.note}</p>
          {system.status === "NOT_SELECTED" && (
            <p role="status" className="sc-callout warn" data-testid="not-selected-notice">
              <span>
                <b>Not selected.</b> This System lost a Comparison and is closed. Nothing on it can be changed, by anyone, until an Admin reopens it.
                {view.canReopenNotSelected && (
                  <>
                    {" "}
                    <button type="button" className="sc-link" onClick={onReopen}>
                      Reopen…
                    </button>
                  </>
                )}
              </span>
            </p>
          )}
          {system.evaluation?.closed && (
            <p role="status" className="sc-callout warn">
              <b>Closed.</b> This System was rejected. Nothing on it can be changed, by anyone.
            </p>
          )}
        </div>
        <dl className="sc-kpis" aria-label="Headline figures">
          <div className="sc-kpi">
            <dt>{headline.baseFramework ? `${headline.baseFramework} met` : "Requirements met"}</dt>
            <dd>
              <b>{formatCompliancePercentage(requirementsMet)}</b>
              {headline.applicable > 0 && (
                <small>
                  {headline.met}/{headline.applicable}
                </small>
              )}
            </dd>
          </div>
          <div className="sc-kpi">
            <dt>Controls done</dt>
            <dd>
              <b>
                {headline.controlsDone}/{headline.controlsTotal}
              </b>
            </dd>
          </div>
          <div className="sc-kpi">
            <dt>Open Risks</dt>
            <dd>
              <b>{headline.openRisks}</b>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

function CockpitHeaderActions({
  system,
  next,
  canChangeOwner,
  busy,
  menuRef,
  menuOpen,
  post,
  goTab,
  onDecide,
  onToggleMenu,
  onChangeOwner,
}: {
  system: SystemPageView["system"];
  next: SystemPageView["nextStep"];
  canChangeOwner: boolean;
  busy: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  menuOpen: boolean;
  post: (path: "submit" | "onboard", failure: string) => Promise<void>;
  goTab: (key: TabKey, options?: NavigationOptions) => void;
  onDecide: (decision: "APPROVED" | "REJECTED") => void;
  onToggleMenu: () => void;
  onChangeOwner: () => void;
}) {
  return (
    <div className="sc-actions">
      {/* The OSCAL Package (#442): anyone who sees the System may download it, except for a Rejected or Not selected one (the route refuses those with 409). */}
      {system.status !== "REJECTED" && system.status !== "NOT_SELECTED" && !system.evaluation?.closed && (
        <a className="hc-btn" href={`/api/systems/${system.id}/oscal-package`} download>
          Download OSCAL Package
        </a>
      )}
      {system.status !== "REJECTED" && system.status !== "NOT_SELECTED" && !system.evaluation?.closed && (
        <a className="hc-btn ghost" href={`/systems/${system.id}/oscal-package`}>
          Review OSCAL Package
        </a>
      )}
      {next.kind === "submit" && (
        <>
          <button
            type="button"
            className="hc-btn primary"
            disabled={busy || next.blockedBy > 0 || next.needsSensitivityLevel === true || next.belowInformationTypes === true}
            aria-describedby={next.blockedBy > 0 ? "sc-submit-hint" : next.needsSensitivityLevel ? "sc-submit-level-hint" : next.belowInformationTypes ? "sc-submit-below-hint" : undefined}
            onClick={() => post("submit", "Failed to submit for review")}
          >
            Submit for review
          </button>
          {next.blockedBy > 0 && (
            <button type="button" id="sc-submit-hint" className="sc-link sc-hint-link" onClick={() => goTab("controls", { scroll: true })}>
              {next.blockedBy} mandatory {next.blockedBy === 1 ? "Control" : "Controls"} not addressed
            </button>
          )}
          {next.needsSensitivityLevel && (
            <button type="button" id="sc-submit-level-hint" className="sc-link sc-hint-link" onClick={() => goTab("profile", { scroll: true })}>
              Set the Sensitivity Level first
            </button>
          )}
          {next.belowInformationTypes && (
            <button type="button" id="sc-submit-below-hint" className="sc-link sc-hint-link" onClick={() => goTab("profile", { scroll: true })}>
              Level is below its Information Types
            </button>
          )}
        </>
      )}
      {next.kind === "decide" && (
        <>
          <button type="button" className="hc-btn reject" disabled={busy} onClick={() => onDecide("REJECTED")}>
            Reject
          </button>
          <button type="button" className="hc-btn primary" disabled={busy} onClick={() => onDecide("APPROVED")}>
            Approve…
          </button>
        </>
      )}
      {next.kind === "onboard" && (
        <button type="button" className="hc-btn primary" disabled={busy} onClick={() => post("onboard", "Failed to mark Onboarded")}>
          Mark Onboarded
        </button>
      )}
      {canChangeOwner && (
        <div className="sc-menu" ref={menuRef}>
          <button type="button" className="hc-btn ghost" aria-label="More actions" aria-haspopup="menu" aria-expanded={menuOpen} onClick={onToggleMenu}>
            ⋯
          </button>
          {menuOpen && (
            <div className="menu" role="menu" aria-label="More actions">
              <button
                type="button"
                role="menuitem"
                onClick={onChangeOwner}
              >
                Change owner
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CockpitOverview({
  view,
  tab,
  frameworkId,
  showAllAttention,
  goHash,
  goTab,
  onSelectFramework,
  onToggleAttention,
}: {
  view: SystemPageView;
  tab: TabKey;
  frameworkId: string | null;
  showAllAttention: boolean;
  goHash: (hash: string, options?: NavigationOptions) => void;
  goTab: (key: TabKey, options?: NavigationOptions) => void;
  onSelectFramework: (id: string) => void;
  onToggleAttention: () => void;
}) {
  const { system, controls, risks, classification } = view;
  const now = Date.parse(view.now);
  const framework = view.frameworks.find((candidate) => candidate.id === frameworkId) ?? view.frameworks[0] ?? null;
  const attention = showAllAttention ? view.attention : view.attention.slice(0, ATTENTION_SHOWN);
  const hiddenAttention = view.attention.length - ATTENTION_SHOWN;

  return (
    <section id="sc-panel-overview" role="tabpanel" aria-labelledby="sc-tab-overview" hidden={tab !== "overview"} className="sc-panel">
      <div className="sc-bento">
        <section className="hc-card t-comp" aria-labelledby="sc-comp-h">
          <div className="hc-card-h">
            <h2 id="sc-comp-h">Compliance</h2>
            <button type="button" className="sc-link" onClick={() => goTab("requirements", { scroll: true })}>
              All Requirements →
            </button>
          </div>
          <div className="hc-card-b">
            {framework ? (
              <div className="sc-comp">
                <Ring
                  segments={[
                    [framework.applicable === 0 ? 0 : framework.met / framework.applicable, "var(--rg-success)"],
                    [framework.applicable === 0 ? 0 : framework.partial / framework.applicable, "var(--rg-gold)"],
                  ]}
                  size={132}
                  stroke={13}
                  center={formatCompliancePercentage(compliancePercentage({ MET: framework.met, applicable: framework.applicable }))}
                  sub={framework.applicable === 0 ? "nothing to measure" : `${framework.met} of ${framework.applicable} met`}
                  label={`${framework.label}: ${framework.met} of ${framework.applicable} Requirements met`}
                />
                <ul className="sc-fwlist" aria-label="Frameworks in scope">
                  {view.frameworks.map((candidate) => (
                    <li key={candidate.id}>
                      <button type="button" aria-pressed={candidate.id === framework.id} onClick={() => onSelectFramework(candidate.id)}>
                        <span className="row">
                          <span>{candidate.label}</span>
                          <b>{formatCompliancePercentage(compliancePercentage({ MET: candidate.met, applicable: candidate.applicable }))}</b>
                        </span>
                        <Stack
                          parts={frameworkParts(candidate)}
                          height={6}
                          label={`${candidate.label}: ${candidate.met} met, ${candidate.partial} partially met, ${candidate.notMet} not met`}
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="hc-empty">No Framework is in scope for this System yet.</p>
            )}
          </div>
        </section>

        <section className="hc-card t-ctrl" aria-labelledby="sc-ctrl-h">
          <div className="hc-card-h">
            <h2 id="sc-ctrl-h">Controls</h2>
            <button type="button" className="sc-link" onClick={() => goTab("controls", { scroll: true })}>
              Open Controls →
            </button>
          </div>
          <div className="hc-card-b">
            <div className="sc-big">
              <b>{controls.done}</b>
              <span> / {controls.total}</span>
            </div>
            <p className="sc-mini">done: Fulfilled, Waived or Not applicable, own or inherited</p>
            <Stack
              height={12}
              parts={CONTROL_STATUS_ORDER.map((status) => ({ value: controls.byStatus[status], color: STATUS_COLOR[status], label: STATUS_TEXT[status] }))}
              label={`Controls by status: ${CONTROL_STATUS_ORDER.map((status) => `${controls.byStatus[status]} ${STATUS_TEXT[status]}`).join(", ")}`}
            />
            <div className="hc-legend">
              {CONTROL_STATUS_ORDER.map((status) => (
                <span key={status}>
                  <i style={{ background: STATUS_COLOR[status] }} aria-hidden="true" />
                  {STATUS_TEXT[status]} <b>{controls.byStatus[status]}</b>
                </span>
              ))}
            </div>
            <h3 className="sc-sub">Where the status comes from</h3>
            <ul className="hc-bars" aria-label="Where the status comes from">
              {SOURCE_KEYS.map((key) => (
                <li key={key} className="hc-pb-row">
                  <span className="hc-pb-n">{SOURCE_LABEL[key]}</span>
                  <span className="hc-pb-track">
                    <span className="hc-pb-fill" style={{ "--w": `${controls.total === 0 ? 0 : (controls.bySource[key] / controls.total) * 100}%`, background: SOURCE_COLOR[key] } as CSSProperties} />
                  </span>
                  <b>{controls.bySource[key]}</b>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="hc-card t-attn" aria-labelledby="sc-attn-h">
          <div className="hc-card-h">
            <h2 id="sc-attn-h">
              Needs attention{" "}
              <StatusChip tone={view.attention.length > 0 ? "danger" : "success"}>{view.attention.length}</StatusChip>
            </h2>
          </div>
          <div className="hc-card-b">
            {view.attention.length === 0 ? (
              <p className="hc-empty">Nothing needs attention on this System.</p>
            ) : (
              <ul className="sc-attn">
                {attention.map((item) => (
                  <li key={item.id}>
                    <span className={`dot ${item.tone}`} aria-hidden="true" />
                    <div>
                      <b>{item.title}</b>
                      <small>{item.note}</small>
                    </div>
                    <button type="button" className="hc-btn" aria-label={`Open: ${item.title}`} onClick={() => (item.controlCode ? goHash(controlHash(item.controlCode), { scroll: true }) : goTab(item.tab, { scroll: true }))}>
                      Open
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {hiddenAttention > 0 && (
              <button type="button" className="sc-link sc-more" aria-expanded={showAllAttention} onClick={onToggleAttention}>
                {showAllAttention ? "Show fewer" : `${hiddenAttention} more →`}
              </button>
            )}
          </div>
        </section>

        <section className="hc-card t-risk" aria-labelledby="sc-risk-h">
          <div className="hc-card-h">
            <h2 id="sc-risk-h">Risks</h2>
            <button type="button" className="sc-link" onClick={() => goTab("risks", { scroll: true })}>
              Risk register →
            </button>
          </div>
          <div className="hc-card-b sc-riskwrap">
            <RiskGrid grid={risks.grid} open={risks.open} />
            <div className="sc-tally">
              <div>
                <b className="num">{risks.open}</b> <span className="muted">Open</span>
              </div>
              <div>
                <b className="num">{risks.mitigated}</b> <span className="muted">Mitigated</span>
              </div>
              <div>
                <b className="num">{risks.accepted}</b> <span className="muted">Accepted</span>
              </div>
              <small className="muted">Open Risks by severity (rows) and likelihood (columns)</small>
            </div>
          </div>
        </section>

        <section className="hc-card t-prof" aria-labelledby="sc-prof-h">
          <div className="hc-card-h">
            <h2 id="sc-prof-h">Classification</h2>
            <button type="button" className="sc-link" onClick={() => goTab("profile", { scroll: true })}>
              Change →
            </button>
          </div>
          <div className="hc-card-b sc-prof">
            <div>
              <h3 className="sc-sub">Sensitivity Level</h3>
              <SensitivityChip level={system.sensitivityLevel} label={system.sensitivityLabel ?? undefined} />
            </div>
            <div className="sc-ciabars">
              <h3 className="sc-sub">Impact Level</h3>
              {(
                [
                  ["I", "Integrity", system.integrity],
                  ["A", "Availability", system.availability],
                ] as const
              ).map(([letter, name, level]) => {
                const rank = level ? IMPACT_RANK[level] : 0;
                return (
                  <div key={letter} className="sc-ciabar" role="img" aria-label={`${name}: ${level ? IMPACT_LABEL[level] : "Not classified"}`}>
                    <b>{letter}</b>
                    <span className="lv">
                      {[1, 2, 3, 4].map((i) => (
                        <i key={i} className={i <= rank ? `on${rank >= 4 ? " cr" : rank >= 3 ? " hi" : ""}` : ""} />
                      ))}
                    </span>
                    <span className="muted">{level ? IMPACT_LABEL[level] : "Not classified"}</span>
                  </div>
                );
              })}
            </div>
            <div className="sc-tagcol">
              {(
                [
                  ["Deployment Facets", classification.facets],
                  ["Business Units", classification.businessUnits],
                  ["Framework Scope", classification.frameworkScope],
                ] as const
              ).map(([title, items]) => (
                <div key={title}>
                  <h3 className="sc-sub">{title}</h3>
                  {items.length === 0 ? (
                    <span className="muted">None</span>
                  ) : (
                    <ul className="sc-tags">
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="hc-card t-act" aria-labelledby="sc-act-h">
          <div className="hc-card-h">
            <h2 id="sc-act-h">Recent activity</h2>
            <button type="button" className="sc-link" onClick={() => goTab("activity", { scroll: true })}>
              All →
            </button>
          </div>
          {view.activity.length === 0 ? (
            <p className="hc-card-b hc-empty">Nothing has changed on this System yet.</p>
          ) : (
            <ul className="hc-feed">
              {view.activity.map((item) => (
                <li key={item.id} style={{ "--c": ACTIVITY_COLOR[item.tone] } as CSSProperties}>
                  <i aria-hidden="true" />
                  <span>
                    <b>{item.who}</b> {item.what}
                    <small className="sc-detail">{item.detail}</small>
                  </span>
                  <span title={formatDay(item.at)}>{ago(Math.max(0, Math.floor((now - Date.parse(item.at)) / DAY_MS)))}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}
