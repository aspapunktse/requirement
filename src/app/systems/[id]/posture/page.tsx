import Link from "next/link";
import { notFound } from "next/navigation";
import { getActingUser } from "@/lib/acting-user";
import { getVisibleSystem } from "@/lib/system-visibility";
import { loadPostureBrief, summarizePosture, type PostureControl, type PostureTrend } from "@/lib/posture-brief";
import { parsePeriod, defaultPeriod, UNKNOWN_STATUS } from "@/lib/posture-brief-rules";
import { humanize } from "@/lib/oscal/release-compare";
import { TRIGGER_LABEL } from "@/lib/oscal/release-labels";
import { formatDay } from "../system-page-logic";
import { PrintButton } from "./PrintButton";
import "@/app/home/home.css";
import "../system-cockpit.css";
import "./posture-brief.css";
import { accessState } from "@/components/access/access-state";

const OUTCOME_LABEL = { CONFORMING: "Conforming", OBSERVATION: "Observation", NONCONFORMITY: "Nonconformity" } as const;
const day = (date: Date) => formatDay(date.toISOString());
const first = (raw: string | string[] | undefined) => (Array.isArray(raw) ? raw[0] : raw);

function Sparkline({ trend }: { trend: PostureTrend }) {
  const values = trend.points.map((p) => p.percentage).filter((v): v is number => v !== null);
  if (values.length < 2) return null;
  const w = 120;
  const h = 28;
  const max = Math.max(...values, 1);
  const step = w / (values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * h).toFixed(1)}`).join(" ");
  return (
    <svg className="pb-spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Compliance Percentage trend for ${trend.label}`}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function StatusCell({ control }: { control: PostureControl }) {
  const t = control.timeline;
  const label = (status: string | null) => (status === null ? "not yet assessed" : status === UNKNOWN_STATUS ? "unknown (no Assessment on record)" : humanize(status));
  if (t.kind === "unknown") {
    return (
      <>
        <span className="pb-verdict">History not recorded</span>
        <p className="muted">No status history exists for this Control, so its status before today is not known. {control.currentStatus ? `It is ${humanize(control.currentStatus)} now.` : "It no longer applies to the System."}</p>
      </>
    );
  }
  return (
    <>
      {control.currentStatus === null && <p className="muted">No longer applies to the System: its Assessment was removed, and the history is kept.</p>}
      {t.gaps.length > 0 ? (
        <span className="pb-verdict">Status unknown for {t.unknownDays} days</span>
      ) : t.continuous ? (
        <span className="pb-verdict ok">Fulfilled throughout</span>
      ) : t.fulfilledDays === 0 && t.changes.length === 0 ? (
        <span className="pb-verdict bad">Not fulfilled ({t.startStatus ? humanize(t.startStatus) : "no Assessment"})</span>
      ) : (
        <span className="pb-verdict warn">Not continuously Fulfilled: {t.fulfilledDays} days</span>
      )}
      {t.changes.length === 0 && t.gaps.length === 0 ? (
        <p className="muted">
          {t.startStatus ? `${humanize(t.startStatus)} for the whole period.` : "No change recorded in the period."}
        </p>
      ) : (
        <ul className="pb-lines muted-lines">
          <li>Started the period as {label(t.startStatus)}.</li>
          {t.gaps.map((g, i) => (
            <li key={`gap-${i}`}>
              Status unknown from {day(g.from)} to {day(g.to)}: the Assessment was removed and not yet recreated, and removal is not recorded.
            </li>
          ))}
          {t.changes.map((c, i) => (
            <li key={i}>
              {c.from ? `${humanize(c.from)} → ${humanize(c.to)}` : `Created as ${humanize(c.to)}`}, {c.by ?? "by the system"}, {day(c.at)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function EvidenceCell({ control }: { control: PostureControl }) {
  const { coverage, items } = control.evidence;
  if (items.length === 0) return <span className="muted">No Evidence recorded</span>;
  return (
    <>
      {coverage.state === "full" ? (
        <span className="pb-verdict ok">Covered the whole period</span>
      ) : coverage.state === "partial" ? (
        <span className="pb-verdict warn">Stale or missing for {coverage.uncoveredDays} days</span>
      ) : (
        <span className="pb-verdict bad">Not covered in the period</span>
      )}
      <ul className="pb-lines muted-lines">
        {items.map((e) => (
          <li key={e.id}>
            {e.title}: collected {day(e.collectedAt)}, {e.expiresAt ? `expires ${day(e.expiresAt)}` : "does not expire"}
          </li>
        ))}
      </ul>
    </>
  );
}

function VerifiedCell({ control }: { control: PostureControl }) {
  return (
    <>
      {control.findings.length === 0 ? (
        <span className="muted">No Internal Audit finding in the period</span>
      ) : (
        <ul className="pb-lines">
          {control.findings.map((f, i) => (
            <li key={i}>
              <span className={`pb-verdict ${f.outcome === "CONFORMING" ? "ok" : f.outcome === "OBSERVATION" ? "warn" : "bad"}`}>{OUTCOME_LABEL[f.outcome]}</span> {f.auditTitle}, {f.evaluatedBy}, {day(f.evaluatedAt)}
            </li>
          ))}
        </ul>
      )}
      {control.selfAssessment && (
        <p className="muted">
          Self-assessment (not counted as verified): {humanize(control.selfAssessment.answer)}
          {control.selfAssessment.assessedAt ? `, last assessed ${day(control.selfAssessment.assessedAt)}` : ""}
        </p>
      )}
    </>
  );
}

/**
 * The posture brief of a System (#468), at `/systems/<id>/posture?from=YYYY-MM-DD&to=YYYY-MM-DD`: for the period, whether each
 * Control was Fulfilled and verified, its Evidence cover, Internal Audit findings, Risk changes, the Compliance Percentage trend per
 * Framework and the OSCAL Releases cut. Always computed from the records, never stored. Visible to everyone who can see the System
 * (an invisible or unknown System is a 404). An invalid period shows a message and the form, not a 404. Prints as a plain document.
 */
export default async function PostureBriefPage({ params, searchParams }: PageProps<"/systems/[id]/posture">) {
  const { id } = await params;
  const user = await getActingUser();
  if (!user) return accessState({ page: "system-posture", state: "no-user" });
  const system = await getVisibleSystem(user, id);
  if (!system) notFound();

  const query = await searchParams;
  const now = new Date();
  const parsed = parsePeriod(first(query.from), first(query.to), now);
  const period = parsed.ok ? parsed.period : defaultPeriod(now);
  const brief = parsed.ok ? await loadPostureBrief({ id, name: system.name }, period) : null;
  const summary = brief ? summarizePosture(brief.controls) : null;

  return (
    <div className="hc pb-doc">
      <p className="pb-screen-only">
        <Link className="sc-link" href={`/systems/${id}`}>
          ← {system.name}
        </Link>
      </p>
      <section className="hc-card" aria-labelledby="pb-h">
        <div className="hc-card-h">
          <h1 id="pb-h">
            Posture brief for {system.name}, {formatDay(period.start.toISOString())} to {formatDay(period.to + "T00:00:00.000Z")}
          </h1>
          {brief && <PrintButton />}
        </div>
        <div className="hc-card-b">
          <p className="muted">
            Was each Control Fulfilled, and verified, across the period, not just today. Computed from the records when you open it and not stored. The
            status shown is the Control Assessment&apos;s own status as it was set: a status a Control takes from the Organization or a Provider is not in
            the history. &quot;Verified&quot; means an Internal Audit finding in the period; the System Owner&apos;s self-assessment is shown apart and
            does not count.
          </p>
          <form className="pb-picker pb-screen-only" method="get">
            <label>
              From
              <input type="date" name="from" defaultValue={period.from} required />
            </label>
            <label>
              To
              <input type="date" name="to" defaultValue={period.to} required />
            </label>
            <button type="submit" className="hc-btn">
              Show brief
            </button>
          </form>
          {!parsed.ok && (
            <p role="alert" className="sc-err">
              {parsed.error}
            </p>
          )}
          {brief && brief.historyBeganAt === null && (
            <p role="status">This System has no status history at all, so the past status of every Control below is not known. Nothing is assumed.</p>
          )}
          {brief && brief.historyBeganAt && brief.historyBeganAt.getTime() > period.start.getTime() && (
            <p role="status">
              Status history for this System begins on {day(brief.historyBeganAt)}. A Control that did not change after that date shows no history, not
              an assumed status.
            </p>
          )}
        </div>
      </section>

      {brief && summary && (
        <>
          <section className="hc-stats" aria-label="Summary">
            <div className="hc-card hc-stat ok">
              <span className="k">Fulfilled throughout</span>
              <span className="v">{summary.continuous}</span>
            </div>
            <div className="hc-card hc-stat warn">
              <span className="k">Not continuously Fulfilled</span>
              <span className="v">{summary.changedOrNot}</span>
            </div>
            <div className="hc-card hc-stat">
              <span className="k">History not recorded</span>
              <span className="v">{summary.unknown}</span>
            </div>
            <div className="hc-card hc-stat ok">
              <span className="k">Verified by an Internal Audit finding</span>
              <span className="v">{summary.verified}</span>
            </div>
            <div className="hc-card hc-stat warn">
              <span className="k">Evidence stale for part of it</span>
              <span className="v">{summary.staleEvidence}</span>
            </div>
          </section>

          <section className="hc-card" aria-labelledby="pb-controls-h">
            <div className="hc-card-h">
              <h2 id="pb-controls-h">Controls</h2>
              <p>{summary.total} Controls of the System</p>
            </div>
            <div className="hc-card-b sc-tablewrap">
              {brief.controls.length === 0 ? (
                <p className="hc-empty">The System has no Controls.</p>
              ) : (
                <table className="sc-rt">
                  <thead>
                    <tr>
                      <th>Control</th>
                      <th>Status across the period</th>
                      <th>Evidence</th>
                      <th>Verified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brief.controls.map((c) => (
                      <tr key={c.controlId}>
                        <td>
                          <span className="pb-code">{c.code}</span> {c.title}
                        </td>
                        <td>
                          <StatusCell control={c} />
                        </td>
                        <td>
                          <EvidenceCell control={c} />
                        </td>
                        <td>
                          <VerifiedCell control={c} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section className="hc-card" aria-labelledby="pb-risks-h">
            <div className="hc-card-h">
              <h2 id="pb-risks-h">Risks</h2>
              <p>Opened in the period, and Risks whose status changed in it</p>
            </div>
            <div className="hc-card-b sc-tablewrap">
              {brief.risks.length === 0 ? (
                <p className="hc-empty">No Risk was opened or changed status in the period.</p>
              ) : (
                <table className="sc-rt">
                  <thead>
                    <tr>
                      <th>Risk</th>
                      <th>Opened</th>
                      <th>Status changes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brief.risks.map((r) => (
                      <tr key={r.riskId}>
                        <td>{r.title}</td>
                        <td>{r.openedAt ? day(r.openedAt) : <span className="muted">Before the period</span>}</td>
                        <td>
                          {r.changes.length === 0 ? (
                            <span className="muted">None recorded</span>
                          ) : (
                            <ul className="pb-lines muted-lines">
                              {r.changes.map((c, i) => (
                                <li key={i}>
                                  {c.from ? humanize(c.from) : "Created"} → {humanize(c.to)}, {c.by ?? "by the system"}, {day(c.at)}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section className="hc-card" aria-labelledby="pb-trend-h">
            <div className="hc-card-h">
              <h2 id="pb-trend-h">Compliance Percentage</h2>
              <p>From the daily snapshots in the period</p>
            </div>
            <div className="hc-card-b sc-tablewrap">
              {brief.trends.length === 0 ? (
                <p className="hc-empty">No compliance snapshot was recorded for this System in the period.</p>
              ) : (
                <table className="sc-rt">
                  <thead>
                    <tr>
                      <th>Framework</th>
                      <th>First day</th>
                      <th>Last day</th>
                      <th>Trend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brief.trends.map((t) => {
                      const a = t.points[0];
                      const b = t.points[t.points.length - 1];
                      const pct = (v: number | null) => (v === null ? "n/a" : `${v}%`);
                      return (
                        <tr key={t.frameworkId}>
                          <td>{t.label}</td>
                          <td>
                            {pct(a.percentage)} ({formatDay(a.day + "T00:00:00.000Z")})
                          </td>
                          <td>
                            {pct(b.percentage)} ({formatDay(b.day + "T00:00:00.000Z")})
                          </td>
                          <td>
                            <Sparkline trend={t} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section className="hc-card" aria-labelledby="pb-releases-h">
            <div className="hc-card-h">
              <h2 id="pb-releases-h">OSCAL Releases</h2>
              <p>Cut in the period</p>
            </div>
            <div className="hc-card-b">
              {brief.releases.length === 0 ? (
                <p className="hc-empty">No release was made in the period.</p>
              ) : (
                <ul className="pb-lines">
                  {brief.releases.map((r) => (
                    <li key={r.number}>
                      <Link className="sc-link" href={`/systems/${id}/oscal-releases/${r.number}`}>
                        Release {r.number}
                      </Link>
                      , {day(r.createdAt)}, {TRIGGER_LABEL[r.trigger as keyof typeof TRIGGER_LABEL] ?? r.trigger}
                      {r.auditTitle ? ` (${r.auditTitle})` : ""}
                      {r.number > 1 && (
                        <>
                          {" "}
                          <Link className="sc-link pb-screen-only" href={`/systems/${id}/oscal-releases/${r.number}/changes`}>
                            What changed
                          </Link>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
