import type { PolicyListRow } from "@/lib/organization-policies";

/** The lanes of the policy register (#613, design A), in the order they show. A policy is in the first lane that fits. */
export type PolicyLane = "WAITING" | "OVERDUE" | "SOON" | "ACK" | "REST";

export const POLICY_LANES: { key: PolicyLane; title: string; note: string; color: string; tone?: "warn" | "danger" | "ok"; filter: boolean }[] = [
  { key: "WAITING", title: "Waiting for approval", note: "A version waits for an Admin's decision", color: "var(--rg-accent)", filter: true },
  { key: "OVERDUE", title: "Review overdue", note: "The owner's review date has passed", color: "var(--rg-danger)", tone: "danger", filter: true },
  { key: "SOON", title: "Review in 30 days", note: "The review is open now or opens within 30 days", color: "var(--rg-gold)", tone: "warn", filter: true },
  { key: "ACK", title: "Acknowledgements outstanding", note: "A reader has the current version to acknowledge", color: "var(--rg-muted)", filter: true },
  { key: "REST", title: "Approved, nothing waiting", note: "", color: "var(--rg-success)", tone: "ok", filter: false },
];

/** Which lane a policy is in. Readers (no review or counts in their row) land in ACK only when they have something to acknowledge. */
export function policyLane(policy: PolicyListRow): PolicyLane {
  if (policy.awaitingApproval) return "WAITING";
  if (policy.review?.state === "OVERDUE") return "OVERDUE";
  if (policy.review?.state === "DUE") return "SOON";
  if (policy.mineOpen || (policy.acknowledgements?.outstanding ?? 0) > 0) return "ACK";
  return "REST";
}
