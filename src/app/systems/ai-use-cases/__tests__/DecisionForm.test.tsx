import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: () => {} }) }));

import { DecisionForm } from "../DecisionForm";

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

const fill = async (button = "Reject") => {
  await userEvent.type(screen.getByLabelText("Reason"), "No human oversight");
  await userEvent.click(screen.getByRole("button", { name: button }));
};

describe("AI use case DecisionForm (#655, #656)", () => {
  it("sends nothing without a reason", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<DecisionForm useCaseId="uc1" cycle={1} riskTier="HIGH" />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["Approve", "APPROVED"],
    ["Reject", "REJECTED"],
  ])("%s posts the outcome, reason and the cycle it was shown, then refreshes", async (button, outcome) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DecisionForm useCaseId="uc1" cycle={3} riskTier="HIGH" />);
    await fill(button);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/ai-use-cases/uc1/decisions");
    expect(JSON.parse(init.body)).toEqual({ outcome, reason: "No human oversight", cycle: 3 });
  });

  it("shows the saving state and switches both buttons off", async () => {
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => {})));
    render(<DecisionForm useCaseId="uc1" cycle={1} riskTier="HIGH" />);
    await fill();
    expect(await screen.findByRole("status")).toHaveTextContent("Saving…");
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled();
  });

  it.each([
    ["the server's refusal", () => Promise.resolve(new Response(JSON.stringify({ error: "Reload it" }), { status: 409 })), "Reload it"],
    ["a failed request", () => Promise.reject(new Error("offline")), "The decision could not be saved"],
  ])("shows %s", async (_label, response, message) => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(response));
    render(<DecisionForm useCaseId="uc1" cycle={1} riskTier="HIGH" />);
    await fill();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("switches approval off for a Prohibited use case, says why, and still rejects", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DecisionForm useCaseId="uc1" cycle={1} riskTier="PROHIBITED" />);
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(screen.getByText("A Prohibited AI use case can only be rejected.")).toBeInTheDocument();
    await fill();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ outcome: "REJECTED" });
  });

  it("offers approval for every other tier without the note", () => {
    render(<DecisionForm useCaseId="uc1" cycle={1} riskTier="HIGH" />);
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
    expect(screen.queryByText(/can only be rejected/)).not.toBeInTheDocument();
  });
});
