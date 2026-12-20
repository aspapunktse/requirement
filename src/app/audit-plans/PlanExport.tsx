"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PlanDetail } from "@/lib/audit-plan-rules";
import { formatDay } from "@/lib/format";
import { PACK_PURPOSES, type AuditPack, type PackLogRow } from "@/lib/audit-pack-rules";
import type { WorkpaperView } from "@/lib/workpaper-rules";
import { ErrorLine } from "./plan-actions";
import { PrintAuditPack } from "./PrintAuditPack";

type Role = "INTERNAL_AUDITOR" | "ADMIN";

/** The export tab (#640): choose the signed-off Workpapers, build the pack, print it as a PDF. Only Internal Auditors can; the server refuses everyone else. */
export function PlanExport({ plan, role, workpapers, packLog, organizationName }: { plan: PlanDetail; role: Role; workpapers: WorkpaperView[]; packLog: PackLogRow[]; organizationName: string | null }) {
  const router = useRouter();
  const auditor = role === "INTERNAL_AUDITOR";
  const approved = plan.status === "APPROVED";
  const byAudit = new Map(plan.entries.filter((entry) => entry.internalAudit).map((entry) => [entry.internalAudit!.id, entry]));
  const mine = workpapers.filter((workpaper) => byAudit.has(workpaper.internalAuditId));
  const signed = mine.filter((workpaper) => workpaper.status === "SIGNED_OFF");
  const notYet = mine.length - signed.length;
  const [chosen, setChosen] = useState<string[]>(() => signed.map((workpaper) => workpaper.id));
  const [recipient, setRecipient] = useState("");
  const [purpose, setPurpose] = useState<string>(PACK_PURPOSES[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pack, setPack] = useState<AuditPack | null>(null);
  const refs = signed.filter((workpaper) => chosen.includes(workpaper.id)).reduce((n, workpaper) => n + workpaper.evidenceReferences.length, 0);

  async function build() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/audit-plans/${plan.id}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workpaperIds: chosen, recipient, purpose }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) setError(json.error ?? "Could not build the pack");
      else {
        setPack(json.pack as AuditPack);
        router.refresh();
      }
    } catch {
      setError("Could not build the pack");
    } finally {
      setBusy(false);
    }
  }

  const items: [boolean, string, string][] = [
    [approved, `The approved Audit Plan ${plan.year}`, approved ? "ranks, scores, overrides with reasons" : "not until an Admin approves"],
    [chosen.length > 0, "Signed-off Workpapers", `${chosen.length} selected`],
    [refs > 0, "Their evidence references", `${refs} ${refs === 1 ? "link" : "links"}, no files`],
    [false, "Workpapers not signed off yet", `${notYet} stay out of the pack`],
    [false, "Anything private to others", "drafts, notes, Check-up responses, other plans"],
  ];

  return (
    <div className="ap-pane">
      <section className="hc-card ap-np" style={{ maxWidth: 820 }} aria-labelledby="ap-ex-h">
        <div className="hc-card-h">
          <h2 id="ap-ex-h">Pack for an external auditor</h2>
          <p>Audit Plan {plan.year}</p>
        </div>
        <div className="hc-card-b ap-stack" style={{ gap: 12 }}>
          <div className="ap-note">No guest workspace: an external auditor never signs in. You choose what leaves, and each pack is logged.</div>
          <div className="ap-pack">
            {items.map(([yes, label, note]) => (
              <div key={label} className={yes ? "" : "no"}>
                <span aria-hidden>{yes ? "✓" : "–"}</span>
                <span>{label}</span>
                <span className="ap-muted">{note}</span>
              </div>
            ))}
          </div>
          {!auditor ? (
            <div className="ap-note">Only an Internal Auditor exports a pack. External auditors get the PDF, not a login to the workspace.</div>
          ) : (
            <form
              className="ap-fm"
              onSubmit={(event) => {
                event.preventDefault();
                void build();
              }}
            >
              <div>
                <b style={{ fontSize: "0.84rem" }}>Signed-off Workpapers to include</b>
                {signed.length === 0 ? (
                  <p className="ap-muted">No Workpaper of this plan&apos;s audits is signed off yet. The pack can still hold the plan alone.</p>
                ) : (
                  <ul className="ap-pick">
                    {signed.map((workpaper) => (
                      <li key={workpaper.id}>
                        <label>
                          <input type="checkbox" checked={chosen.includes(workpaper.id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, workpaper.id] : chosen.filter((id) => id !== workpaper.id))} />
                          {byAudit.get(workpaper.internalAuditId)?.name ?? workpaper.auditTitle}
                          <small>{workpaper.evidenceReferences.length} references</small>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="two">
                <label>
                  For
                  <input type="text" placeholder="External auditor, organisation" value={recipient} onChange={(event) => setRecipient(event.target.value)} />
                </label>
                <label>
                  Purpose
                  <select value={purpose} onChange={(event) => setPurpose(event.target.value)}>
                    {PACK_PURPOSES.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="actions">
                <button type="submit" className="hc-btn primary" disabled={!approved || busy}>
                  {busy ? "Building the pack…" : "Build the pack"}
                </button>
                <ErrorLine error={error} />
              </div>
            </form>
          )}
          <div>
            <h4 style={{ margin: "0 0 6px", fontSize: "0.84rem" }}>Packs exported for {plan.year}</h4>
            {packLog.length === 0 ? (
              <p className="ap-muted" style={{ margin: 0 }}>
                None yet.
              </p>
            ) : (
              <ul className="ap-refs">
                {packLog.map((row) => (
                  <li key={row.id}>
                    <span>{row.detail}</span>
                    <small>{formatDay(row.at)}</small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
      {pack && (
        <section style={{ marginTop: 16 }} aria-label="The pack">
          <div className="ap-row ap-np" style={{ marginBottom: 10 }}>
            <button type="button" className="hc-btn primary" onClick={() => window.print()}>
              Print / Save as PDF
            </button>
            <span className="ap-muted">Choose &ldquo;Save as PDF&rdquo; as the destination. Headers and footers and page numbers are best in Chrome or Edge.</span>
          </div>
          <PrintAuditPack pack={pack} organizationName={organizationName} />
        </section>
      )}
    </div>
  );
}
