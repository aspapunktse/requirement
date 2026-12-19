import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaiverDecisionForm } from "../WaiverDecisionForm";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

describe("WaiverDecisionForm (#603)", () => {
  it("asks for a reason before sending an approval or a rejection", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" maxExpiry="2027-01-10" />);
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A written reason is required");
    await user.click(screen.getByRole("button", { name: "Reject" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the decision with its reason and refreshes the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ waiverApproval: { id: "w1", status: "REJECTED" } }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" maxExpiry="2027-01-10" />);
    await user.type(screen.getByLabelText(/^Reason \(required, for approving/), "Exposure is too high");
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/waiver-approvals/w1/decision");
    expect(JSON.parse(init.body)).toEqual({ decision: "REJECT", reason: "Exposure is too high" });
  });

  it("shows a refusal and refreshes to the server's state after a lost race", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "This request has already been decided" }, 409)));
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" maxExpiry="2027-01-10" />);
    await user.type(screen.getByLabelText(/^Reason \(required, for approving/), "Fine");
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already been decided");
    expect(refresh).toHaveBeenCalled();
  });

  it("sends no term by default, and a chosen earlier day with its reason when shortening (#604)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ waiverApproval: { id: "w1", status: "APPROVED" } }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" maxExpiry="2027-01-10" />);
    await user.type(screen.getByLabelText(/^Reason \(required, for approving/), "Adequate cover");
    expect(screen.queryByLabelText(/Reason for shortening/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ decision: "APPROVE", reason: "Adequate cover" });

    await user.type(screen.getByLabelText(/Shorten the term/), "2027-01-05");
    expect(screen.getByLabelText(/Reason for shortening/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A reason is required for shortening the term");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.type(screen.getByLabelText(/Reason for shortening/), "Patch lands earlier");
    await user.click(screen.getByRole("button", { name: "Approve" }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ decision: "APPROVE", reason: "Adequate cover", expiresOn: "2027-01-05", termReason: "Patch lands earlier" });
  });

  it("never sends a term with a rejection", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ waiverApproval: { id: "w1", status: "REJECTED" } }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" maxExpiry="2027-01-10" />);
    await user.type(screen.getByLabelText(/^Reason \(required, for approving/), "No");
    await user.type(screen.getByLabelText(/Shorten the term/), "2027-01-05");
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ decision: "REJECT", reason: "No" });
  });
});
