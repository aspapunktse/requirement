import type { HomeTask } from "@/components/home-types";

/**
 * "What happens next" for a task in the new Home (#721): the user's own move first, then what follows in the
 * app's workflows (CONTEXT.md). Only kinds and statuses whose steps are certain have any; the rest get none,
 * and the page leaves the section out. A step is never a date or a promise of who acts when.
 */
export function nextSteps({ kind, status, subtitle }: Pick<HomeTask, "kind" | "status" | "subtitle">): string[] {
  switch (kind) {
    case "System":
      return systemSteps(status, subtitle ?? "");
    case "Query":
      return status === "Awaiting your reply"
        ? ["Reply in the question's thread", "The reviewing side marks it resolved"]
        : ["Reply, or mark the question resolved", "A new message reopens a resolved question"];
    case "Check-up":
      return ["Answer Yes, No or N/A, with a description", "An Internal Auditor evaluates it", "Conforming, Observation or Nonconformity"];
    case "Risk":
      return status === "No owner" ? ["Assign a Risk owner", "The owner gets the Open Risk in My tasks"] : [];
    case "Risk Analysis":
      return ["Record the meeting and a Risk owner for every open Risk", "Complete the Risk Analysis", "It becomes read-only in the System's history"];
    case "Corrective Action":
      if (status === "Open" || status === "Overdue" || status === "Returned") return ["Submit a fix description and evidence", "Another Internal Auditor verifies or returns it", "Verified is final"];
      return status === "To verify" ? ["Verify it, or return it with a reason", "A returned fix is submitted again"] : [];
    case "Audit":
      if (status === "Draft") return ["Finish the draft and launch it", "Recipients answer their Check-ups", "Evaluate every answer", "Close the audit"];
      if (status === "Ready to close") return ["Close the audit", "The audit and its Check-ups become read-only"];
      return status.endsWith(" to evaluate") ? ["Evaluate the answers", "Close the audit once every Check-up is evaluated or withdrawn"] : [];
    default:
      return [];
  }
}

function systemSteps(status: string, subtitle: string): string[] {
  switch (status) {
    case "Rejected":
      return ["Fix what was raised and resubmit", "Every Review Step decides again", "All approve: the System gets its ATO", "Onboarded after cutover"];
    case "Awaiting review":
      return ["Approve or reject, with a comment", "The other open Review Steps are decided", "All approve: ATO. Any rejection: back to Draft"];
    case "Awaiting verdict":
      return ["Give your verdict, Self or Full, with a comment", "OG1 closes when every participant has one", "Any Full: Qualification. Otherwise the second round"];
    case "Awaiting Recommendation":
      if (subtitle.includes("Change Review")) return ["Give your Recommendation, with a comment", "The Business System Owner accepts the change or revokes the ATO"];
      return ["Give your Recommendation, with a comment", `The Business System Owner decides at ${subtitle.includes("before OG3") ? "OG3" : "OG2"}`];
    case "Awaiting your decision":
      if (subtitle.startsWith("Qualification")) return ["Go on, send back or reject", "If you go on: First documentation", "OAG review, then OG2"];
      if (subtitle.startsWith("OG2")) return ["Go on, send back or reject", "If you go on: the second round", "Risk Analysis and OAG review", "OG3: authorize to operate"];
      if (subtitle.startsWith("OG3")) return ["Authorize to operate, send back or reject", "Once authorized it can be marked Onboarded"];
      return [];
    default:
      return [];
  }
}
