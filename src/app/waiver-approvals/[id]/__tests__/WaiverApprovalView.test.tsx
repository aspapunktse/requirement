import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { WaiverApprovalView } from "../WaiverApprovalView";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

afterEach(cleanup);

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
  maxExpiry: "2027-01-10",
  canDecide: false,
};

describe("WaiverApprovalView (#603)", () => {
  it("shows the record read-only, with the requester and the current owner apart", () => {
    render(<WaiverApprovalView approval={base} />);
    expect(screen.getByRole("heading", { name: /A\.8\.24 Use of cryptography/ })).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText(/Requested by Olle Owner/)).toBeInTheDocument();
    expect(screen.getByText(/System owner now: Nora New/)).toBeInTheDocument();
    expect(screen.getByText("Patch ships next quarter")).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("offers the decision form only when the server says the reader may decide", () => {
    render(<WaiverApprovalView approval={{ ...base, canDecide: true }} />);
    expect(screen.getByRole("form", { name: "Decide the waiver of A.8.24" })).toBeInTheDocument();
  });

  it("shows an approval's decision, reason and last valid day, and Expired once past", () => {
    render(
      <WaiverApprovalView
        approval={{ ...base, status: "APPROVED", state: "EXPIRED", decidedBy: { id: "u2", name: "Rita Risk" }, decidedAt: "2026-12-02T09:00:00.000Z", decisionReason: "Adequate cover", expiresOn: "2027-01-10" }}
      />,
    );
    expect(screen.getByText("Expired")).toBeInTheDocument();
    expect(screen.getByText(/Approved by Rita Risk/)).toBeInTheDocument();
    expect(screen.getByText("Adequate cover")).toBeInTheDocument();
    expect(screen.getByText(/Valid through 10 Jan 2027/)).toBeInTheDocument();
  });

  it("shows the shortened term's reason and the links between a renewal and the approval it replaces (#604)", () => {
    const { rerender } = render(
      <WaiverApprovalView
        approval={{ ...base, status: "APPROVED", state: "APPROVED", decidedBy: { id: "u2", name: "Rita Risk" }, decidedAt: "2026-12-02T09:00:00.000Z", decisionReason: "ok", expiresOn: "2027-01-05", termReason: "Patch lands earlier", renewsId: "w0" }}
      />,
    );
    expect(screen.getByText("Patch lands earlier")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "The earlier approval" })).toHaveAttribute("href", "/waiver-approvals/w0");
    rerender(<WaiverApprovalView approval={{ ...base, status: "SUPERSEDED", state: "SUPERSEDED", expiresOn: "2027-01-05", supersededById: "w2" }} />);
    expect(screen.getByRole("link", { name: "The renewal or approval that took over" })).toHaveAttribute("href", "/waiver-approvals/w2");
  });

  it.each([
    ["PENDING", /stays in force until this renewal is approved/],
    ["APPROVED", /replaced by this renewal on 2 Dec 2026/],
    ["REJECTED", /this renewal was rejected, the earlier approval keeps its term/],
  ] as const)("words the Renews line by the renewal's status: %s (#604)", (status, text) => {
    render(<WaiverApprovalView approval={{ ...base, status, state: status, renewsId: "w0", decidedAt: "2026-12-02T09:00:00.000Z", decidedBy: { id: "u2", name: "Rita Risk" }, decisionReason: "ok", expiresOn: status === "APPROVED" ? "2027-01-05" : null }} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "The earlier approval" })).toHaveAttribute("href", "/waiver-approvals/w0");
  });

  it("shows Superseded by, linking the renewal, on the earlier record", () => {
    render(<WaiverApprovalView approval={{ ...base, status: "SUPERSEDED", state: "SUPERSEDED", expiresOn: "2027-01-05", supersededById: "w2" }} />);
    expect(screen.getByText("Superseded by")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /took over/ })).toHaveAttribute("href", "/waiver-approvals/w2");
  });
});
