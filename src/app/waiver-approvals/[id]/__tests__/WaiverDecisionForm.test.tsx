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
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" />);
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A written reason is required");
    await user.click(screen.getByRole("button", { name: "Reject" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the decision with its reason and refreshes the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ waiverApproval: { id: "w1", status: "REJECTED" } }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" />);
    await user.type(screen.getByLabelText(/Reason/), "Exposure is too high");
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/waiver-approvals/w1/decision");
    expect(JSON.parse(init.body)).toEqual({ decision: "REJECT", reason: "Exposure is too high" });
  });

  it("shows a refusal and refreshes to the server's state after a lost race", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "This request has already been decided" }, 409)));
    const user = userEvent.setup();
    render(<WaiverDecisionForm approvalId="w1" controlCode="A.1" />);
    await user.type(screen.getByLabelText(/Reason/), "Fine");
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already been decided");
    expect(refresh).toHaveBeenCalled();
  });
});
