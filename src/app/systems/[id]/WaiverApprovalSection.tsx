"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import { MAX_WAIVER_REQUEST_DAYS, WAIVER_STATE_LABEL, WAIVER_STATE_TONE, type WaiverState } from "@/lib/waiver-approval-rules";

/**
 * The Waiver Approvals of one Control, in the Control drawer (#603, slice 1 of #550): a read-only list for anyone who can see the System
 * (each links to its record) and, for the System's current owner, a minimal request form. The full display beside the Assessment and
 * Requirement result follows the design proposal the product owner picked (#606). The server decides who may request and what a request
 * may link; this component only offers the form where the server returned request options.
 */

type Item = { id: string; state: WaiverState; requestedAt: string; requestedBy: { name: string }; requestedExpiry: string; expiresOn: string | null; endReason?: string | null };
type Options = { compensatingControls: { id: string; code: string; title: string }[]; risks: { id: string; title: string }[]; waivedAssessmentId: string | null; hasPending: boolean; currentApprovalId: string | null };
type Loaded = { items: Item[]; options: Options | null } | { error: string };


const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

async function errorOf(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body?.error === "string" ? body.error : fallback;
}

async function load(systemId: string, controlId: string): Promise<Loaded> {
  try {
    const response = await fetch(`/api/systems/${systemId}/waiver-approvals?controlId=${encodeURIComponent(controlId)}`);
    if (!response.ok) return { error: await errorOf(response, "Couldn't load the Waiver Approvals") };
    const body = await response.json().catch(() => null);
    if (!body || !Array.isArray(body.waiverApprovals)) return { error: "Couldn't load the Waiver Approvals" };
    return { items: body.waiverApprovals as Item[], options: (body.requestOptions as Options | null) ?? null };
  } catch {
    return { error: "Couldn't load the Waiver Approvals" };
  }
}

const inputClass = "w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm";

function RequestForm({ systemId, controlId, options, onDone }: { systemId: string; controlId: string; options: Options; onDone: () => void }) {
  // While an approval is current, the request is its renewal (#604): the earlier term stands until the renewal is approved.
  const renewsId = options.currentApprovalId;
  const [rationale, setRationale] = useState("");
  const [residualExposure, setResidualExposure] = useState("");
  const [requestedExpiry, setRequestedExpiry] = useState("");
  const [compensating, setCompensating] = useState<string[]>([]);
  const [explanation, setExplanation] = useState("");
  const [riskId, setRiskId] = useState("");
  const [linkAssessment, setLinkAssessment] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/systems/${systemId}/waiver-approvals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          controlId,
          rationale,
          residualExposure,
          requestedExpiry,
          compensatingControlIds: compensating,
          compensatingExplanation: explanation || null,
          riskId: riskId || null,
          controlAssessmentId: linkAssessment ? options.waivedAssessmentId : null,
          ...(renewsId && { renewsId }),
        }),
      });
      if (!response.ok) {
        setError(await errorOf(response, "Failed to send the request"));
        return;
      }
      onDone();
    } catch {
      setError("Failed to send the request: the request didn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      aria-label={renewsId ? "Request a renewal" : "Request a Waiver Approval"}
      className="sc-dform"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void submit();
      }}
    >
      {error && (
        <p role="alert" className="sc-err">
          {error}
        </p>
      )}
      <label className="sc-field">
        <span>Rationale</span>
        <textarea className={inputClass} rows={3} value={rationale} onChange={(event) => setRationale(event.target.value)} required />
      </label>
      <label className="sc-field">
        <span>Residual exposure</span>
        <textarea className={inputClass} rows={2} value={residualExposure} onChange={(event) => setResidualExposure(event.target.value)} required />
      </label>
      <label className="sc-field">
        <span>Requested expiry (UTC date, at most {MAX_WAIVER_REQUEST_DAYS} days ahead)</span>
        <input className={inputClass} type="date" value={requestedExpiry} onChange={(event) => setRequestedExpiry(event.target.value)} required />
      </label>
      <label className="sc-field">
        <span>Compensating Controls (optional when you explain below)</span>
        <select className={inputClass} multiple size={4} value={compensating} onChange={(event) => setCompensating([...event.target.selectedOptions].map((option) => option.value))}>
          {options.compensatingControls.map((control) => (
            <option key={control.id} value={control.id}>
              {control.code} {control.title}
            </option>
          ))}
        </select>
      </label>
      <label className="sc-field">
        <span>Explanation (required when no compensating Control applies)</span>
        <textarea className={inputClass} rows={2} value={explanation} onChange={(event) => setExplanation(event.target.value)} />
      </label>
      <label className="sc-field">
        <span>Related Risk (optional)</span>
        <select className={inputClass} value={riskId} onChange={(event) => setRiskId(event.target.value)}>
          <option value="">None</option>
          {options.risks.map((risk) => (
            <option key={risk.id} value={risk.id}>
              {risk.title}
            </option>
          ))}
        </select>
      </label>
      {options.waivedAssessmentId && (
        <label className="sc-field">
          <span>
            <input type="checkbox" checked={linkAssessment} onChange={(event) => setLinkAssessment(event.target.checked)} /> Link this Control&apos;s Waived Assessment
          </span>
        </label>
      )}
      <div className="sc-btnrow">
        <button type="submit" className="hc-btn primary" disabled={busy}>
          {renewsId ? "Send renewal request" : "Send request"}
        </button>
      </div>
    </form>
  );
}

export function WaiverApprovalSection({ systemId, controlId, canRequest }: { systemId: string; controlId: string; canRequest: boolean }) {
  const [result, setResult] = useState<Loaded | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void load(systemId, controlId).then((loaded) => {
      if (!cancelled) setResult(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [systemId, controlId]);

  const reload = useCallback(async () => {
    setOpen(false);
    setResult(await load(systemId, controlId));
  }, [systemId, controlId]);

  if (!result) return null;
  if ("error" in result) {
    // A quiet note, not an alert: this is a secondary section of the drawer, and a failed load shouldn't read as the drawer's own failure.
    return <p className="sc-faint">{result.error}</p>;
  }
  const options = canRequest ? result.options : null;
  if (result.items.length === 0 && !options) return null;

  return (
    <section aria-label="Waiver Approvals" className="sc-section">
      <h3>Waiver Approvals</h3>
      {result.items.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {result.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2">
              <StatusChip tone={WAIVER_STATE_TONE[item.state]}>{WAIVER_STATE_LABEL[item.state]}</StatusChip>
              <span>
                requested by {item.requestedBy.name}, {item.endReason ? "approved term" : "expiry"} {item.expiresOn ? day(item.expiresOn) : `asked for ${day(item.requestedExpiry)}`}
              </span>
              {item.endReason && <span className="sc-faint">ended: {item.endReason}</span>}
              <Link className="underline" href={`/waiver-approvals/${item.id}`}>
                Open
              </Link>
            </li>
          ))}
        </ul>
      )}
      {options && !options.hasPending && (open ? <RequestForm systemId={systemId} controlId={controlId} options={options} onDone={() => void reload()} /> : (
        <button type="button" className="hc-btn" onClick={() => setOpen(true)}>
          {options.currentApprovalId ? "Request a renewal" : "Request a waiver approval"}
        </button>
      ))}
      {options?.hasPending && <p className="sc-faint">A request is waiting for a decision.{options.currentApprovalId ? " The current approval stands until it is approved." : ""}</p>}
      <p className="sc-faint">A Waiver Approval is a separate, time-limited decision. It doesn&apos;t change this Control&apos;s status or any Framework scoring.</p>
    </section>
  );
}
