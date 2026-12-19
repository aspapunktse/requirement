import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaiverApprovalPanel, WaiverNoApprovalPanel } from "../WaiverApprovalPanel";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.unstubAllGlobals();
});

const TODAY = "2026-12-19";
const hrefFor = (id: string) => `/waiver-approvals?selected=${id}`;

const base: WaiverApprovalDetail = {
  id: "w1",
  status: "PENDING",
  state: "PENDING",
  system: { id: "s1", name: "Payroll", ownerName: "Nora New", closed: false },
  control: { id: "c1", code: "A.8.24", title: "Use of cryptography" },
  requestedBy: { id: "u1", name: "Olle Owner" },
  requestedAt: "2026-12-01T10:00:00.000Z",
  rationale: "Patch ships next quarter",
  residualExposure: "Reachable from the office network",
  requestedExpiry: "2027-01-10",
  compensatingExplanation: "SOC monitoring",
  compensatingControls: [],
  risk: null,
  assessmentStatus: "WAIVED",
  decidedBy: null,
  decidedAt: null,
  decisionReason: null,
  expiresOn: null,
  termReason: null,
  renewsId: null,
  supersededById: null,
  endedBy: null,
  endedAt: null,
  endReason: null,
  endCause: null,
  endCauseLabel: null,
  maxExpiry: "2027-01-10",
  canRequest: false,
  canDecide: false,
  canWithdraw: false,
  canRevoke: false,
};
const decided = { decidedBy: { id: "u2", name: "Rita Risk" }, decidedAt: "2026-12-02T09:00:00.000Z", decisionReason: "Adequate cover" };
const event = (text: string) => screen.getByText((_content, element) => element?.tagName === "SPAN" && element.textContent === text);
const panel = (approval: WaiverApprovalDetail, records: WaiverApprovalDetail[] = [approval]) => render(<WaiverApprovalPanel approval={approval} records={records} today={TODAY} hrefFor={hrefFor} />);

