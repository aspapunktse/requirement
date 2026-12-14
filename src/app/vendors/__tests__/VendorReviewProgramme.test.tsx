import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VendorReviewView } from "@/lib/vendor-reviews";
import { VendorReviewProgramme } from "../[id]/VendorReviewProgramme";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn(() => respond({ ok: true }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const people = [
  { id: "u1", name: "Olga Owner", role: "SYSTEM_OWNER" as const },
  { id: "u2", name: "Rita Reviewer", role: "COMPLIANCE_MANAGER" as const },
  { id: "u3", name: "Cora Manager", role: "COMPLIANCE_MANAGER" as const },
];

const programme = {
  owner: { id: "u1", name: "Olga Owner", deactivated: false },
  reviewer: { id: "u2", name: "Rita Reviewer", deactivated: false, role: "COMPLIANCE_MANAGER" as const },
  firstDueDate: "2027-05-31",
  nextDueDate: "2027-05-31",
  stoppedAt: null,
  stoppedReason: null,
  unavailable: { owner: false, reviewer: false },
};

const view = (over: Partial<VendorReviewView> = {}): VendorReviewView => ({
  critical: true,
  canSetCritical: true,
  canManage: true,
  retired: false,
  programme,
  currentReview: null,
  summary: { lastDecision: null, nextDueDate: "2027-05-31", openFollowUps: [] },
  history: [],
  people,
  ...over,
});

const bodyOf = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body as string);

describe("VendorReviewProgramme (#568)", () => {
  it("shows the owner, reviewer, due dates and the current review's state, Overdue included", () => {
    render(<VendorReviewProgramme vendorId="v1" view={view({ currentReview: { id: "r1", dueDate: "2027-05-31", state: "OVERDUE", openedAt: "2027-05-01T00:00:00Z", submitted: false, returned: false } })} />);
    expect(screen.getByText("Olga Owner")).toBeInTheDocument();
    expect(screen.getByText("Rita Reviewer")).toBeInTheDocument();
    expect(screen.getByText("Overdue, due 31 May 2027")).toBeInTheDocument();
  });

  it("says a Vendor that is not Critical has no schedule, and offers Compliance Managers no programme form", () => {
    render(<VendorReviewProgramme vendorId="v1" view={view({ critical: false, programme: null })} />);
    expect(screen.getByText(/not Critical, so it has no review schedule/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set the programme" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark as Critical" })).toBeInTheDocument();
  });

  it("offers a named owner no buttons at all, and warns them when a person is unavailable", () => {
    render(<VendorReviewProgramme vendorId="v1" view={view({ canSetCritical: false, canManage: false, people: null, programme: { ...programme, unavailable: { owner: true, reviewer: false } } })} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("A Compliance Manager has to reassign them");
  });

  it("sets the programme with the chosen people, date and reason, then refreshes", async () => {
    const user = userEvent.setup();
    render(<VendorReviewProgramme vendorId="v1" view={view({ programme: null })} />);
    await user.click(screen.getByRole("button", { name: "Set the programme" }));
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await user.selectOptions(screen.getByLabelText("Relationship owner"), "u1");
    await user.selectOptions(screen.getByLabelText(/Reviewer/), "u2");
    await user.type(screen.getByLabelText("First due date"), "2027-05-31");
    await user.type(screen.getByLabelText("Reason"), "Pilot");
    await user.click(save);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/review-programme");
    expect(fetchMock.mock.calls[0][1].method).toBe("PUT");
    expect(bodyOf(0)).toEqual({ ownerId: "u1", reviewerId: "u2", firstDueDate: "2027-05-31", reason: "Pilot" });
    // The reviewer list holds Compliance Managers only.
    expect(screen.queryByRole("option", { name: "Olga Owner" })).not.toBeInTheDocument();
  });

  it("reassigns only what was changed, and shows the server's refusal", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementationOnce(() => respond({ error: "The reviewer must be an active Compliance Manager" }, 400));
    render(<VendorReviewProgramme vendorId="v1" view={view()} />);
    await user.click(screen.getByRole("button", { name: "Reassign" }));
    await user.selectOptions(screen.getByLabelText("Reviewer"), "u3");
    await user.type(screen.getByLabelText("Reason"), "Rita is away");
    await user.click(screen.getByRole("button", { name: "Reassign" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("active Compliance Manager");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/review-programme/reassign");
    expect(bodyOf(0)).toEqual({ reviewerId: "u3", reason: "Rita is away" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("stops the schedule with a reason", async () => {
    const user = userEvent.setup();
    render(<VendorReviewProgramme vendorId="v1" view={view()} />);
    await user.click(screen.getByRole("button", { name: "Stop the schedule" }));
    await user.type(screen.getByLabelText(/Reason/), "Contract ended");
    await user.click(screen.getByRole("button", { name: "Stop the schedule" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/review-programme/stop");
    expect(bodyOf(0)).toEqual({ reason: "Contract ended" });
  });
  it("shows the last decision and the open follow-ups, with a Risk link only when one is given (#570)", () => {
    const base = { id: "f1", title: "Renew the DPA", owner: { id: "u9", name: "Dana Doer" }, dueDate: "2027-09-01", overdue: false, done: null, canMarkDone: false, fromReviewDue: "2027-05-31" };
    render(
      <VendorReviewProgramme
        vendorId="v1"
        view={view({
          summary: {
            lastDecision: { reviewId: "r0", date: "2026-06-01", decision: "APPROVED_WITH_FOLLOW_UP", label: "Approved with follow-up" },
            nextDueDate: "2027-05-31",
            openFollowUps: [
              { ...base, risk: null },
              { ...base, id: "f2", title: "Pen test", risk: { id: "k1", title: "Supplier outage", href: "/systems/s1#risk-k1" } },
            ],
          },
        })}
      />,
    );
    expect(screen.getByText(/Approved with follow-up, /)).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Open follow-ups" });
    expect(list).toHaveTextContent("Renew the DPA");
    expect(list).toHaveTextContent("Dana Doer");
    expect(screen.getAllByRole("link", { name: "Supplier outage" })).toHaveLength(1);
  });

  it("shows no follow-up list when none is open", () => {
    render(<VendorReviewProgramme vendorId="v1" view={view()} />);
    expect(screen.queryByRole("list", { name: "Open follow-ups" })).toBeNull();
    expect(screen.getByText("None yet")).toBeInTheDocument();
  });
});
