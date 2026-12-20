import type { AuditPlanStatus, WorkpaperStatus } from "@prisma/client";
import { PLAN_STATUS_LABEL, type EntryView, type PlanDetail } from "@/lib/audit-plan-rules";
import type { WorkpaperView } from "@/lib/workpaper-rules";

/** Pure helpers of the Audit Plan page (#640): what the register's cards count, what is behind and what the history says. */

export type Chip = { cls: string; label: string };

export const planChip = (status: AuditPlanStatus): Chip => ({
  cls: { DRAFT: "draft", SUBMITTED: "wait", RETURNED: "ret", APPROVED: "frozen", SUPERSEDED: "cut" }[status],
  label: status === "APPROVED" ? "Approved and frozen" : status === "SUBMITTED" ? "Waiting for Admin approval" : PLAN_STATUS_LABEL[status],
});

export const auditChip = (entry: EntryView): Chip => {
  const status = entry.internalAudit?.status;
  if (!status) return { cls: "cut", label: "No audit yet" };
  return status === "CLOSED" ? { cls: "sign", label: "Audit closed" } : status === "LAUNCHED" ? { cls: "rev", label: "Audit launched" } : { cls: "draft", label: "Audit in draft" };
};

export const WORKPAPER_CHIP: Record<WorkpaperStatus, Chip> = {
  DRAFT: { cls: "draft", label: "Draft" },
  SUBMITTED: { cls: "rev", label: "Waiting for a second Internal Auditor" },
  RETURNED: { cls: "ret", label: "Returned" },
  SIGNED_OFF: { cls: "sign", label: "Signed off" },
};

/** An audit of an approved plan, inside the plan, whose due date has passed without it closing. */
export const isBehind = (plan: PlanDetail, entry: EntryView, today: string) =>
  plan.status === "APPROVED" && entry.inPlan && entry.internalAudit !== null && entry.internalAudit.status !== "CLOSED" && entry.internalAudit.dueDate < today;

export const workpaperOf = (workpapers: WorkpaperView[], entry: EntryView) => (entry.internalAudit ? workpapers.find((w) => w.internalAuditId === entry.internalAudit!.id) : undefined);

export type FilterKey = "plan" | "ovr" | "none" | "wp";

export const matches = (key: FilterKey, entry: EntryView, workpapers: WorkpaperView[]) =>
  key === "plan" ? entry.inPlan : key === "ovr" ? entry.override !== null : key === "none" ? entry.inPlan && entry.internalAudit === null : workpaperOf(workpapers, entry)?.status === "SUBMITTED";

export function progress(plan: PlanDetail) {
  const inPlan = plan.entries.filter((entry) => entry.inPlan);
  const closed = inPlan.filter((entry) => entry.internalAudit?.status === "CLOSED").length;
  const launched = inPlan.filter((entry) => entry.internalAudit?.status === "LAUNCHED").length;
  const draft = inPlan.filter((entry) => entry.internalAudit?.status === "DRAFT").length;
  return { n: inPlan.length, closed, launched, draft, none: inPlan.length - closed - launched - draft };
}

/** The audits of the plan by the quarter of their due date. */
export function quarters(plan: PlanDetail, today: string) {
  return [1, 2, 3, 4].map((q) => {
    const audits = plan.entries.filter((entry) => entry.inPlan && entry.internalAudit && Math.ceil(Number(entry.internalAudit.dueDate.slice(5, 7)) / 3) === q && Number(entry.internalAudit.dueDate.slice(0, 4)) === plan.year);
    return {
      label: `Q${q} ${plan.year}`,
      planned: audits.length,
      closed: audits.filter((entry) => entry.internalAudit!.status === "CLOSED").length,
      launched: audits.filter((entry) => entry.internalAudit!.status === "LAUNCHED").length,
      behind: audits.filter((entry) => isBehind(plan, entry, today)).length,
    };
  });
}

export type HistoryRow = { at: string; text: string; tone: "ok" | "bad" | "wait" | "evt" };

/** What happened to the plan, newest first, from what the plan itself keeps: its decisions and every override ever made. */
export function history(plan: PlanDetail): HistoryRow[] {
  const rows: HistoryRow[] = [];
  const by = (name: string | null) => name ?? "A deleted user";
  if (plan.submittedAt) rows.push({ at: plan.submittedAt, text: `${by(plan.submittedByName)} sent the plan for approval.`, tone: "wait" });
  if (plan.returnedAt) rows.push({ at: plan.returnedAt, text: `${by(plan.returnedByName)} sent the plan back.${plan.returnReason ? ` Reason: ${plan.returnReason}` : ""}`, tone: "bad" });
  if (plan.approvedAt) rows.push({ at: plan.approvedAt, text: `${by(plan.approvedByName)} approved the plan. Scores and ranks are frozen.`, tone: "ok" });
  for (const entry of plan.entries) {
    for (const record of entry.overrideHistory) {
      rows.push({
        at: record.at,
        text: `${by(record.byName)} ${record.rank === null ? `removed the override on ${entry.name}` : `moved ${entry.name} from score rank ${record.scoreRank} to rank ${record.rank}`}. Reason: ${record.reason}`,
        tone: "evt",
      });
    }
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}
