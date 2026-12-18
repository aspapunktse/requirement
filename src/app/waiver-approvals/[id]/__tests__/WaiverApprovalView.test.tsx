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
});
