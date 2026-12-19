"use client";

import { useState } from "react";
import type { PolicyCopyView } from "@/lib/organization-policies";
import { checkDocumentFile, DOCUMENT_FILE_ACCEPT, DOCUMENT_FILE_TYPES_TEXT, formatFileSize, MAX_DOCUMENT_FILE_BYTES } from "@/lib/system-document-file";

/**
 * The retained copy of a draft (#611): the file the approved text is frozen in. Same rules as a Document Requirement's file (the
 * type and size are checked here before the upload and again by the server). A draft can't be submitted without one.
 */
export function DraftCopy({ policyId, versionId, copy, onDone }: { policyId: string; versionId: string; copy: PolicyCopyView | null; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/organization/policies/${policyId}/versions/${versionId}/file`;

  async function send(init: RequestInit) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(url, init);
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setError(payload.error ?? "The copy could not be saved");
        return;
      }
      onDone();
    } catch {
      setError("The copy could not be saved");
    } finally {
      setBusy(false);
    }
  }

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const checked = checkDocumentFile(file);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    const body = new FormData();
    body.append("file", file);
    await send({ method: "PUT", body });
  }

  return (
    <div className="pl-copy">
      <p>
        <strong>Retained copy</strong>{" "}
        {copy ? (
          <>
            <a href={url}>{copy.fileName}</a> <span className="muted">({formatFileSize(copy.size)})</span>
          </>
        ) : (
          <span className="muted">none yet: attach the text of this version before submitting it</span>
        )}
      </p>
      <label className="pl-file">
        {copy ? "Replace the copy" : "Attach the copy"}
        <input type="file" accept={DOCUMENT_FILE_ACCEPT} disabled={busy} onChange={upload} aria-label={copy ? "Replace the retained copy" : "Attach the retained copy"} />
      </label>
      <p className="muted">
        {DOCUMENT_FILE_TYPES_TEXT}, up to {MAX_DOCUMENT_FILE_BYTES / (1024 * 1024)} MB.
      </p>
      {copy && (
        <div className="pl-actions">
          <button type="button" className="hc-btn" disabled={busy} onClick={() => send({ method: "DELETE" })}>
            Remove the copy
          </button>
        </div>
      )}
      {error && (
        <p className="pl-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
