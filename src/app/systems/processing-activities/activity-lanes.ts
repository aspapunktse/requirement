import type { ProcessingStateValue } from "@/lib/processing-activity-rules";

/** The lanes of the processing register (#648, design proposal A): one per derived state, in the order a case moves through them. */
export const ACTIVITY_LANES: { key: ProcessingStateValue; title: string; note: string; color: string; tone?: "warn" | "ok" }[] = [
  { key: "NEEDS_SCREENING", title: "Needs screening", note: "Waiting for a member to decide if a DPIA is needed", color: "var(--rg-gold)", tone: "warn" },
  { key: "DPIA_IN_PROGRESS", title: "DPIA in progress", note: "Screened as needing a DPIA, no decision yet", color: "var(--rg-accent)" },
  { key: "DPIA_DECIDED", title: "DPIA decided", note: "Approved, approved with conditions, or rejected", color: "var(--rg-success)", tone: "ok" },
  { key: "NO_DPIA_NEEDED", title: "No DPIA needed", note: "Screened, with a reason on record", color: "var(--rg-muted)" },
];

export const activityHref = (id: string) => `/systems/processing-activities?selected=${encodeURIComponent(id)}`;