describe("WaiverApprovalPanel: every state (#606)", () => {
  it("shows a pending request read-only, with the requester and the current owner apart and a record of who asked", () => {
    panel(base);
    expect(screen.getByRole("heading", { name: /A\.8\.24 Use of cryptography/ })).toBeInTheDocument();
    expect(screen.getAllByText("Pending").length).toBeGreaterThan(0);
    expect(screen.getByText("Nora New")).toBeInTheDocument();
    expect(screen.getByText(/Olle Owner on 1 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Waiting for a decision. Nothing is in force/)).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    const record = screen.getByRole("region", { name: "Record" });
    expect(within(record).getByText("Requested")).toBeInTheDocument();
    expect(within(record).getByText("Patch ships next quarter")).toBeInTheDocument();
  });

  it("offers the decision form only when the server says the reader may decide", () => {
    panel({ ...base, canDecide: true });
    expect(screen.getByRole("form", { name: "Decide the waiver of A.8.24" })).toBeInTheDocument();
  });

  it("shows a current approval with its days left and the decision's actor, time and reason", () => {
    panel({ ...base, status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2027-01-10" });
    expect(screen.getByText(/In force through 10 Jan 2027 \(UTC\), 22 days left/)).toBeInTheDocument();
    const record = screen.getByRole("region", { name: "Record" });
    expect(event("Approved by Rita Risk · 2 Dec 2026")).toBeInTheDocument();
    expect(within(record).getByText("Adequate cover")).toBeInTheDocument();
  });

  it("marks an approval within 30 days of its last day as expiring", () => {
    panel({ ...base, status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2026-12-21" });
    expect(screen.getByText(/, 2 days left/)).toBeInTheDocument();
  });

  it("says an Expired approval has run out while the Control still shows Waived", () => {
    panel({ ...base, status: "APPROVED", state: "EXPIRED", ...decided, expiresOn: "2026-12-10" });
    expect(screen.getAllByText("Expired").length).toBeGreaterThan(0);
    expect(screen.getByText(/The Control may still show Waived/)).toBeInTheDocument();
    expect(screen.getAllByText(/Expired after 10 Dec 2026/).length).toBeGreaterThan(0);
  });

  it("shows a rejected request with the reason", () => {
    panel({ ...base, status: "REJECTED", state: "REJECTED", ...decided, decisionReason: "Too broad" });
    expect(screen.getByText("Too broad")).toBeInTheDocument();
    expect(screen.getByText(/Rejected. The Control keeps its Assessment status/)).toBeInTheDocument();
  });

  it("shows how a withdrawn, revoked or ended record ended, who ended it and why, keeping the decision beside it", () => {
    const withTerm = { ...decided, expiresOn: "2027-02-17" };
    const { rerender } = panel({ ...base, status: "REVOKED", state: "REVOKED", ...withTerm, endedBy: { id: "u3", name: "Ada Admin" }, endedAt: "2026-12-05T09:00:00.000Z", endReason: "Cover was dropped" });
    expect(screen.getByText(/Revoked: authorization ended at once/)).toBeInTheDocument();
    expect(event("Revoked by Ada Admin · 5 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Cover was dropped")).toBeInTheDocument();
    expect(event("Approved by Rita Risk · 2 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText(/Was valid through 17 Feb 2027 \(UTC\); ended 5 Dec 2026/)).toBeInTheDocument();
    expect(screen.queryByText("Valid through")).not.toBeInTheDocument();
    const withdrawn: WaiverApprovalDetail = { ...base, status: "WITHDRAWN", state: "WITHDRAWN", endedBy: { id: "u1", name: "Olle Owner" }, endedAt: "2026-12-03T09:00:00.000Z", endReason: "No longer needed" };
    rerender(<WaiverApprovalPanel approval={withdrawn} records={[withdrawn]} today={TODAY} hrefFor={hrefFor} />);
    expect(event("Withdrawn by Olle Owner · 3 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("No longer needed")).toBeInTheDocument();
    const ended: WaiverApprovalDetail = { ...base, status: "ENDED", state: "ENDED", ...withTerm, endedAt: "2026-12-06T09:00:00.000Z", endReason: "x", endCause: "SYSTEM_CLOSED", endCauseLabel: "The System was closed" };
    rerender(<WaiverApprovalPanel approval={ended} records={[ended]} today={TODAY} hrefFor={hrefFor} />);
    expect(screen.getAllByText(/The System was closed/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Ended on its own/)).toBeInTheDocument();
  });

  it("shows a shortened term's reason and the renewal history, with links to the other terms and a request that was not a term", () => {
    const first: WaiverApprovalDetail = { ...base, id: "w0", status: "SUPERSEDED", state: "SUPERSEDED", ...decided, expiresOn: "2026-12-31", supersededById: "w1" };
    const renewal: WaiverApprovalDetail = { ...base, id: "w1", status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2027-03-01", termReason: "Patch lands earlier", renewsId: "w0" };
    const rejected: WaiverApprovalDetail = { ...base, id: "w2", status: "REJECTED", state: "REJECTED", renewsId: "w1", requestedAt: "2026-12-15T10:00:00.000Z" };
    panel(renewal, [rejected, renewal, first]);
    expect(screen.getByText("Patch lands earlier")).toBeInTheDocument();
    const history = screen.getByRole("region", { name: "Renewal history" });
    expect(within(history).getByRole("link", { name: "First approval" })).toHaveAttribute("href", "/waiver-approvals?selected=w0");
    expect(within(history).getByText("This record")).toBeInTheDocument();
    expect(within(history).getByRole("link", { name: "A renewal request" })).toHaveAttribute("href", "/waiver-approvals?selected=w2");
    expect(within(history).getByText(/not a term/)).toBeInTheDocument();
  });

  it("keeps the same history when the rejected renewal is selected: the approved renewal is a term, the rejected one is the attempt", () => {
    const first: WaiverApprovalDetail = { ...base, id: "w0", status: "SUPERSEDED", state: "SUPERSEDED", ...decided, expiresOn: "2026-12-31", supersededById: "w2" };
    const rejected: WaiverApprovalDetail = { ...base, id: "w1", status: "REJECTED", state: "REJECTED", ...decided, renewsId: "w0", requestedAt: "2026-12-10T10:00:00.000Z" };
    const later: WaiverApprovalDetail = { ...base, id: "w2", status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2027-03-01", renewsId: "w0", requestedAt: "2026-12-15T10:00:00.000Z" };
    panel(rejected, [later, rejected, first]);
    const history = screen.getByRole("region", { name: "Renewal history" });
    expect(within(history).getByRole("link", { name: "First approval" })).toBeInTheDocument();
    expect(within(history).getByRole("link", { name: "Renewal 1" })).toHaveAttribute("href", "/waiver-approvals?selected=w2");
    expect(within(history).getAllByText("This record")).toHaveLength(1);
    expect(within(history).getByText(/not a term/)).toBeInTheDocument();
    expect(within(history).queryByRole("link", { name: "A renewal request" })).not.toBeInTheDocument();
  });

  describe("a pending renewal says what the earlier approval is doing", () => {
    const earlier = (over: Partial<WaiverApprovalDetail>): WaiverApprovalDetail => ({ ...base, id: "w0", status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2027-01-10", ...over });
    const renewal: WaiverApprovalDetail = { ...base, id: "w1", renewsId: "w0" };
    it("still current: stays in force through its expiry unless revoked", () => {
      panel(renewal, [renewal, earlier({})]);
      expect(screen.getByText(/stays in force through .*2027.* unless revoked/)).toBeInTheDocument();
    });
    it("expired: says it expired, and that nothing is in force", () => {
      panel(renewal, [renewal, earlier({ status: "APPROVED", state: "EXPIRED", expiresOn: "2026-12-10" })]);
      expect(screen.getByText(/earlier approval expired on .*2026/)).toBeInTheDocument();
      expect(screen.queryByText(/stays in force/)).not.toBeInTheDocument();
    });
    it("revoked: says it was revoked", () => {
      panel(renewal, [renewal, earlier({ status: "REVOKED", state: "REVOKED", endedAt: "2026-12-12T10:00:00.000Z" })]);
      expect(screen.getByText(/earlier approval was revoked on .*2026/)).toBeInTheDocument();
      expect(screen.queryByText(/stays in force/)).not.toBeInTheDocument();
    });
    it("ended: says it ended", () => {
      panel(renewal, [renewal, earlier({ status: "ENDED", state: "ENDED", endedAt: "2026-12-12T10:00:00.000Z" })]);
      expect(screen.getByText(/earlier approval ended on .*2026/)).toBeInTheDocument();
    });
  });

  it("links a superseded record to the renewal that took over", () => {
    panel({ ...base, status: "SUPERSEDED", state: "SUPERSEDED", ...decided, expiresOn: "2027-01-05", supersededById: "w2" });
    expect(screen.getByRole("link", { name: "The renewal that took over" })).toHaveAttribute("href", "/waiver-approvals?selected=w2");
  });

  it("offers Withdraw or Revoke only where the server says the reader may (#605)", () => {
    const { rerender } = panel(base);
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    const withdrawable = { ...base, canWithdraw: true };
    rerender(<WaiverApprovalPanel approval={withdrawable} records={[withdrawable]} today={TODAY} hrefFor={hrefFor} />);
    expect(screen.getByRole("form", { name: "Withdraw the waiver request of A.8.24" })).toBeInTheDocument();
    const revocable: WaiverApprovalDetail = { ...base, status: "APPROVED", state: "APPROVED", expiresOn: "2027-01-10", canRevoke: true };
    rerender(<WaiverApprovalPanel approval={revocable} records={[revocable]} today={TODAY} hrefFor={hrefFor} />);
    expect(screen.getByRole("form", { name: "Revoke the waiver approval of A.8.24" })).toBeInTheDocument();
  });

  it("offers the owner a renewal on a current approval and a fresh request on an expired one, loading the options first", async () => {
    const options = { compensatingControls: [], risks: [], waivedAssessmentId: "a1", hasPending: false, currentApprovalId: "w1" };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ waiverApprovals: [], requestOptions: options }))));
    const user = userEvent.setup();
    const current: WaiverApprovalDetail = { ...base, status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2027-01-10", canRequest: true };
    const { rerender } = panel(current);
    await user.click(screen.getByRole("button", { name: "Request a renewal" }));
    expect(await screen.findByRole("form", { name: "Request a renewal" })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/systems/s1/waiver-approvals?controlId=c1");
    const expired: WaiverApprovalDetail = { ...current, state: "EXPIRED", expiresOn: "2026-12-10" };
    rerender(<WaiverApprovalPanel approval={expired} records={[expired]} today={TODAY} hrefFor={hrefFor} />);
    expect(screen.getByRole("button", { name: "Request again" })).toBeInTheDocument();
  });

  it("offers no request while one is waiting, on an older record, or to a reader who may not request", () => {
    const current: WaiverApprovalDetail = { ...base, id: "w0", status: "APPROVED", state: "APPROVED", ...decided, expiresOn: "2027-01-10", canRequest: true };
    const waiting: WaiverApprovalDetail = { ...base, id: "w1", renewsId: "w0", canRequest: true };
    panel(current, [waiting, current]);
    expect(screen.queryByRole("button", { name: /Request/ })).not.toBeInTheDocument();
    cleanup();
    panel({ ...current, canRequest: false });
    expect(screen.queryByRole("button", { name: /Request/ })).not.toBeInTheDocument();
  });

  it("says a closed System can't be decided or requested", () => {
    panel({ ...base, system: { ...base.system, closed: true } });
    expect(screen.getByText(/This System is closed/)).toBeInTheDocument();
  });

  it("states that nothing about the Assessment status or scoring changes", () => {
    panel(base);
    expect(screen.getByText(/doesn.t change the Control.s Assessment status, the Requirement result or any Framework scoring/)).toBeInTheDocument();
  });
});

describe("WaiverNoApprovalPanel: a Waived Control with no approval (#606)", () => {
  const item = { assessmentId: "a1", system: { id: "s1", name: "Payroll", ownerName: "Nora New" }, control: { id: "c1", code: "A.8.24", title: "Use of cryptography" }, canRequest: true };

  it("labels it, says a new request adds no history, and offers the owner a request that links the Waived Assessment", async () => {
    const options = { compensatingControls: [], risks: [], waivedAssessmentId: "a1", hasPending: false, currentApprovalId: null };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ waiverApprovals: [], requestOptions: options })));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverNoApprovalPanel item={item} />);
    expect(screen.getByText("Waived, no time-limited approval")).toBeInTheDocument();
    expect(screen.getByText(/adds no earlier approval and no expiry/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Request a Waiver Approval" }));
    expect(await screen.findByRole("checkbox")).toBeChecked();
  });

  it("offers no request to a reader who may not request", () => {
    render(<WaiverNoApprovalPanel item={{ ...item, canRequest: false }} />);
    expect(screen.queryByRole("button", { name: /Request/ })).not.toBeInTheDocument();
  });
});
