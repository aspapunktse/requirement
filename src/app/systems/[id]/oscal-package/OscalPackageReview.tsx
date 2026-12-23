import Link from "next/link";
import type { OscalPackage } from "@/lib/oscal/package-builder";
import { StatusChip } from "@/components/ui/StatusChip";
import { CHECK_UP_OUTCOME_LABEL } from "@/lib/check-up-evaluation-rules";
import { CONTROL_ASSESSMENT_STATUS_LABEL } from "@/lib/requirement-status-rules";
import { controlAssessmentStatusTone, type ChipTone } from "@/lib/status-tones";
import { PrintButton } from "./PrintButton";
import {
  buildReviewModel,
  type ReviewGroup,
  type ReviewModel,
  type ReviewNote,
  type ReviewObservation,
  type ReviewResult,
  type ReviewRow,
  type ReviewRowFinding,
} from "./review-model";
import "@/app/home/home.css";
import "./oscal-review.css";

const dash = "None";
const STATE_LABEL: Record<string, string> = { satisfied: "Satisfied", "not-satisfied": "Not satisfied" };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const statusLabel = (status: string) => CONTROL_ASSESSMENT_STATUS_LABEL[status as keyof typeof CONTROL_ASSESSMENT_STATUS_LABEL] ?? status;

/** The finding's word: the Check-up outcome when the package carries it, otherwise the OSCAL state. */
const findingLabel = (f: { state: string; outcome: string | null }) =>
  (f.outcome && CHECK_UP_OUTCOME_LABEL[f.outcome as keyof typeof CHECK_UP_OUTCOME_LABEL]) || (STATE_LABEL[f.state] ?? f.state);
const findingTone = (f: ReviewRowFinding): ChipTone => (f.state === "not-satisfied" ? "danger" : f.outcome === "OBSERVATION" ? "warn" : "success");

const NOTE: Record<ReviewNote["key"], { tone: ChipTone; text: (codes: string) => string }> = {
  unfulfilled: { tone: "warn", text: (codes) => `Not Started or In Progress: ${codes}` },
  "no-entry": { tone: "warn", text: (codes) => `No component entry, so nobody is named as doing the work: ${codes}` },
  nonconformity: { tone: "danger", text: (codes) => `Not satisfied in the Assessment Results: ${codes}` },
  override: { tone: "neutral", text: (codes) => `Own status overrides an inherited one: ${codes}` },
};

function Card({ id, title, aside, children }: { id: string; title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="hc-card" aria-labelledby={id}>
      <div className="hc-card-h">
        <h2 id={id}>{title}</h2>
        {aside && <p>{aside}</p>}
      </div>
      <div className="op-card-b">{children}</div>
    </section>
  );
}

function Checks({ model }: { model: ReviewModel }) {
  const results = model.assessment?.results?.results ?? [];
  const audits = results.filter((r) => r.kind !== "self-assessment").map((r) => r.title);
  const poam = model.poam?.items.length ?? 0;
  const checks = [
    { title: "System Security Plan", included: true, text: `Covers ${plural(model.rows.length, "Control")}, with the Catalog and Profile it uses` },
    {
      title: "Component Definitions",
      included: true,
      text: model.providerDefinitions > 0 ? `The Organization's and ${plural(model.providerDefinitions, "Provider's", "Providers'")}` : "The Organization's; none from a Provider",
    },
    {
      title: "Assessment Plan and Results",
      included: model.assessment !== null,
      text: model.assessment ? (audits.length > 0 ? `From ${audits.join(", ")}` : "Assessment Plan and Assessment Results included") : "No closed Internal Audit: no Assessment Plan or Assessment Results",
    },
    {
      title: "Plan of Action and Milestones",
      included: model.poam !== null,
      text: model.poam ? `${plural(poam, "item")} (open and accepted Risks)` : "No open or accepted Risk: no Plan of Action and Milestones",
    },
  ];
  return (
    <ul className="op-checks">
      {checks.map((c) => (
        <li key={c.title}>
          <StatusChip tone={c.included ? "success" : "neutral"}>{c.included ? "Included" : "Not included"}</StatusChip>
          <b>{c.title}</b>
          <p>{c.text}</p>
        </li>
      ))}
    </ul>
  );
}

