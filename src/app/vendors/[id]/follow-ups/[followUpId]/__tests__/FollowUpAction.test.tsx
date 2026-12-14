import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FollowUpPageView } from "@/lib/vendor-review-decisions";
import { FollowUpAction } from "../FollowUpAction";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const view = (over: Partial<FollowUpPageView["followUp"]> = {}): FollowUpPageView => ({
  vendorId: "v1",
  vendorName: "Acme",
  reviewHref: null,
  followUp: { id: "f1", title: "Renew the DPA", owner: { id: "u9", name: "Dana Doer" }, dueDate: "2027-09-01", overdue: false, done: null, risk: null, canMarkDone: true, fromReviewDue: "2027-05-31", ...over },
});

describe("FollowUpAction (#570)", () => {
  it("shows the action, the Vendor and the due date, and marks it done", async () => {
    const user = userEvent.setup();
    render(<FollowUpAction view={view()} />);
    expect(screen.getByRole("heading", { name: "Renew the DPA" })).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark done" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/follow-ups/f1/done");
  });

  it("offers no button to someone who may not mark it done, and shows an error from the server", async () => {
    const { rerender } = render(<FollowUpAction view={view({ canMarkDone: false })} />);
    expect(screen.queryByRole("button", { name: "Mark done" })).toBeNull();
    rerender(<FollowUpAction view={view()} />);
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify({ error: "The follow-up is already done" }), { status: 409 })));
    await userEvent.setup().click(screen.getByRole("button", { name: "Mark done" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already done");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows a Risk link only when the server sent one", () => {
    const { rerender } = render(<FollowUpAction view={view()} />);
    expect(screen.queryByText("Risk")).toBeNull();
    rerender(<FollowUpAction view={view({ risk: { id: "k1", title: "Supplier outage", href: "/systems/s1#risk-k1" } })} />);
    expect(screen.getByRole("link", { name: "Supplier outage" })).toBeInTheDocument();
  });
});
