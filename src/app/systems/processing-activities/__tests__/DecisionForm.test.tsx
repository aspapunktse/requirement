import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: () => {} }) }));

import { DecisionForm } from "../DecisionForm";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockClear();
});

describe("DecisionForm (#647)", () => {
  it("sends a screening with its reason and the cycle, then refreshes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ activity: {} }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<DecisionForm activityId="a1" step="SCREENING" cycle={2} />);
    await userEvent.selectOptions(screen.getByLabelText("Is a DPIA required?"), "DPIA not required");
    await userEvent.type(screen.getByLabelText("Reason"), "Small and routine");
    expect(screen.queryByLabelText("Link to the assessment document")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Record decision" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/processing-activities/a1/decisions");
    expect(JSON.parse(init.body)).toEqual({ step: "SCREENING", outcome: "DPIA_NOT_REQUIRED", reason: "Small and routine", cycle: 2 });
  });

  it("sends a DPIA decision with the assessment link", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ activity: {} }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<DecisionForm activityId="a1" step="DPIA" cycle={1} />);
    await userEvent.selectOptions(screen.getByLabelText("Decision"), "Rejected");
    await userEvent.type(screen.getByLabelText("Reason"), "Risks remain");
    await userEvent.type(screen.getByLabelText("Link to the assessment document"), "https://docs.example.org/dpia");
    await userEvent.click(screen.getByRole("button", { name: "Record decision" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ step: "DPIA", outcome: "REJECTED", reason: "Risks remain", assessmentUrl: "https://docs.example.org/dpia", cycle: 1 });
  });

  it("shows the server's refusal and does not refresh", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Screening is already recorded for this cycle" }, 409)));
    render(<DecisionForm activityId="a1" step="SCREENING" cycle={1} />);
    await userEvent.type(screen.getByLabelText("Reason"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Record decision" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already recorded");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("starts the DPIA form empty after the screening succeeds and the step changes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ activity: {} }, 201)));
    const { rerender } = render(<DecisionForm activityId="a1" step="SCREENING" cycle={1} />);
    expect(screen.getByRole("heading", { name: "Record the screening" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Reason"), "Large scale");
    await userEvent.click(screen.getByRole("button", { name: "Record decision" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    rerender(<DecisionForm activityId="a1" step="DPIA" cycle={1} />);
    expect(screen.getByRole("heading", { name: "Record the DPIA decision" })).toBeInTheDocument();
    expect(screen.getByLabelText("Reason")).toHaveValue("");
    expect(screen.getByLabelText("Decision")).toHaveValue("APPROVED");
  });
});
