"use client";

import { useState } from "react";
import { EvidenceSection } from "@/app/systems/[id]/EvidenceSection";
import { EvidenceRenewalCard } from "@/components/EvidenceRenewalCard";
import type { EvidenceItemView } from "@/lib/evidence";

/**
 * The Evidence links and the Renewal card of one Organization Control (#576), behind one button in the expanded row so that
 * the row's own editor stays as it was and nothing is fetched until someone asks for it.
 */
export function EvidencePanel({
  controlId,
  code,
  validityMonths,
  items,
  canEdit,
  onChange,
  defaultOpen = false,
}: {
  controlId: string;
  code: string;
  validityMonths: number | null;
  items: EvidenceItemView[];
  canEdit: boolean;
  onChange: (items: EvidenceItemView[]) => void;
  /** Open on mount: a link to `#control-<id>/renewal` (a My tasks item) lands here. */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button type="button" className="hc-btn" aria-expanded={open} aria-controls={`oc-evidence-${controlId}`} onClick={() => setOpen((value) => !value)}>
        {open ? "Hide Evidence and renewal" : `Evidence and renewal${items.length ? ` (${items.length})` : ""}`}
      </button>
      {open && (
        <div id={`oc-evidence-${controlId}`}>
          <EvidenceSection
            endpoint={`/api/organization/controls/${controlId}/evidence`}
            linksOnly
            controlCode={code}
            validityMonths={validityMonths}
            items={items}
            canEdit={canEdit}
            onChange={onChange}
          />
          <EvidenceRenewalCard endpoint={`/api/organization/controls/${controlId}/renewal`} controlCode={code} />
        </div>
      )}
    </div>
  );
}
