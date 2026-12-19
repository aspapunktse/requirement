"use client";

import { useState } from "react";
import "@/app/systems/systems.css";
import { MAX_WAIVER_REQUEST_DAYS } from "@/lib/waiver-approval-rules";

/**
 * The owner's request form for a Waiver Approval (#603), shared by the Control drawer and the Waiver Approval queue (#606). The server
 * decides who may request and what a request may link; the form is offered only where the server returned request options. While an
 * approval is current the request is its renewal (#604): the earlier term stands until the renewal is approved.
 */

export type WaiverRequestOptions = {
  compensatingControls: { id: string; code: string; title: string }[];
  risks: { id: string; title: string }[];
  waivedAssessmentId: string | null;
  hasPending: boolean;
  currentApprovalId: string | null;
};

export async function errorOf(response: Response, fallback: string): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body?.error === "string" ? body.error : fallback;
}

/** The System's Waiver Approvals for one Control, with the owner's request options (null for anyone else). */
export async function loadWaiverControlRecords<T>(systemId: string, controlId: string): Promise<{ items: T[]; options: WaiverRequestOptions | null } | { error: string }> {
  try {
    const response = await fetch(`/api/systems/${systemId}/waiver-approvals?controlId=${encodeURIComponent(controlId)}`);
    if (!response.ok) return { error: await errorOf(response, "Couldn't load the Waiver Approvals") };
    const body = await response.json().catch(() => null);
    if (!body || !Array.isArray(body.waiverApprovals)) return { error: "Couldn't load the Waiver Approvals" };
    return { items: body.waiverApprovals as T[], options: (body.requestOptions as WaiverRequestOptions | null) ?? null };
  } catch {
    return { error: "Couldn't load the Waiver Approvals" };
  }
}

const inputClass = "w-full rounded-[var(--rg-radius-md)] border border-rg-line bg-rg-surface px-2.5 py-1.5 text-sm";

export function WaiverRequestForm({ systemId, controlId, options, onDone, linkWaivedAssessment = false }: { systemId: string; controlId: string; options: WaiverRequestOptions; onDone: () => void; linkWaivedAssessment?: boolean }) {
  const renewsId = options.currentApprovalId;
  const [rationale, setRationale] = useState("");
  const [residualExposure, setResidualExposure] = useState("");
  const [requestedExpiry, setRequestedExpiry] = useState("");
  const [compensating, setCompensating] = useState<string[]>([]);
  const [explanation, setExplanation] = useState("");
  const [riskId, setRiskId] = useState("");
  const [linkAssessment, setLinkAssessment] = useState(linkWaivedAssessment);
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


/**
 * A button that opens the request form for one Control, loading the owner's request options first (the server returns them only to
 * the System's current owner). While a request is already waiting there is nothing to offer, and the note says so; while an approval
 * is current the form files its renewal. `linkWaivedAssessment` preselects linking the Control's Waived Assessment, for a Waived
 * Control that has no approval: linking changes no history, the approval starts when it is decided.
 */
export function WaiverRequestAction({
  systemId,
  controlId,
  label,
  linkWaivedAssessment = false,
  onDone,
}: {
  systemId: string;
  controlId: string;
  label: string;
  linkWaivedAssessment?: boolean;
  onDone: () => void;
}) {
  const [state, setState] = useState<"idle" | "loading" | { options: WaiverRequestOptions } | { error: string }>("idle");

  async function open() {
    setState("loading");
    const loaded = await loadWaiverControlRecords<unknown>(systemId, controlId);
    if ("error" in loaded) return setState({ error: loaded.error });
    if (!loaded.options) return setState({ error: "Only the System's current owner can request a Waiver Approval" });
    setState({ options: loaded.options });
  }

  if (typeof state === "object" && "options" in state) {
    if (state.options.hasPending) return <p className="sc-faint">A request is waiting for a decision.{state.options.currentApprovalId ? " The current approval stands until it is approved." : ""}</p>;
    return <WaiverRequestForm systemId={systemId} controlId={controlId} options={state.options} onDone={onDone} linkWaivedAssessment={linkWaivedAssessment} />;
  }
  return (
    <div>
      <button type="button" className="hc-btn" disabled={state === "loading"} onClick={() => void open()}>
        {label}
      </button>
      {typeof state === "object" && "error" in state && (
        <p role="alert" className="sc-err">
          {state.error}
        </p>
      )}
    </div>
  );
}
