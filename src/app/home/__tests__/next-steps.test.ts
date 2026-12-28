import { describe, expect, it } from "vitest";
import { nextSteps } from "../next-steps";

const first = (kind: string, status: string, subtitle?: string) => nextSteps({ kind, status, subtitle })[0];

describe("nextSteps (#721)", () => {
  it.each([
    ["System", "Rejected", undefined, "Fix what was raised and resubmit"],
    ["System", "Awaiting review", "GDPR Review Group", "Approve or reject, with a comment"],
    ["System", "Awaiting verdict", "Base review · OG1 verdict", "Give your verdict, Self or Full, with a comment"],
    ["System", "Awaiting Recommendation", "Base review · OAG review Recommendation", "Give your Recommendation, with a comment"],
    ["System", "Awaiting your decision", "OG2: proceed?", "Go on, send back or reject"],
    ["System", "Awaiting your decision", "OG3: authorize to operate?", "Authorize to operate, send back or reject"],
    ["Query", "Awaiting your reply", "Payroll", "Reply in the question's thread"],
    ["Query", "Your turn", "Payroll", "Reply, or mark the question resolved"],
    ["Check-up", "Overdue", undefined, "Answer Yes, No or N/A, with a description"],
    ["Risk", "No owner", undefined, "Assign a Risk owner"],
    ["Risk Analysis", "Due", undefined, "Record the meeting and a Risk owner for every open Risk"],
    ["Corrective Action", "Returned", undefined, "Submit a fix description and evidence"],
    ["Corrective Action", "To verify", undefined, "Verify it, or return it with a reason"],
    ["Audit", "Draft", undefined, "Finish the draft and launch it"],
    ["Audit", "3 to evaluate", undefined, "Evaluate the answers"],
    ["Audit", "Ready to close", undefined, "Close the audit"],
  ])("starts a %s that is %s with the user's own move", (kind, status, subtitle, expected) => {
    expect(first(kind, status, subtitle)).toBe(expected);
  });

  it("names the gate the Recommendation goes to", () => {
    const at = (subtitle: string) => nextSteps({ kind: "System", status: "Awaiting Recommendation", subtitle })[1];
    expect(at("Base review · OAG review Recommendation")).toBe("The Business System Owner decides at OG2");
    expect(at("Base review · OAG review Recommendation (before OG3)")).toBe("The Business System Owner decides at OG3");
    expect(at("Base review · Change Review Recommendation")).toBe("The Business System Owner accepts the change or revokes the ATO");
  });

  it.each([
    ["Risk", "Critical"],
    ["System", "Needs assessment"],
    ["System", "Needs a Business System Owner"],
    ["Corrective Action", "Unassigned"],
    ["DPIA", "Awaiting your decision"],
    ["User", "Hand over"],
  ])("has no steps for a %s that is %s", (kind, status) => {
    expect(nextSteps({ kind, status })).toEqual([]);
  });
});
