"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusChip } from "@/components/ui/StatusChip";
import type { BusinessServiceView } from "@/lib/business-services";
import type { RecoveryView } from "@/lib/business-service-recovery";
import { TIER_LABELS } from "@/lib/business-service-rules";
import { TEST_STATE_LABELS, TEST_STATE_TONES, type TestState } from "@/lib/business-service-register-rules";
import { ExercisesSection } from "./ExercisesSection";
import { PlanSection } from "./PlanSection";
import { ServiceSection } from "./ServiceSection";

export type PanelSection = "service" | "plan" | "exercises";
const SECTIONS: { key: PanelSection; label: string }[] = [
  { key: "service", label: "Service" },
  { key: "plan", label: "Plan" },
  { key: "exercises", label: "Exercises" },
];

/**
 * One Business Service (design proposal A, #652): the side panel of the register shows one section at a time (Service, Plan,
 * Exercises); on the service's own page (`fullPage`) all three stack, so the `#plan` and `#exercises` anchors Home's tasks link to work.
 */
export function ServicePanel({
  service,
  recovery,
  testState,
  initialSection = "service",
  fullPage = false,
}: {
  service: BusinessServiceView;
  recovery: RecoveryView;
  testState: TestState;
  initialSection?: PanelSection;
  fullPage?: boolean;
}) {
  const [section, setSection] = useState<PanelSection>(initialSection);
  return (
    <div className="bc-panel" aria-label={`Business Service ${service.name}`}>
      <div className="bc-head">
        {fullPage ? <h1>{service.name}</h1> : <h3>{service.name}</h3>}
        <div className="bc-row">
          <StatusChip tone={service.tier === "CRITICAL" ? "danger" : "neutral"}>{TIER_LABELS[service.tier]}</StatusChip>
          <StatusChip tone={TEST_STATE_TONES[testState]}>{TEST_STATE_LABELS[testState]}</StatusChip>
          {service.canEdit && (
            <Link href={`/systems/business-services/${service.id}/edit`} className="hc-btn">
              Edit
            </Link>
          )}
          {!fullPage && (
            <Link href={`/systems/business-services/${service.id}`} className="hc-btn">
              Open the page
            </Link>
          )}
        </div>
        {!fullPage && (
          <div className="bc-seg" role="group" aria-label="Section">
            {SECTIONS.map((entry) => (
              <button key={entry.key} type="button" aria-pressed={section === entry.key} onClick={() => setSection(entry.key)}>
                {entry.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {(fullPage || section === "service") && <ServiceSection service={service} />}
      {(fullPage || section === "plan") && <PlanSection recovery={recovery} />}
      {(fullPage || section === "exercises") && <ExercisesSection recovery={recovery} ownerName={service.owner.name} />}
    </div>
  );
}
