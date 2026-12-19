import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaiverQueue } from "../WaiverQueue";
import type { WaiverQueue as Queue } from "@/lib/waiver-approval-queue";
import type { WaiverApprovalDetail } from "@/lib/waiver-approvals";

vi.mock("next/link", () => ({
  default: ({ href, children, scroll, ...rest }: { href: string; children: React.ReactNode; scroll?: boolean } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} data-scroll={String(scroll)} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
const registration = vi.hoisted(() => ({ current: null as null | { items: { group: string; label: string; href: string }[] } }));
vi.mock("@/components/PaletteProvider", () => ({
  usePagePalette: (value: NonNullable<typeof registration.current>) => {
    registration.current = value;
  },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TODAY = "2026-12-19";
const detail = (id: string, controlCode: string, over: Partial<WaiverApprovalDetail> = {}): WaiverApprovalDetail => ({
  id,
  status: "PENDING",
  state: "PENDING",
  system: { id: "s1", name: "Payroll", ownerName: "Nora New", closed: false },
  control: { id: `c-${controlCode}`, code: controlCode, title: `Title ${controlCode}` },
  requestedBy: { id: "u1", name: "Olle Owner" },
  requestedAt: "2026-12-01T10:00:00.000Z",
  rationale: "r",
  residualExposure: "e",
  requestedExpiry: "2027-01-10",
  compensatingExplanation: "x",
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
  ...over,
});
const decided = { decidedBy: { id: "u2", name: "Rita Risk" }, decidedAt: "2026-12-02T09:00:00.000Z", decisionReason: "ok" };

const queue: Queue = {
  today: TODAY,
  approvals: [
    detail("w-wait", "A.1", { canDecide: true }),
    detail("w-soon", "A.2", { status: "APPROVED", state: "APPROVED", expiresOn: "2027-01-05", canRevoke: true, ...decided }),
    detail("w-gone", "A.3", { status: "APPROVED", state: "EXPIRED", expiresOn: "2026-12-10", ...decided }),
    detail("w-cur", "A.4", { status: "APPROVED", state: "APPROVED", expiresOn: "2027-06-01", ...decided }),
    detail("w-rej", "A.5", { status: "REJECTED", state: "REJECTED", ...decided }),
  ],
  noApproval: [{ assessmentId: "as1", system: { id: "s2", name: "Billing", ownerName: "Nora New" }, control: { id: "c-A.6", code: "A.6", title: "Title A.6" }, canRequest: true }],
};
const lane = (name: string) => within(screen.getByRole("region", { name }));

describe("WaiverQueue (#606)", () => {
  it("sorts every record into its lane, with the Waived Control that has no approval in its own", () => {
    render(<WaiverQueue queue={queue} selectedId={null} canApprove />);
    expect(lane("Waiting for a decision").getByText(/A\.1 on Payroll/)).toBeInTheDocument();
    expect(lane("Expiring in 30 days").getByText(/A\.2 on Payroll/)).toBeInTheDocument();
    expect(lane("Expired, still Waived").getByText(/A\.3 on Payroll/)).toBeInTheDocument();
    expect(lane("Current").getByText(/A\.4 on Payroll/)).toBeInTheDocument();
    expect(lane("Closed records").getByText(/A\.5 on Payroll/)).toBeInTheDocument();
    expect(screen.getByText(/A\.6 on Billing/)).toBeInTheDocument();
    expect(screen.getAllByText("Waived, no time-limited approval").length).toBeGreaterThan(0);
  });

  it("links each row to the queue with that record selected, and registers them for Ctrl+K without the closed ones", () => {
    render(<WaiverQueue queue={queue} selectedId={null} canApprove />);
    expect(screen.getByRole("link", { name: /A\.1 on Payroll/ })).toHaveAttribute("href", "/waiver-approvals?selected=w-wait");
    expect(screen.getByRole("link", { name: /A\.6 on Billing/ })).toHaveAttribute("href", "/waiver-approvals?selected=none%3Aas1");
    const labels = registration.current!.items.map((i) => i.label);
    expect(labels).toContain("A.1 on Payroll");
    expect(labels).not.toContain("A.5 on Payroll");
  });

  it("filters by a stat card and clears on a second click", async () => {
    const user = userEvent.setup();
    render(<WaiverQueue queue={queue} selectedId={null} canApprove />);
    const filters = within(screen.getByRole("region", { name: "Filter the queue" }));
    const expired = filters.getAllByRole("button")[2];
    await user.click(expired);
    expect(expired).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("link", { name: /A\.1 on Payroll/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /A\.3 on Payroll/ })).toBeInTheDocument();
    await user.click(expired);
    expect(screen.getByRole("link", { name: /A\.1 on Payroll/ })).toBeInTheDocument();
  });

  it("opens the selected record beside the list: decision form for an approver, not for the owner", () => {
    const { unmount } = render(<WaiverQueue queue={queue} selectedId="w-wait" canApprove />);
    expect(screen.getByRole("link", { name: /A\.1 on Payroll/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /^Approve/ })).toBeInTheDocument();
    unmount();
    const owner: Queue = { ...queue, approvals: queue.approvals.map((a) => ({ ...a, canDecide: false, canRevoke: false, canWithdraw: a.id === "w-wait" })) };
    render(<WaiverQueue queue={owner} selectedId="w-wait" canApprove={false} />);
    expect(screen.queryByRole("button", { name: /^Approve/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Withdraw/ })).toBeInTheDocument();
  });

  it("opens a Waived Control with no approval and offers the owner a request", () => {
    render(<WaiverQueue queue={queue} selectedId="none:as1" canApprove={false} />);
    expect(screen.getByRole("link", { name: /A\.6 on Billing/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /^Request/ })).toBeInTheDocument();
  });

  it("says so when there is nothing to show", () => {
    render(<WaiverQueue queue={{ today: TODAY, approvals: [], noApproval: [] }} selectedId={null} canApprove={false} />);
    expect(screen.getByText("There are no Waiver Approvals to show")).toBeInTheDocument();
  });
});