function Control({ row }: { row: ReviewRow }) {
  return (
    <article className="op-ctl" aria-label={row.code}>
      <div className="op-ctl-h">
        <h3>
          {row.code} {row.title}
        </h3>
        {row.findings.map((f) => (
          <StatusChip key={f.uuid} tone={findingTone(f)}>
            {findingLabel(f)}
          </StatusChip>
        ))}
        {row.status && <StatusChip tone={controlAssessmentStatusTone(row.status)}>{statusLabel(row.status)}</StatusChip>}
      </div>
      {row.overridesInherited && <p className="op-faint">The System&apos;s own status overrides an inherited one.</p>}
      {row.entries.length === 0 && <p className="op-faint">No component entry.</p>}
      {row.entries.map((entry) => (
        <div key={entry.componentUuid} className="op-entry">
          <p className="op-pre">{entry.description}</p>
          <p className="op-faint">
            {entry.componentTitle}
            {entry.appStatus && `: ${statusLabel(entry.appStatus)}`}
          </p>
          {entry.inherited > 0 && <p className="op-faint">Inherits what the Component Definition provides</p>}
          {entry.satisfied > 0 && <p className="op-faint">Satisfies the Provider&apos;s responsibility</p>}
          {entry.risk && <p className="op-faint">Waived against a Risk</p>}
          {entry.remarks && <p className="op-faint op-pre">{entry.remarks}</p>}
        </div>
      ))}
      {row.findings.map((f) => (
        <p key={f.uuid} className="op-auditor">
          <b>Auditor:</b> {f.description} <span className="op-faint">({f.audit})</span>
        </p>
      ))}
      <dl className="op-ids">
        <dt>Control id</dt>
        <dd>
          <code>{row.controlId}</code>
        </dd>
        <dt>Requirement UUID</dt>
        <dd>
          <code>{row.requirementUuid}</code>
        </dd>
        {(row.implementationStatus || row.appStatus) && (
          <>
            <dt>Control</dt>
            <dd>
              OSCAL status: {row.implementationStatus ?? dash}; app status: {row.appStatus ?? dash}
            </dd>
          </>
        )}
        {row.effectiveStatus && (
          <>
            <dt>Effective</dt>
            <dd>
              Effective status: {row.effectiveStatus}; source: {row.effectiveSource ?? dash}
              {row.overridesInherited && "; overrides an inherited status"}
            </dd>
          </>
        )}
        {row.entries.map((entry) => (
          <div key={entry.componentUuid} className="op-id-entry">
            <dt>{entry.componentTitle}</dt>
            <dd>
              OSCAL status: {entry.implementationStatus ?? dash}; app status: {entry.appStatus ?? dash}
              {entry.risk && (
                <>
                  <br />
                  Risk <code>{entry.risk}</code>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

const GROUP_TITLE: Record<ReviewGroup["kind"], string> = {
  SYSTEM: "Done by the System itself",
  ORGANIZATION: "Provided by the Organization",
  PROVIDER: "Provided by a Provider",
};

function Observation({ o }: { o: ReviewObservation }) {
  return (
    <div className="op-entry">
      <p>
        <b>{o.title}</b>{" "}
        <span className="op-faint">
          ({o.methods.join(", ")}; collected <time dateTime={o.collected}>{o.collected}</time>
          {o.origins.length > 0 && `; by ${o.origins.join(", ")}`})
        </span>
      </p>
      <p className="op-pre">{o.description}</p>
      {o.evidence.length > 0 && (
        <p className="op-faint">
          Evidence links:{" "}
          {o.evidence.map((href, i) => (
            <span key={href}>
              {i > 0 && ", "}
              <code>{href}</code>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function ResultSection({ r }: { r: ReviewResult }) {
  return (
    <div className="op-result">
      <h3>{r.title}</h3>
      <p className="op-faint">
        <time dateTime={r.start}>{r.start}</time>
        {r.end && (
          <>
            {" to "}
            <time dateTime={r.end}>{r.end}</time>
          </>
        )}
        ; {plural(r.controls.length, "Control")} reviewed.
      </p>
      <p className="op-pre">{r.description}</p>
      {r.findings.map((f) => (
        <div key={f.uuid} className="op-finding">
          <h4>
            {f.control?.code ?? f.statementId} {f.control?.title}
          </h4>
          <p>
            <b>{STATE_LABEL[f.state] ?? f.state}</b>
            {f.outcome && <> (Check-up outcome: {f.outcome})</>}
          </p>
          {f.origins.length > 0 && <p className="op-faint">Evaluated by {f.origins.join(", ")}</p>}
          <p className="op-pre">{f.description}</p>
          {f.observations.length === 0 && <p className="op-faint">No observation.</p>}
          {f.observations.map((o) => (
            <Observation key={o.uuid} o={o} />
          ))}
          <p className="op-ids">
            Statement <code>{f.statementId}</code>
            {f.risks.map((u) => (
              <span key={u}>
                <br />
                Related risk <code>{u}</code>
              </span>
            ))}
          </p>
        </div>
      ))}
      {r.otherObservations.length > 0 && (
        <>
          <h4>{r.findings.length > 0 ? "Other observations" : "Observations"}</h4>
          {r.otherObservations.map((o) => (
            <Observation key={o.uuid} o={o} />
          ))}
        </>
      )}
      {r.risks.length > 0 && (
        <>
          <h4>Risks</h4>
          <ul>
            {r.risks.map((k) => (
              <li key={k.uuid}>
                <b>{k.title}</b>: {k.state}
                {k.appStatus && ` (app status ${k.appStatus}${k.source ? `, source ${k.source}` : ""})`}. <code className="op-ids">{k.uuid}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/**
 * A System's OSCAL Package as a checklist to read and print (#445, PRD #440; design #506, proposal C): what the package holds, what is
 * worth a look before handing it over, then the Controls by who does the work, with the identifiers behind "Show identifiers" (a plain
 * checkbox that the stylesheet reads, so print follows it). Presentational: it renders the package object it is given, nothing else.
 */
export function OscalPackageReview({ pkg, systemId, appNs, auditor = false }: { pkg: OscalPackage; systemId: string; appNs: string; auditor?: boolean }) {
  const model = buildReviewModel(pkg, appNs);
  return (
    <main className="hc op">
      <header className="hc-hero op-hero">
        <div>
          <p className="hc-eyebrow">
            {model.systemName} · {model.state} · version {model.documentVersion}
          </p>
          <h1>OSCAL Package review</h1>
          <p className="hc-lede">
            {auditor
              ? "Read it the way you would test it: each Control, who claims to do the work, what was found, and what is still open."
              : "See what an auditor will receive: each Control, who does the work, and what is still open. Then download or print it."}
          </p>
          <div className="op-actions">
            <a className="hc-btn primary" href={`/api/systems/${systemId}/oscal-package`} download>
              Download this OSCAL Package
            </a>
            <PrintButton />
            <label className="op-toggle">
              <input type="checkbox" id="op-show-ids" /> Show identifiers
            </label>
          </div>
          <p className="op-faint op-meta">
            Generated <time dateTime={model.generatedAt}>{model.generatedAt}</time>
          </p>
          {model.documentId && (
            <p className="op-ids">
              Document id <code>{model.documentId}</code>
            </p>
          )}
        </div>
      </header>

      <Card id="op-in" title="What is in the package" aside="The same package as the download">
        <Checks model={model} />
        <p className="op-faint">
          Generated from live data. Framework Requirements that no Control covers are not in it: see the{" "}
          <Link className="op-link" href={`/systems/${systemId}#requirements`}>
            System&apos;s Requirements
          </Link>
          .
        </p>
      </Card>

      <Card id="op-notes" title="Worth a look before you hand it over" aside="Computed from the package, never stored">
        {model.notes.length === 0 ? (
          <p className="op-faint">There is nothing to flag.</p>
        ) : (
          <ul className="op-notes">
            {model.notes.map((n) => (
              <li key={n.key}>
                <StatusChip tone={NOTE[n.key].tone}>Note</StatusChip>
                <span>
                  {NOTE[n.key].text(n.codes.join(", "))}
                  {n.inPoam && ". Each has a Risk in the POA&M"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {model.groups.map((g) => (
        <Card
          key={g.kind}
          id={`op-${g.kind.toLowerCase()}`}
          title={g.providers.length > 0 ? `${GROUP_TITLE[g.kind]} (${g.providers.join(", ")})` : GROUP_TITLE[g.kind]}
          aside={plural(g.rows.length, "Control")}
        >
          {g.rows.map((row) => (
            <Control key={row.requirementUuid} row={row} />
          ))}
        </Card>
      ))}

      {model.assessment?.plan && (
        <Card id="oscal-plan-heading" title="Assessment Plan" aside={`version ${model.assessment.plan.version}`}>
          <p className="op-faint">{model.assessment.plan.title}. Imports the System Security Plan of this package.</p>
          <p className="op-ids">
            Imports <code>{model.assessment.plan.importSsp}</code>
          </p>
          {model.assessment.plan.tasks.map((t) => (
            <p key={t.title} className="op-pre">
              <b>{t.title}</b>
              {t.start && t.end && (
                <>
                  : <time dateTime={t.start}>{t.start}</time> to <time dateTime={t.end}>{t.end}</time>
                </>
              )}
              . {t.description}
            </p>
          ))}
          <p>
            Subjects: {model.assessment.plan.subjects.join(", ") || dash}. Controls reviewed: {model.assessment.plan.controls.map((c) => c.code).join(", ") || dash}.
          </p>
          {model.assessment.plan.activities.map((a) => (
            <div key={a.title} className="op-entry">
              <b>{a.title}</b>
              <ol>
                {a.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          ))}
        </Card>
      )}

      {model.assessment?.results && (
        <Card id="oscal-results-heading" title="Assessment Results" aside={`version ${model.assessment.results.version}`}>
          <p className="op-faint">{model.assessment.results.title}. Imports the Assessment Plan of this package.</p>
          <p className="op-ids">
            Imports <code>{model.assessment.results.importAp}</code>
          </p>
          {model.assessment.results.results.map((r) => (
            <ResultSection key={r.uuid} r={r} />
          ))}
        </Card>
      )}

      {model.poam && (
        <Card id="oscal-poam-heading" title="Plan of Action and Milestones" aside={`version ${model.poam.version}`}>
          <p className="op-faint">{model.poam.title}. Items are the System&apos;s open and accepted Risks.</p>
          <p className="op-ids">
            Imports <code>{model.poam.importSsp}</code>
          </p>
          {model.poam.items.map((item) => (
            <div key={item.uuid} className="op-finding">
              <h3>{item.title}</h3>
              <p className="op-faint">
                ({item.appStatus ?? item.state}; deadline {item.deadline ?? "not set"}
                {item.lifecycle ? `; remediation ${item.lifecycle}` : ""})
              </p>
              <p className="op-pre">{item.description}</p>
              {item.findings.length > 0 && <p className="op-faint">Check-up findings: {item.findings.join(", ")}</p>}
              {item.milestones.length > 0 && (
                <ul>
                  {item.milestones.map((m, i) => (
                    <li key={i}>
                      {m.title}: planned {m.planned}
                      {m.completed ? `, completed ${m.completed}` : ", not completed"}
                    </li>
                  ))}
                </ul>
              )}
              {item.log.length > 0 && (
                <ol aria-label={`Status history of ${item.title}`}>
                  {item.log.map((e, i) => (
                    <li key={i}>
                      <time dateTime={e.start}>{e.start}</time>: {e.title}
                      {e.by ? ` (by ${e.by})` : ""}
                    </li>
                  ))}
                </ol>
              )}
              {item.riskUuid && (
                <p className="op-ids">
                  Risk <code>{item.riskUuid}</code>
                </p>
              )}
            </div>
          ))}
        </Card>
      )}
    </main>
  );
}
